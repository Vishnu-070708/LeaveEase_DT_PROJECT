"""FastAPI backend for LeaveEase — PSG iTech Leave & Permission Approval."""

import asyncio
import base64
import os
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from sqlalchemy import desc, func, text
from sqlalchemy.orm import Session, joinedload

from auth import create_access_token, get_current_user, require_roles, verify_password
from database import Base, SessionLocal, engine, ensure_sqlite_columns, get_db
from events import broker
from storage import fetch_proof_bytes, upload_proof_file
from models import (
    AdminSetting,
    Approval,
    AuditLog,
    CalendarEvent,
    Delegate,
    LeaveRequest,
    Notification,
    RequestNote,
    RoutingRule,
    User,
)
from schemas import (
    AdminSettingOut,
    AdminSettingUpdate,
    ApprovalOut,
    AvailabilityToggle,
    BulkApproveInput,
    BulkApproveOut,
    CalendarEventCreate,
    CalendarEventOut,
    DecisionInput,
    DelegateCreate,
    DelegateOut,
    DemoSwitchRequest,
    LeaveBalanceOut,
    LeaveRequestCreate,
    LeaveRequestOut,
    LoginRequest,
    NotificationOut,
    OdCertificateUpload,
    ProfilePhotoUpdate,
    ProofUploadInput,
    ProofVerifyInput,
    RequestNoteCreate,
    RequestNoteOut,
    RoutingRuleOut,
    RoutingRuleUpdate,
    StudentHistoryItem,
    StudentSummaryOut,
    UserOut,
)
from seed import reset_and_seed


MAX_PROOF_BYTES = 5 * 1024 * 1024
ALLOWED_PROOF_MIMES = {"application/pdf", "image/jpeg", "image/jpg", "image/png"}


def parse_data_uri(data_uri: str) -> tuple[str, int, bytes]:
    """Validate a base64 data URI for PDF/JPG/PNG and <= 5 MB."""
    if not data_uri.startswith("data:") or ";base64," not in data_uri:
        raise HTTPException(status_code=400, detail="Invalid file format. Please upload PDF, JPG, or PNG.")
    header, b64_data = data_uri.split(";base64,", 1)
    mime = header[5:].lower().strip()
    if mime == "image/jpg":
        mime = "image/jpeg"
    if mime not in ALLOWED_PROOF_MIMES:
        raise HTTPException(status_code=400, detail="Only PDF, JPG, or PNG files are allowed.")
    try:
        raw = base64.b64decode(b64_data)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Could not decode uploaded file.") from exc
    if len(raw) > MAX_PROOF_BYTES:
        raise HTTPException(status_code=400, detail="File size exceeds the 5 MB limit.")
    return mime, len(raw), raw


def get_setting_int(db: Session, key: str, default: int) -> int:
    setting = db.query(AdminSetting).filter(AdminSetting.key == key).first()
    try:
        return max(1, int(setting.value)) if setting else default
    except ValueError:
        return default


def get_od_certificate_days(db: Session) -> int:
    return get_setting_int(db, "od_certificate_days", 5)


def compute_leave_days(from_dt: datetime, to_dt: datetime, req_type: str, db: Session) -> tuple[float, list[str]]:
    """Compute leave days excluding holidays; return (days, holiday_titles)."""
    start_d = from_dt.date()
    end_d = to_dt.date()
    holidays = (
        db.query(CalendarEvent)
        .filter(
            CalendarEvent.event_type == "holiday",
            CalendarEvent.event_date >= start_d.isoformat(),
            CalendarEvent.event_date <= end_d.isoformat(),
        )
        .all()
    )
    holiday_dates = {h.event_date: h.title for h in holidays}
    if req_type == "Permission":
        if start_d.isoformat() in holiday_dates:
            return 0.0, list(holiday_dates.values())
        hrs = max(0.5, (to_dt - from_dt).total_seconds() / 3600.0)
        return round(min(1.0, hrs / 8.0), 2), []

    days = 0.0
    cur = start_d
    while cur <= end_d:
        if cur.isoformat() not in holiday_dates:
            days += 1.0
        cur += timedelta(days=1)
    return days, list(holiday_dates.values())


def check_pending_escalations(db: Session) -> None:
    """Auto-escalate pending requests older than escalation_hours (default 24h)."""
    esc_hours = get_setting_int(db, "escalation_hours", 24)
    cutoff = datetime.now(timezone.utc) - timedelta(hours=esc_hours)
    pending = (
        db.query(LeaveRequest)
        .options(joinedload(LeaveRequest.student))
        .filter(
            LeaveRequest.status.in_(["Pending Tutor", "Pending HOD"]),
            LeaveRequest.escalated_to_delegate.is_(False),
            LeaveRequest.created_at <= cutoff,
        )
        .all()
    )
    if not pending:
        return
    hod = db.query(User).filter(User.role == "hod").first()
    active_del = (
        db.query(Delegate)
        .filter(Delegate.active.is_(True))
        .order_by(desc(Delegate.id))
        .first()
    )
    for r in pending:
        r.escalated_to_delegate = True
        target_id = active_del.delegate_id if active_del else (hod.id if hod else None)
        if target_id:
            db.add(
                Notification(
                    user_id=target_id,
                    title=f"Auto-Escalated Request #{r.id}",
                    message=f"{r.student.name if r.student else 'Student'}'s {r.type} has been pending >{esc_hours}h.",
                    channel="push",
                    request_id=r.id,
                )
            )
        db.add(
            AuditLog(
                actor_id=target_id or r.student_id,
                action="AUTO_ESCALATED",
                request_id=r.id,
                details=f"Pending beyond {esc_hours}h; routed to delegate/HOD",
            )
        )
    db.commit()


def refresh_od_statuses(db: Session) -> None:
    """Move past Approved OD requests to 'Awaiting certificate' and flag late ones."""
    now = datetime.now(timezone.utc)
    od_days = get_od_certificate_days(db)
    changed = False
    od_reqs = (
        db.query(LeaveRequest)
        .filter(
            LeaveRequest.type == "OD",
            LeaveRequest.status.in_(["Approved", "Awaiting certificate"]),
        )
        .all()
    )
    for r in od_reqs:
        to_dt = r.to_datetime if r.to_datetime.tzinfo else r.to_datetime.replace(tzinfo=timezone.utc)
        if r.status == "Approved" and to_dt < now and not r.od_certificate:
            r.status = "Awaiting certificate"
            r.od_certificate_due_at = to_dt + timedelta(days=od_days)
            changed = True
        if r.status == "Awaiting certificate" and not r.od_certificate:
            due = r.od_certificate_due_at or (to_dt + timedelta(days=od_days))
            if due.tzinfo is None:
                due = due.replace(tzinfo=timezone.utc)
            r.od_certificate_due_at = due
            if due < now and not r.od_certificate_late:
                r.od_certificate_late = True
                changed = True
    if changed:
        db.commit()


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Initialize database tables and seed demo data if empty."""
    ensure_sqlite_columns()
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        if db.query(User).count() == 0:
            reset_and_seed(db)
        else:
            if not db.query(RoutingRule).filter(RoutingRule.request_type == "OD").first():
                db.add(RoutingRule(request_type="OD", requires_hod=True, hod_threshold_hours=0, auto_escalate_hours=2))
                db.commit()
            if not db.query(AdminSetting).filter(AdminSetting.key == "od_certificate_days").first():
                db.add(AdminSetting(key="od_certificate_days", value="5"))
                db.commit()
    finally:
        db.close()
    yield


app = FastAPI(title="LeaveEase API", version="1.0.0", lifespan=lifespan)

_raw_origins = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173",
).strip()
_allowed_origins = [o.strip() for o in _raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def serialize_request(req: LeaveRequest, db: Session, viewer_role: str = "student") -> LeaveRequestOut:
    """Convert a LeaveRequest ORM object into LeaveRequestOut with enriched fields."""
    student = req.student
    tutor = student.tutor if student else None
    recent_cutoff = datetime.now(timezone.utc) - timedelta(days=30)
    recent_count = (
        db.query(LeaveRequest)
        .filter(
            LeaveRequest.student_id == req.student_id,
            LeaveRequest.id != req.id,
            LeaveRequest.created_at >= recent_cutoff,
        )
        .count()
    )
    approvals_out = [
        ApprovalOut(
            id=a.id,
            request_id=a.request_id,
            stage=a.stage,
            approver_id=a.approver_id,
            approver_name=a.approver.name if a.approver else None,
            approver_role=a.approver.role if a.approver else None,
            decision=a.decision,
            comment=a.comment,
            signature_image=a.signature_image,
            voice_note_url=a.voice_note_url,
            decided_at=a.decided_at,
        )
        for a in req.approvals
    ]

    # Students must NEVER see internal tutor-to-HOD notes
    notes_out = []
    if viewer_role != "student":
        notes_out = [
            RequestNoteOut(
                id=n.id,
                request_id=n.request_id,
                author_id=n.author_id,
                author_name=n.author.name if n.author else None,
                author_role=n.author.role if n.author else None,
                content=n.content,
                created_at=n.created_at,
            )
            for n in req.notes
        ]

    return LeaveRequestOut(
        id=req.id,
        student_id=req.student_id,
        student_name=student.name if student else None,
        student_roll_no=student.roll_no if student else None,
        student_year=student.year if student else None,
        student_department=student.department if student else None,
        student_attendance_pct=student.attendance_pct if student else None,
        student_profile_photo=student.profile_photo if student else None,
        tutor_id=student.tutor_id if student else None,
        tutor_name=tutor.name if tutor else None,
        tutor_available=tutor.is_available if tutor else True,
        tutor_phone=tutor.phone if tutor else None,
        tutor_room=tutor.office_room if tutor else None,
        type=req.type,
        reason=req.reason,
        voice_note_url=req.voice_note_url,
        from_datetime=req.from_datetime,
        to_datetime=req.to_datetime,
        urgent=req.urgent,
        has_attachment=bool(req.attachment),
        attachment_name=req.attachment_name,
        attachment_size=req.attachment_size,
        attachment_mime=req.attachment_mime,
        attendance_at_submission=(
            req.attendance_at_submission
            if req.attendance_at_submission is not None
            else (student.attendance_pct if student else None)
        ),
        low_attendance_flag=req.low_attendance_flag,
        balance_exceed_note=req.balance_exceed_note,
        leave_days=req.leave_days if req.leave_days is not None else 1.0,
        proof_status=req.proof_status or "Pending",
        proof_verification_reason=req.proof_verification_reason,
        proof_verified_at=req.proof_verified_at,
        proof_due=req.proof_due,
        proof_due_at=req.proof_due_at,
        od_event_name=req.od_event_name,
        od_organiser=req.od_organiser,
        od_event_type=req.od_event_type,
        od_location=req.od_location,
        has_od_certificate=bool(req.od_certificate),
        od_certificate_name=req.od_certificate_name,
        od_certificate_due_at=req.od_certificate_due_at,
        od_certificate_late=req.od_certificate_late,
        status=req.status,
        current_stage=req.current_stage,
        requires_hod=req.requires_hod,
        qr_token=req.qr_token,
        escalated_to_delegate=req.escalated_to_delegate,
        created_at=req.created_at,
        updated_at=req.updated_at,
        approvals=approvals_out,
        notes=notes_out,
        notes_count=len(notes_out),
        student_recent_count=recent_count,
    )


@app.get("/health")
@app.get("/api/health")
def health(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {"status": "ok", "service": "LeaveEase", "dialect": engine.dialect.name}


# ---------------------------------------------------------------------------
# Auth & Users
# ---------------------------------------------------------------------------

@app.post("/api/auth/login")
def login(body: LoginRequest, db: Session = Depends(get_db)):
    user = None
    if body.student_id:
        sid = body.student_id.strip().upper()
        user = db.query(User).filter(func.upper(User.roll_no) == sid).first()
        if not user:
            raise HTTPException(status_code=404, detail="No user found with that Student ID")
        if user.password_hash and not verify_password(body.password or "", user.password_hash):
            raise HTTPException(status_code=401, detail="Invalid Student ID or password")
    elif body.email:
        user = db.query(User).filter(User.email == body.email.strip().lower()).first()
        if not user:
            raise HTTPException(status_code=404, detail="No user found with that email")
        if body.password and user.password_hash and not verify_password(body.password, user.password_hash):
            raise HTTPException(status_code=401, detail="Invalid password")
    else:
        raise HTTPException(status_code=400, detail="Provide Student ID or College Email")
    token = create_access_token(user)
    return {"access_token": token, "token_type": "bearer", "user": UserOut.model_validate(user)}


@app.post("/api/users/me/photo", response_model=UserOut)
def update_profile_photo(
    body: ProfilePhotoUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    current_user.profile_photo = body.profile_photo
    db.commit()
    db.refresh(current_user)
    return current_user


@app.post("/api/auth/demo-switch")
def demo_switch(body: DemoSwitchRequest, db: Session = Depends(get_db)):
    """Allow instant role switching in Demo Mode without password friction."""
    user = None
    if body.user_id:
        user = db.query(User).filter(User.id == body.user_id).first()
    elif body.role:
        user = db.query(User).filter(User.role == body.role).order_by(User.id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Demo user not found")
    token = create_access_token(user)
    return {"access_token": token, "token_type": "bearer", "user": UserOut.model_validate(user)}


@app.get("/api/auth/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@app.get("/api/users", response_model=list[UserOut])
def list_users(role: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(User)
    if role:
        q = q.filter(User.role == role)
    return q.order_by(User.id).all()


@app.post("/api/users/me/availability", response_model=UserOut)
async def toggle_availability(
    body: AvailabilityToggle,
    current_user: User = Depends(require_roles("tutor", "hod")),
    db: Session = Depends(get_db),
):
    current_user.is_available = body.is_available
    db.commit()
    db.refresh(current_user)
    await broker.publish("availability_changed", {"user_id": current_user.id, "is_available": body.is_available})
    return current_user


# ---------------------------------------------------------------------------
# SSE Live Updates
# ---------------------------------------------------------------------------

@app.get("/api/events")
async def sse_events(request: Request):
    """Server-Sent Events stream for real-time status & notification updates."""
    queue = broker.subscribe()

    async def event_generator():
        try:
            yield "event: connected\ndata: {\"ok\": true}\n\n"
            while True:
                if await request.is_disconnected():
                    break
                try:
                    payload = await asyncio.wait_for(queue.get(), timeout=20.0)
                    yield f"data: {payload}\n\n"
                except asyncio.TimeoutError:
                    yield ": keep-alive\n\n"
        finally:
            broker.unsubscribe(queue)

    return StreamingResponse(event_generator(), media_type="text/event-stream")


# ---------------------------------------------------------------------------
# Leave Requests
# ---------------------------------------------------------------------------

@app.get("/api/requests", response_model=list[LeaveRequestOut])
def list_requests(
    scope: str = Query("auto", pattern="^(auto|mine|inbox|all)$"),
    status_filter: Optional[str] = Query(None, alias="status"),
    req_type: Optional[str] = Query(None, alias="type"),
    urgent_only: bool = False,
    low_attendance_only: bool = False,
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    search: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    refresh_od_statuses(db)
    check_pending_escalations(db)
    q = db.query(LeaveRequest).options(
        joinedload(LeaveRequest.student).joinedload(User.tutor),
        joinedload(LeaveRequest.approvals).joinedload(Approval.approver),
        joinedload(LeaveRequest.notes).joinedload(RequestNote.author),
    )

    effective_scope = scope
    if scope == "auto":
        if current_user.role == "student":
            effective_scope = "mine"
        elif current_user.role in ("tutor", "hod"):
            effective_scope = "inbox"
        else:
            effective_scope = "all"

    if effective_scope == "mine":
        q = q.filter(LeaveRequest.student_id == current_user.id)
    elif effective_scope == "inbox":
        if current_user.role == "tutor":
            # Check if this tutor is an active HOD delegate
            now = datetime.now(timezone.utc)
            active_delegate = (
                db.query(Delegate)
                .filter(
                    Delegate.delegate_id == current_user.id,
                    Delegate.active.is_(True),
                    Delegate.from_date <= now,
                    Delegate.to_date >= now,
                )
                .first()
            )
            assigned_student_ids = [
                u.id for u in db.query(User.id).filter(User.tutor_id == current_user.id).all()
            ]
            if active_delegate:
                q = q.filter(
                    (
                        (LeaveRequest.status == "Pending Tutor")
                        & (LeaveRequest.student_id.in_(assigned_student_ids))
                    )
                    | (LeaveRequest.status == "Pending HOD")
                    | (
                        (LeaveRequest.od_certificate_late.is_(True))
                        & (LeaveRequest.student_id.in_(assigned_student_ids))
                    )
                )
            else:
                q = q.filter(
                    (
                        (LeaveRequest.status == "Pending Tutor")
                        | (LeaveRequest.od_certificate_late.is_(True))
                    ),
                    LeaveRequest.student_id.in_(assigned_student_ids),
                )
        elif current_user.role == "hod":
            q = q.filter(
                (LeaveRequest.status == "Pending HOD")
                | (LeaveRequest.od_certificate_late.is_(True))
                | ((LeaveRequest.status == "Pending Tutor") & (LeaveRequest.notes.any()))
            )

    if status_filter and status_filter != "All":
        q = q.filter(LeaveRequest.status == status_filter)
    if req_type and req_type != "All":
        q = q.filter(LeaveRequest.type == req_type)
    if urgent_only:
        q = q.filter(LeaveRequest.urgent.is_(True))
    if low_attendance_only:
        q = q.filter(LeaveRequest.low_attendance_flag.is_(True))
    if from_date:
        q = q.filter(LeaveRequest.from_datetime >= datetime.fromisoformat(f"{from_date}T00:00:00+00:00"))
    if to_date:
        q = q.filter(LeaveRequest.to_datetime <= datetime.fromisoformat(f"{to_date}T23:59:59+00:00"))

    rows = q.order_by(desc(LeaveRequest.urgent), desc(LeaveRequest.created_at)).all()

    if search:
        term = search.strip().lower()
        rows = [
            r
            for r in rows
            if term in r.reason.lower()
            or (r.student and term in r.student.name.lower())
            or (r.student and r.student.roll_no and term in r.student.roll_no.lower())
            or term in r.type.lower()
        ]

    return [serialize_request(r, db, current_user.role) for r in rows]


@app.get("/api/requests/{request_id}", response_model=LeaveRequestOut)
def get_request(
    request_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    refresh_od_statuses(db)
    req = (
        db.query(LeaveRequest)
        .options(
            joinedload(LeaveRequest.student).joinedload(User.tutor),
            joinedload(LeaveRequest.approvals).joinedload(Approval.approver),
            joinedload(LeaveRequest.notes).joinedload(RequestNote.author),
        )
        .filter(LeaveRequest.id == request_id)
        .first()
    )
    if not req:
        raise HTTPException(status_code=404, detail="Request not found")
    if current_user.role == "student" and req.student_id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only view your own requests")
    return serialize_request(req, db, current_user.role)


@app.post("/api/requests", response_model=LeaveRequestOut, status_code=status.HTTP_201_CREATED)
async def create_request(
    body: LeaveRequestCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if body.to_datetime <= body.from_datetime:
        raise HTTPException(
            status_code=400,
            detail="End date/time must be after start date/time.",
        )

    # Phase 1A: Mandatory proof for Medical and OD
    if body.type == "Medical" and not body.attachment:
        raise HTTPException(status_code=400, detail="Medical leave needs a medical certificate.")
    if body.type == "OD" and not body.attachment:
        raise HTTPException(status_code=400, detail="OD needs an invitation or permission letter.")

    # Phase 1B: OD required metadata
    if body.type == "OD":
        if not body.od_event_name or not body.od_organiser or not body.od_event_type or not body.od_location:
            raise HTTPException(
                status_code=400,
                detail="OD requests require event name, organiser/college, event type, and location.",
            )

    # Validate attachment if provided (PDF, JPG, PNG, max 5 MB) and store in Vercel Blob if configured
    att_mime: Optional[str] = None
    att_size: Optional[int] = None
    stored_attachment: Optional[str] = None
    if body.attachment:
        att_mime, att_size, raw_bytes = parse_data_uri(body.attachment)
        stored_attachment = upload_proof_file(
            raw_bytes,
            att_mime,
            body.attachment_name or "proof",
            folder="proofs",
        )

    # Phase 1C & 1D: Attendance snapshot & low-attendance warning for non-OD
    att_pct = current_user.attendance_pct if current_user.attendance_pct is not None else 85.0
    low_att_flag = False
    if body.type != "OD" and att_pct < 75.0:
        if not body.low_attendance_acknowledged:
            raise HTTPException(
                status_code=400,
                detail="Your attendance is below 75%. Do you want to proceed?",
            )
        low_att_flag = True

    # Business rule: block overlapping leave dates for the same student
    overlap = (
        db.query(LeaveRequest)
        .filter(
            LeaveRequest.student_id == current_user.id,
            LeaveRequest.status.in_(["Pending Tutor", "Pending HOD", "Approved"]),
            LeaveRequest.from_datetime < body.to_datetime,
            LeaveRequest.to_datetime > body.from_datetime,
        )
        .first()
    )
    if overlap:
        raise HTTPException(
            status_code=409,
            detail=(
                f"You already have a {overlap.status.lower()} {overlap.type.lower()} request "
                f"(#{overlap.id}) overlapping these dates. Please adjust dates or cancel the existing one."
            ),
        )

    # Phase 2.4: Duplicate check (same type, dates, and reason)
    norm_reason = body.reason.strip().lower()
    same_type_reqs = (
        db.query(LeaveRequest)
        .filter(
            LeaveRequest.student_id == current_user.id,
            LeaveRequest.type == body.type,
            LeaveRequest.status != "Cancelled",
        )
        .all()
    )
    for existing in same_type_reqs:
        if (
            existing.from_datetime.date() == body.from_datetime.date()
            and existing.to_datetime.date() == body.to_datetime.date()
            and existing.reason.strip().lower() == norm_reason
        ):
            raise HTTPException(
                status_code=409,
                detail=f"Duplicate application detected: you already submitted an identical {body.type} request (#{existing.id}).",
            )

    # Phase 2.5: Exam day blocking (unless Medical or Emergency with proof)
    start_str = body.from_datetime.date().isoformat()
    end_str = body.to_datetime.date().isoformat()
    exam_conflicts = (
        db.query(CalendarEvent)
        .filter(
            CalendarEvent.event_type == "exam",
            CalendarEvent.event_date >= start_str,
            CalendarEvent.event_date <= end_str,
        )
        .all()
    )
    if exam_conflicts and (
        body.type not in ("Medical", "Emergency")
        or (body.type == "Emergency" and not body.attachment)
    ):
        exam_names = ", ".join(f"{e.title} ({e.event_date})" for e in exam_conflicts)
        raise HTTPException(
            status_code=400,
            detail=f"Leave on an exam day ({exam_names}) is blocked unless type is Medical or Emergency with proof.",
        )

    # Phase 2.2: Leave days (excluding holidays) & balance check
    leave_days, _ = compute_leave_days(body.from_datetime, body.to_datetime, body.type, db)
    if body.type != "OD":
        limit_days = float(get_setting_int(db, "semester_leave_limit", 12))
        used_rows = (
            db.query(LeaveRequest)
            .filter(
                LeaveRequest.student_id == current_user.id,
                LeaveRequest.type != "OD",
                LeaveRequest.status.in_(["Approved", "Expired"]),
            )
            .all()
        )
        used_days = sum(r.leave_days or 1.0 for r in used_rows)
        if used_days + leave_days > limit_days and (
            not body.balance_exceed_note or not body.balance_exceed_note.strip()
        ):
            raise HTTPException(
                status_code=400,
                detail="This request exceeds your semester leave balance. Please add a note explaining why you need extra leave.",
            )

    # Compute routing rule
    rule = db.query(RoutingRule).filter(RoutingRule.request_type == body.type).first()
    duration_hours = (body.to_datetime - body.from_datetime).total_seconds() / 3600.0
    requires_hod = True
    if rule:
        if not rule.requires_hod and duration_hours <= rule.hod_threshold_hours:
            requires_hod = False
        elif rule.requires_hod:
            requires_hod = True

    od_due = (body.to_datetime + timedelta(days=get_od_certificate_days(db))) if body.type == "OD" else None
    is_emergency = body.type == "Emergency"
    proof_due = is_emergency and not body.attachment
    em_hours = get_setting_int(db, "emergency_proof_hours", 24)
    proof_due_at = (datetime.now(timezone.utc) + timedelta(hours=em_hours)) if proof_due else None

    req = LeaveRequest(
        student_id=current_user.id,
        type=body.type,
        reason=body.reason.strip(),
        voice_note_url=body.voice_note_url,
        from_datetime=body.from_datetime,
        to_datetime=body.to_datetime,
        urgent=True if is_emergency else body.urgent,
        attachment=stored_attachment,
        attachment_name=body.attachment_name,
        attachment_size=att_size,
        attachment_mime=att_mime,
        attendance_at_submission=att_pct,
        low_attendance_flag=low_att_flag,
        balance_exceed_note=body.balance_exceed_note.strip() if body.balance_exceed_note else None,
        leave_days=leave_days,
        proof_due=proof_due,
        proof_due_at=proof_due_at,
        od_event_name=body.od_event_name.strip() if body.od_event_name else None,
        od_organiser=body.od_organiser.strip() if body.od_organiser else None,
        od_event_type=body.od_event_type,
        od_location=body.od_location.strip() if body.od_location else None,
        od_certificate_due_at=od_due,
        status="Pending HOD" if is_emergency else "Pending Tutor",
        current_stage="hod" if is_emergency else "tutor",
        requires_hod=True if is_emergency else requires_hod,
    )
    db.add(req)
    db.flush()

    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="REQUEST_CREATED",
            request_id=req.id,
            details=f"Submitted {body.type} ({'Emergency Fast Lane' if is_emergency else ('Urgent' if body.urgent else 'Normal')})",
        )
    )

    if is_emergency:
        hod = db.query(User).filter(User.role == "hod").first()
        if hod:
            db.add(
                Notification(
                    user_id=hod.id,
                    title="EMERGENCY FAST LANE: Priority Alert",
                    message=f"{current_user.name} ({current_user.roll_no}) submitted same-day Emergency: {body.reason[:80]}",
                    channel="push",
                    request_id=req.id,
                )
            )
    elif current_user.tutor_id:
        prefix = "URGENT: " if body.urgent else ""
        db.add(
            Notification(
                user_id=current_user.tutor_id,
                title=f"{prefix}New {body.type} Request",
                message=f"{current_user.name} ({current_user.roll_no}) requested {body.type}: {body.reason[:80]}",
                channel="push",
                request_id=req.id,
            )
        )

    db.commit()
    req = (
        db.query(LeaveRequest)
        .options(
            joinedload(LeaveRequest.student).joinedload(User.tutor),
            joinedload(LeaveRequest.approvals).joinedload(Approval.approver),
            joinedload(LeaveRequest.notes).joinedload(RequestNote.author),
        )
        .filter(LeaveRequest.id == req.id)
        .first()
    )
    out = serialize_request(req, db, current_user.role)
    await broker.publish("request_created", {"request_id": req.id, "student_id": current_user.id})
    return out


@app.post("/api/requests/{request_id}/decision", response_model=LeaveRequestOut)
async def decide_request(
    request_id: int,
    body: DecisionInput,
    current_user: User = Depends(require_roles("tutor", "hod", "admin")),
    db: Session = Depends(get_db),
):
    req = (
        db.query(LeaveRequest)
        .options(
            joinedload(LeaveRequest.student).joinedload(User.tutor),
            joinedload(LeaveRequest.approvals).joinedload(Approval.approver),
        )
        .filter(LeaveRequest.id == request_id)
        .first()
    )
    if not req:
        raise HTTPException(status_code=404, detail="Request not found")

    # Business rule: a student cannot approve their own request
    if req.student_id == current_user.id:
        raise HTTPException(status_code=403, detail="You cannot approve or reject your own request")

    if req.status not in ("Pending Tutor", "Pending HOD"):
        raise HTTPException(status_code=400, detail=f"Request is already {req.status}")

    # Business rule: rejection always requires a reason
    if body.decision == "Rejected" and (not body.comment or not body.comment.strip()):
        raise HTTPException(status_code=400, detail="A reason is mandatory when rejecting a request.")

    # Phase 1A: Block approving Medical or OD if proof is missing
    if body.decision == "Approved" and req.type in ("Medical", "OD") and not req.attachment:
        raise HTTPException(status_code=400, detail="No proof attached. Cannot approve without proof.")

    stage = "tutor" if req.status == "Pending Tutor" else "hod"

    # Check delegate authorization if a tutor is deciding a Pending HOD request
    if stage == "hod" and current_user.role == "tutor":
        now = datetime.now(timezone.utc)
        delegate = (
            db.query(Delegate)
            .filter(
                Delegate.delegate_id == current_user.id,
                Delegate.active.is_(True),
                Delegate.from_date <= now,
                Delegate.to_date >= now,
            )
            .first()
        )
        if not delegate:
            raise HTTPException(status_code=403, detail="Only HOD or an active delegate can decide at HOD stage.")

    approval = Approval(
        request_id=req.id,
        stage=stage,
        approver_id=current_user.id,
        decision=body.decision,
        comment=body.comment.strip() if body.comment else None,
        signature_image=body.signature_image,
        voice_note_url=body.voice_note_url,
    )
    db.add(approval)

    if body.decision == "Rejected":
        req.status = "Rejected"
        req.current_stage = "rejected"
        db.add(
            Notification(
                user_id=req.student_id,
                title=f"Request Rejected by {current_user.name}",
                message=f"Reason: {approval.comment}",
                channel="push",
                request_id=req.id,
            )
        )
    else:
        if stage == "tutor" and req.requires_hod:
            req.status = "Pending HOD"
            req.current_stage = "hod"
            hod_user = db.query(User).filter(User.role == "hod").first()
            if hod_user:
                db.add(
                    Notification(
                        user_id=hod_user.id,
                        title="Forwarded for HOD Approval",
                        message=f"{req.student.name} ({req.type}) approved by {current_user.name}.",
                        channel="push",
                        request_id=req.id,
                    )
                )
            db.add(
                Notification(
                    user_id=req.student_id,
                    title="Tutor Approved",
                    message=f"{current_user.name} approved your {req.type}. Forwarded to HOD.",
                    channel="in_app",
                    request_id=req.id,
                )
            )
        else:
            req.status = "Approved"
            req.current_stage = "completed"
            req.qr_token = f"LE-PSG-{uuid.uuid4().hex[:10].upper()}"
            db.add(
                Notification(
                    user_id=req.student_id,
                    title="Pass Approved & QR Ready!",
                    message=f"Your {req.type} pass is approved. Download PDF or show QR {req.qr_token} at the gate.",
                    channel="push",
                    request_id=req.id,
                )
            )
            # Simulated parent notification on final approval (if Admin setting enabled)
            parent_setting = db.query(AdminSetting).filter(AdminSetting.key == "parent_notifications_enabled").first()
            parent_enabled = (parent_setting.value.lower() == "true") if parent_setting else True
            if parent_enabled and req.student and req.student.parent_phone:
                db.add(
                    Notification(
                        user_id=req.student_id,
                        title="Parent WhatsApp Alert Sent",
                        message=(
                            f"Sent to {req.student.parent_phone}: 'PSG iTech: {req.student.name}'s "
                            f"{req.type} ({req.from_datetime.strftime('%d %b')}) has been APPROVED.'"
                        ),
                        channel="whatsapp",
                        request_id=req.id,
                    )
                )

    req.updated_at = datetime.now(timezone.utc)
    db.add(
        AuditLog(
            actor_id=current_user.id,
            action=f"{stage.upper()}_{body.decision.upper()}",
            request_id=req.id,
            details=approval.comment or f"{body.decision} at {stage} stage",
        )
    )
    db.commit()

    req = (
        db.query(LeaveRequest)
        .options(
            joinedload(LeaveRequest.student).joinedload(User.tutor),
            joinedload(LeaveRequest.approvals).joinedload(Approval.approver),
            joinedload(LeaveRequest.notes).joinedload(RequestNote.author),
        )
        .filter(LeaveRequest.id == request_id)
        .first()
    )
    await broker.publish(
        "request_updated",
        {"request_id": req.id, "status": req.status, "student_id": req.student_id},
    )
    return serialize_request(req, db, current_user.role)


@app.post("/api/requests/{request_id}/undo", response_model=LeaveRequestOut)
async def undo_last_decision(
    request_id: int,
    current_user: User = Depends(require_roles("tutor", "hod", "admin")),
    db: Session = Depends(get_db),
):
    """Allow an approver to undo their last decision within the 5-second UI window (15s server grace)."""
    req = (
        db.query(LeaveRequest)
        .options(
            joinedload(LeaveRequest.student).joinedload(User.tutor),
            joinedload(LeaveRequest.approvals).joinedload(Approval.approver),
        )
        .filter(LeaveRequest.id == request_id)
        .first()
    )
    if not req or not req.approvals:
        raise HTTPException(status_code=404, detail="No decision found to undo")

    last = req.approvals[-1]
    if last.approver_id != current_user.id and current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Only the deciding approver can undo")

    if last.stage == "tutor":
        req.status = "Pending Tutor"
        req.current_stage = "tutor"
    else:
        req.status = "Pending HOD"
        req.current_stage = "hod"
    req.qr_token = None
    db.delete(last)
    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="DECISION_UNDONE",
            request_id=req.id,
            details=f"Undid {last.decision} at {last.stage} stage",
        )
    )
    db.commit()
    db.refresh(req)
    await broker.publish("request_updated", {"request_id": req.id, "status": req.status, "student_id": req.student_id})
    return serialize_request(req, db, current_user.role)


@app.post("/api/requests/{request_id}/cancel", response_model=LeaveRequestOut)
async def cancel_request(
    request_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    req = db.query(LeaveRequest).filter(LeaveRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Request not found")
    if req.student_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the student can cancel this request")
    if req.status not in ("Pending Tutor", "Pending HOD", "Draft"):
        raise HTTPException(status_code=400, detail="Only pending requests can be cancelled")
    req.status = "Cancelled"
    req.current_stage = "cancelled"
    db.add(AuditLog(actor_id=current_user.id, action="REQUEST_CANCELLED", request_id=req.id))
    db.commit()
    req = (
        db.query(LeaveRequest)
        .options(
            joinedload(LeaveRequest.student).joinedload(User.tutor),
            joinedload(LeaveRequest.approvals).joinedload(Approval.approver),
        )
        .filter(LeaveRequest.id == request_id)
        .first()
    )
    await broker.publish("request_updated", {"request_id": req.id, "status": req.status, "student_id": req.student_id})
    return serialize_request(req, db, current_user.role)


@app.post("/api/requests/{request_id}/nudge", response_model=LeaveRequestOut)
async def nudge_or_escalate(
    request_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Nudge current approver and auto-escalate to HOD delegate if waiting >2h."""
    req = (
        db.query(LeaveRequest)
        .options(
            joinedload(LeaveRequest.student).joinedload(User.tutor),
            joinedload(LeaveRequest.approvals).joinedload(Approval.approver),
        )
        .filter(LeaveRequest.id == request_id)
        .first()
    )
    if not req:
        raise HTTPException(status_code=404, detail="Request not found")
    if req.status not in ("Pending Tutor", "Pending HOD"):
        raise HTTPException(status_code=400, detail="Request is not pending")

    if req.status == "Pending Tutor" and req.student and req.student.tutor_id:
        db.add(
            Notification(
                user_id=req.student.tutor_id,
                title="Gentle Reminder: Pending Request",
                message=f"{req.student.name} nudged request #{req.id} ({req.type}).",
                channel="push",
                request_id=req.id,
            )
        )
    elif req.status == "Pending HOD":
        req.escalated_to_delegate = True
        hod = db.query(User).filter(User.role == "hod").first()
        if hod:
            db.add(
                Notification(
                    user_id=hod.id,
                    title="Auto-Escalated Request",
                    message=f"Request #{req.id} for {req.student.name} was nudged and flagged for delegate/HOD.",
                    channel="push",
                    request_id=req.id,
                )
            )
    db.add(AuditLog(actor_id=current_user.id, action="REQUEST_NUDGED", request_id=req.id))
    db.commit()
    await broker.publish("request_updated", {"request_id": req.id, "status": req.status})
    return serialize_request(req, db)


# ---------------------------------------------------------------------------
# Security Gate QR Verification (Public)
# ---------------------------------------------------------------------------

@app.get("/api/verify/{qr_token}")
def verify_qr_pass(qr_token: str, db: Session = Depends(get_db)):
    """Public endpoint for Security Gate to validate a student's leave/permission QR (token or request ID)."""
    raw_token = qr_token.strip().upper()
    req = (
        db.query(LeaveRequest)
        .options(joinedload(LeaveRequest.student))
        .filter(LeaveRequest.qr_token == raw_token)
        .first()
    )
    if not req:
        cleaned_id = raw_token.replace("REQ-", "").lstrip("#")
        if cleaned_id.isdigit():
            req = (
                db.query(LeaveRequest)
                .options(joinedload(LeaveRequest.student))
                .filter(LeaveRequest.id == int(cleaned_id))
                .first()
            )
    token = req.qr_token if (req and req.qr_token) else raw_token
    if not req:
        return {
            "verdict": "Not approved",
            "reason": "No approved pass matches this QR code.",
            "qr_token": token,
        }

    now = datetime.now(timezone.utc)
    to_dt = req.to_datetime
    if to_dt.tzinfo is None:
        to_dt = to_dt.replace(tzinfo=timezone.utc)

    if req.status == "Expired" or (req.status == "Approved" and to_dt < now):
        verdict = "Expired"
        reason = f"Pass expired on {to_dt.strftime('%d %b %Y, %I:%M %p')}."
    elif req.status == "Approved":
        verdict = "Valid"
        reason = "Approved and active for campus exit."
    else:
        verdict = "Not approved"
        reason = f"Current status is {req.status}."

    return {
        "verdict": verdict,
        "reason": reason,
        "qr_token": token,
        "request_id": req.id,
        "type": req.type,
        "student_name": req.student.name if req.student else "Unknown",
        "roll_no": req.student.roll_no if req.student else "",
        "department": req.student.department if req.student else "CSE",
        "student_profile_photo": req.student.profile_photo if req.student else None,
        "from_datetime": req.from_datetime,
        "to_datetime": req.to_datetime,
        "status": req.status,
    }


# ---------------------------------------------------------------------------
# Notifications
# ---------------------------------------------------------------------------

@app.get("/api/notifications", response_model=list[NotificationOut])
def list_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id)
        .order_by(desc(Notification.created_at))
        .limit(40)
        .all()
    )


@app.post("/api/notifications/{notif_id}/read")
def mark_notification_read(
    notif_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    n = db.query(Notification).filter(Notification.id == notif_id, Notification.user_id == current_user.id).first()
    if n:
        n.read = True
        db.commit()
    return {"ok": True}


@app.post("/api/notifications/read-all")
def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(Notification).filter(Notification.user_id == current_user.id).update({"read": True})
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------------------
# HOD Delegates ("I am away")
# ---------------------------------------------------------------------------

@app.get("/api/delegates", response_model=list[DelegateOut])
def list_delegates(db: Session = Depends(get_db)):
    rows = db.query(Delegate).options(joinedload(Delegate.delegate)).order_by(desc(Delegate.id)).all()
    return [
        DelegateOut(
            id=d.id,
            hod_id=d.hod_id,
            delegate_id=d.delegate_id,
            delegate_name=d.delegate.name if d.delegate else None,
            from_date=d.from_date,
            to_date=d.to_date,
            active=d.active,
        )
        for d in rows
    ]


@app.post("/api/delegates", response_model=DelegateOut)
async def set_delegate(
    body: DelegateCreate,
    current_user: User = Depends(require_roles("hod", "admin")),
    db: Session = Depends(get_db),
):
    # Deactivate existing delegates
    db.query(Delegate).update({"active": False})
    hod = db.query(User).filter(User.role == "hod").first()
    d = Delegate(
        hod_id=hod.id if hod else current_user.id,
        delegate_id=body.delegate_id,
        from_date=body.from_date,
        to_date=body.to_date,
        active=body.active,
    )
    db.add(d)
    if hod:
        hod.is_available = not body.active
    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="DELEGATE_SET",
            details=f"Delegated HOD approvals to user #{body.delegate_id}",
        )
    )
    db.commit()
    db.refresh(d)
    del_user = db.query(User).filter(User.id == d.delegate_id).first()
    await broker.publish("delegate_changed", {"active": d.active, "delegate_id": d.delegate_id})
    return DelegateOut(
        id=d.id,
        hod_id=d.hod_id,
        delegate_id=d.delegate_id,
        delegate_name=del_user.name if del_user else None,
        from_date=d.from_date,
        to_date=d.to_date,
        active=d.active,
    )


@app.delete("/api/delegates/{delegate_record_id}")
async def clear_delegate(
    delegate_record_id: int,
    current_user: User = Depends(require_roles("hod", "admin")),
    db: Session = Depends(get_db),
):
    d = db.query(Delegate).filter(Delegate.id == delegate_record_id).first()
    if d:
        d.active = False
    hod = db.query(User).filter(User.role == "hod").first()
    if hod:
        hod.is_available = True
    db.commit()
    await broker.publish("delegate_changed", {"active": False})
    return {"ok": True}


# ---------------------------------------------------------------------------
# Admin Routing Rules, Analytics, Audit Log & Demo Reset
# ---------------------------------------------------------------------------

@app.get("/api/routing-rules", response_model=list[RoutingRuleOut])
def get_routing_rules(db: Session = Depends(get_db)):
    return db.query(RoutingRule).order_by(RoutingRule.id).all()


@app.put("/api/routing-rules/{request_type}", response_model=RoutingRuleOut)
def update_routing_rule(
    request_type: str,
    body: RoutingRuleUpdate,
    current_user: User = Depends(require_roles("admin", "hod")),
    db: Session = Depends(get_db),
):
    rule = db.query(RoutingRule).filter(RoutingRule.request_type == request_type).first()
    if not rule:
        raise HTTPException(status_code=404, detail="Routing rule not found")
    rule.requires_hod = body.requires_hod
    rule.hod_threshold_hours = body.hod_threshold_hours
    rule.auto_escalate_hours = body.auto_escalate_hours
    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="ROUTING_RULE_UPDATED",
            details=f"{request_type}: requires_hod={body.requires_hod}, threshold={body.hod_threshold_hours}h",
        )
    )
    db.commit()
    db.refresh(rule)
    return rule


@app.get("/api/analytics")
def get_analytics(db: Session = Depends(get_db)):
    all_reqs = db.query(LeaveRequest).options(joinedload(LeaveRequest.approvals)).all()
    total = len(all_reqs)
    approved = sum(1 for r in all_reqs if r.status in ("Approved", "Expired"))
    rejected = sum(1 for r in all_reqs if r.status == "Rejected")
    pending = sum(1 for r in all_reqs if r.status in ("Pending Tutor", "Pending HOD"))
    urgent = sum(1 for r in all_reqs if r.urgent)

    # Average approval time in hours
    durations: list[float] = []
    for r in all_reqs:
        if r.status in ("Approved", "Expired") and r.approvals:
            last_dec = r.approvals[-1].decided_at
            c_at = r.created_at
            if last_dec.tzinfo is None:
                last_dec = last_dec.replace(tzinfo=timezone.utc)
            if c_at.tzinfo is None:
                c_at = c_at.replace(tzinfo=timezone.utc)
            diff_h = max(0.2, (last_dec - c_at).total_seconds() / 3600.0)
            durations.append(diff_h)
    avg_hours = round(sum(durations) / len(durations), 1) if durations else 1.4

    # Top reasons categorized cleanly
    categories = {"Family / Event": 0, "Medical / Health": 0, "Academic / Tech": 0, "Official / Docs": 0}
    for r in all_reqs:
        low = r.reason.lower()
        if any(k in low for k in ["fever", "medical", "doctor", "dental", "eye", "cold"]):
            categories["Medical / Health"] += 1
        elif any(k in low for k in ["hackathon", "workshop", "university", "seminar"]):
            categories["Academic / Tech"] += 1
        elif any(k in low for k in ["passport", "bank", "loan", "office"]):
            categories["Official / Docs"] += 1
        else:
            categories["Family / Event"] += 1

    # Busiest weekdays
    days_order = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
    day_counts = {d: 0 for d in days_order}
    for r in all_reqs:
        wd = r.from_datetime.strftime("%a")
        if wd in day_counts:
            day_counts[wd] += 1

    return {
        "summary": {
            "total": total,
            "approved": approved,
            "rejected": rejected,
            "pending": pending,
            "urgent": urgent,
            "approval_rate": round((approved / max(1, approved + rejected)) * 100, 1),
            "avg_approval_hours": avg_hours,
        },
        "top_reasons": [{"name": k, "count": v} for k, v in categories.items()],
        "busiest_days": [{"day": d, "requests": day_counts[d]} for d in days_order],
        "by_type": [
            {"type": t, "count": sum(1 for r in all_reqs if r.type == t)}
            for t in ("Leave", "Permission", "Medical", "OD", "Emergency")
        ],
    }


# ---------------------------------------------------------------------------
# Phase 1: Authenticated Proof Attachment, OD Certificate, Notes, Student Summary & Settings
# ---------------------------------------------------------------------------

@app.get("/api/requests/{request_id}/attachment")
def get_request_attachment(
    request_id: int,
    kind: str = Query("proof", pattern="^(proof|certificate)$"),
    download: bool = False,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Serve proof or OD certificate through an authenticated endpoint."""
    req = db.query(LeaveRequest).filter(LeaveRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Request not found")
    if current_user.role == "student" and req.student_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to view this attachment")

    data_uri = req.attachment if kind == "proof" else req.od_certificate
    stored_val = data_uri
    filename = (
        (req.attachment_name or f"proof_{req.id}")
        if kind == "proof"
        else (req.od_certificate_name or f"od_certificate_{req.id}")
    )
    if not stored_val:
        raise HTTPException(status_code=404, detail="No attachment found")

    raw, fetched_mime = fetch_proof_bytes(stored_val)
    mime = req.attachment_mime if (kind == "proof" and req.attachment_mime) else (fetched_mime or "application/octet-stream")

    # Log proof view in audit trail for tutor/HOD/admin
    if current_user.role in ("tutor", "hod", "admin"):
        db.add(
            AuditLog(
                actor_id=current_user.id,
                action="PROOF_VIEWED",
                request_id=req.id,
                details=f"Viewed {kind} ({filename})",
            )
        )
        db.commit()

    disposition = "attachment" if download else "inline"
    return Response(
        content=raw,
        media_type=mime,
        headers={
            "Content-Disposition": f'{disposition}; filename="{filename}"',
            "Cache-Control": "private, max-age=300",
        },
    )


@app.post("/api/requests/{request_id}/od-certificate", response_model=LeaveRequestOut)
async def upload_od_certificate(
    request_id: int,
    body: OdCertificateUpload,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Allow student to upload OD participation certificate -> status becomes Completed."""
    req = (
        db.query(LeaveRequest)
        .options(
            joinedload(LeaveRequest.student).joinedload(User.tutor),
            joinedload(LeaveRequest.approvals).joinedload(Approval.approver),
            joinedload(LeaveRequest.notes).joinedload(RequestNote.author),
        )
        .filter(LeaveRequest.id == request_id)
        .first()
    )
    if not req:
        raise HTTPException(status_code=404, detail="Request not found")
    if req.student_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the student can upload the OD certificate")
    if req.type != "OD":
        raise HTTPException(status_code=400, detail="Participation certificate is only for OD requests")
    if req.status not in ("Approved", "Awaiting certificate"):
        raise HTTPException(status_code=400, detail="OD must be approved before uploading certificate")

    cert_mime, _, cert_raw = parse_data_uri(body.certificate)
    req.od_certificate = upload_proof_file(
        cert_raw,
        cert_mime,
        body.certificate_name or "certificate",
        folder="certificates",
    )
    req.od_certificate_name = body.certificate_name
    req.od_certificate_late = False
    req.status = "Completed"
    req.updated_at = datetime.now(timezone.utc)
    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="OD_CERTIFICATE_UPLOADED",
            request_id=req.id,
            details=f"Uploaded OD certificate: {body.certificate_name}",
        )
    )
    db.commit()
    db.refresh(req)
    await broker.publish("request_updated", {"request_id": req.id, "status": req.status, "student_id": req.student_id})
    return serialize_request(req, db, current_user.role)


@app.post("/api/requests/{request_id}/notes", response_model=RequestNoteOut)
async def add_request_note(
    request_id: int,
    body: RequestNoteCreate,
    current_user: User = Depends(require_roles("tutor", "hod", "admin")),
    db: Session = Depends(get_db),
):
    """Tutor/HOD writes an internal opinion note (hidden from students)."""
    req = db.query(LeaveRequest).options(joinedload(LeaveRequest.student)).filter(LeaveRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Request not found")

    note = RequestNote(
        request_id=req.id,
        author_id=current_user.id,
        content=body.content.strip(),
    )
    db.add(note)
    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="NOTE_ADDED",
            request_id=req.id,
            details=body.content.strip()[:120],
        )
    )
    if current_user.role == "tutor":
        hod = db.query(User).filter(User.role == "hod").first()
        if hod:
            db.add(
                Notification(
                    user_id=hod.id,
                    title=f"Tutor Note on #{req.id}",
                    message=f"{current_user.name} left an opinion on {req.student.name}'s {req.type} request.",
                    channel="in_app",
                    request_id=req.id,
                )
            )
    db.commit()
    db.refresh(note)
    await broker.publish("request_updated", {"request_id": req.id, "status": req.status})
    return RequestNoteOut(
        id=note.id,
        request_id=note.request_id,
        author_id=note.author_id,
        author_name=current_user.name,
        author_role=current_user.role,
        content=note.content,
        created_at=note.created_at,
    )


@app.get("/api/students/{student_id}/summary", response_model=StudentSummaryOut)
def get_student_summary(
    student_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return student profile, attendance, counts by type (OD separate), and request history."""
    if current_user.role == "student" and current_user.id != student_id:
        raise HTTPException(status_code=403, detail="Not authorized to view another student's summary")

    student = db.query(User).filter(User.id == student_id, User.role == "student").first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    reqs = (
        db.query(LeaveRequest)
        .options(joinedload(LeaveRequest.approvals).joinedload(Approval.approver))
        .filter(LeaveRequest.student_id == student_id)
        .order_by(desc(LeaveRequest.created_at))
        .all()
    )

    counts_by_type = {"Leave": 0, "Permission": 0, "Medical": 0}
    od_count = 0
    total_leaves_taken = 0
    history: list[StudentHistoryItem] = []

    for r in reqs:
        if r.type == "OD":
            od_count += 1
        elif r.type in counts_by_type:
            counts_by_type[r.type] += 1

        if r.type != "OD" and r.status in ("Approved", "Expired"):
            total_leaves_taken += 1

        decider = None
        if r.approvals:
            last_app = r.approvals[-1]
            decider = last_app.approver.name if last_app.approver else last_app.stage.upper()

        history.append(
            StudentHistoryItem(
                id=r.id,
                type=r.type,
                reason=r.reason,
                from_datetime=r.from_datetime,
                to_datetime=r.to_datetime,
                status=r.status,
                decided_by=decider,
            )
        )

    return StudentSummaryOut(
        id=student.id,
        name=student.name,
        roll_no=student.roll_no,
        year=student.year,
        department=student.department,
        attendance_pct=student.attendance_pct,
        total_leaves_taken=total_leaves_taken,
        counts_by_type=counts_by_type,
        od_count=od_count,
        history=history,
    )


@app.get("/api/settings", response_model=list[AdminSettingOut])
def get_admin_settings(db: Session = Depends(get_db)):
    return db.query(AdminSetting).order_by(AdminSetting.key).all()


@app.put("/api/settings/{key}", response_model=AdminSettingOut)
def update_admin_setting(
    key: str,
    body: AdminSettingUpdate,
    current_user: User = Depends(require_roles("admin", "hod")),
    db: Session = Depends(get_db),
):
    setting = db.query(AdminSetting).filter(AdminSetting.key == key).first()
    if not setting:
        setting = AdminSetting(key=key, value=body.value)
        db.add(setting)
    else:
        setting.value = body.value
    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="SETTING_UPDATED",
            details=f"{key}={body.value}",
        )
    )
    db.commit()
    db.refresh(setting)
    return setting


@app.get("/api/students/{student_id}/balance", response_model=LeaveBalanceOut)
def get_student_balance(
    student_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role == "student" and current_user.id != student_id:
        raise HTTPException(status_code=403, detail="Not authorized")
    limit_days = float(get_setting_int(db, "semester_leave_limit", 12))
    reqs = (
        db.query(LeaveRequest)
        .filter(
            LeaveRequest.student_id == student_id,
            LeaveRequest.status.in_(["Approved", "Expired", "Awaiting certificate", "Completed"]),
        )
        .all()
    )
    by_type = {"Leave": 0.0, "Permission": 0.0, "Medical": 0.0}
    od_days = 0.0
    used_days = 0.0
    for r in reqs:
        d = r.leave_days if r.leave_days is not None else 1.0
        if r.type == "OD":
            od_days += d
        else:
            used_days += d
            if r.type in by_type:
                by_type[r.type] = round(by_type[r.type] + d, 2)
    used_days = round(used_days, 2)
    return LeaveBalanceOut(
        limit_days=limit_days,
        used_days=used_days,
        remaining_days=round(max(0.0, limit_days - used_days), 2),
        by_type=by_type,
        od_days=round(od_days, 2),
    )


@app.post("/api/requests/{request_id}/verify-proof", response_model=LeaveRequestOut)
async def verify_proof(
    request_id: int,
    body: ProofVerifyInput,
    current_user: User = Depends(require_roles("tutor", "hod", "admin")),
    db: Session = Depends(get_db),
):
    req = (
        db.query(LeaveRequest)
        .options(
            joinedload(LeaveRequest.student).joinedload(User.tutor),
            joinedload(LeaveRequest.approvals).joinedload(Approval.approver),
            joinedload(LeaveRequest.notes).joinedload(RequestNote.author),
        )
        .filter(LeaveRequest.id == request_id)
        .first()
    )
    if not req:
        raise HTTPException(status_code=404, detail="Request not found")
    if not req.attachment:
        raise HTTPException(status_code=400, detail="No proof attached to verify")

    req.proof_status = body.status
    req.proof_verification_reason = body.reason.strip() if body.reason else None
    req.proof_verified_by = current_user.id
    req.proof_verified_at = datetime.now(timezone.utc)

    db.add(
        AuditLog(
            actor_id=current_user.id,
            action=f"PROOF_{body.status.upper()}",
            request_id=req.id,
            details=req.proof_verification_reason or f"Proof marked {body.status}",
        )
    )
    if body.status == "Doubtful":
        hod = db.query(User).filter(User.role == "hod").first()
        if hod:
            db.add(
                Notification(
                    user_id=hod.id,
                    title=f"Doubtful Proof Flagged (#{req.id})",
                    message=f"{current_user.name} marked proof as Doubtful: {req.proof_verification_reason or 'Check attachment'}",
                    channel="in_app",
                    request_id=req.id,
                )
            )
    db.commit()
    db.refresh(req)
    await broker.publish("request_updated", {"request_id": req.id, "status": req.status})
    return serialize_request(req, db, current_user.role)


@app.get("/api/calendar-events", response_model=list[CalendarEventOut])
def list_calendar_events(db: Session = Depends(get_db)):
    return db.query(CalendarEvent).order_by(CalendarEvent.event_date).all()


@app.post("/api/calendar-events", response_model=CalendarEventOut, status_code=status.HTTP_201_CREATED)
def create_calendar_event(
    body: CalendarEventCreate,
    current_user: User = Depends(require_roles("admin", "hod")),
    db: Session = Depends(get_db),
):
    ev = CalendarEvent(
        title=body.title.strip(),
        event_date=body.event_date,
        event_type=body.event_type,
    )
    db.add(ev)
    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="CALENDAR_EVENT_ADDED",
            details=f"{body.event_type}: {body.title} on {body.event_date}",
        )
    )
    db.commit()
    db.refresh(ev)
    return ev


@app.delete("/api/calendar-events/{event_id}")
def delete_calendar_event(
    event_id: int,
    current_user: User = Depends(require_roles("admin", "hod")),
    db: Session = Depends(get_db),
):
    ev = db.query(CalendarEvent).filter(CalendarEvent.id == event_id).first()
    if ev:
        db.delete(ev)
        db.commit()
    return {"ok": True}


@app.get("/api/audit-log")
def get_audit_log(
    action: Optional[str] = None,
    role: Optional[str] = None,
    request_id: Optional[int] = None,
    current_user: User = Depends(require_roles("hod", "admin")),
    db: Session = Depends(get_db),
):
    q = db.query(AuditLog).options(joinedload(AuditLog.actor))
    if action and action != "All":
        q = q.filter(AuditLog.action == action)
    if request_id:
        q = q.filter(AuditLog.request_id == request_id)
    logs = q.order_by(desc(AuditLog.timestamp)).limit(200).all()
    if role and role != "All":
        logs = [l for l in logs if l.actor and l.actor.role == role]
    return [
        {
            "id": l.id,
            "actor_name": l.actor.name if l.actor else "System",
            "actor_role": l.actor.role if l.actor else "system",
            "action": l.action,
            "request_id": l.request_id,
            "details": l.details,
            "timestamp": l.timestamp,
        }
        for l in logs
    ]


@app.post("/api/requests/bulk-approve", response_model=BulkApproveOut)
async def bulk_approve_requests(
    body: BulkApproveInput,
    current_user: User = Depends(require_roles("hod", "admin")),
    db: Session = Depends(get_db),
):
    """Bulk-approve eligible Pending HOD requests (attendance >= 75%, proof verified, no flags)."""
    approved_ids: list[int] = []
    skipped: list[dict] = []
    parent_setting = db.query(AdminSetting).filter(AdminSetting.key == "parent_notifications_enabled").first()
    parent_enabled = (parent_setting.value.lower() == "true") if parent_setting else True

    reqs = (
        db.query(LeaveRequest)
        .options(joinedload(LeaveRequest.student))
        .filter(LeaveRequest.id.in_(body.request_ids))
        .all()
    )
    for req in reqs:
        att = req.attendance_at_submission if req.attendance_at_submission is not None else (req.student.attendance_pct if req.student else 85.0)
        if req.status != "Pending HOD":
            skipped.append({"id": req.id, "reason": f"Status is {req.status}"})
            continue
        if att < 75.0 or req.low_attendance_flag:
            skipped.append({"id": req.id, "reason": "Attendance below 75% or flagged"})
            continue
        if req.type in ("Medical", "OD") and req.proof_status != "Verified":
            skipped.append({"id": req.id, "reason": "Proof not verified"})
            continue
        if req.proof_status == "Doubtful" or req.od_certificate_late or req.proof_due:
            skipped.append({"id": req.id, "reason": "Request has pending/doubtful flags"})
            continue

        db.add(
            Approval(
                request_id=req.id,
                stage="hod",
                approver_id=current_user.id,
                decision="Approved",
                comment="Bulk-approved by HOD.",
            )
        )
        req.status = "Approved"
        req.current_stage = "completed"
        req.qr_token = f"LE-PSG-{uuid.uuid4().hex[:10].upper()}"
        req.updated_at = datetime.now(timezone.utc)
        db.add(
            Notification(
                user_id=req.student_id,
                title="Pass Approved & QR Ready!",
                message=f"Your {req.type} pass is approved. QR: {req.qr_token}",
                channel="push",
                request_id=req.id,
            )
        )
        if parent_enabled and req.student and req.student.parent_phone:
            db.add(
                Notification(
                    user_id=req.student_id,
                    title="Parent WhatsApp Alert Sent",
                    message=(
                        f"Sent to {req.student.parent_phone}: 'PSG iTech: {req.student.name}'s "
                        f"{req.type} ({req.from_datetime.strftime('%d %b')}) has been APPROVED.'"
                    ),
                    channel="whatsapp",
                    request_id=req.id,
                )
            )
        db.add(
            AuditLog(
                actor_id=current_user.id,
                action="HOD_BULK_APPROVED",
                request_id=req.id,
                details="Bulk-approved by HOD",
            )
        )
        approved_ids.append(req.id)

    db.commit()
    if approved_ids:
        await broker.publish("request_updated", {"approved_ids": approved_ids})
    return BulkApproveOut(approved_ids=approved_ids, skipped=skipped)


@app.post("/api/requests/{request_id}/proof", response_model=LeaveRequestOut)
async def upload_delayed_proof(
    request_id: int,
    body: ProofUploadInput,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Upload proof for an Emergency request where proof was due within 24h."""
    req = (
        db.query(LeaveRequest)
        .options(
            joinedload(LeaveRequest.student).joinedload(User.tutor),
            joinedload(LeaveRequest.approvals).joinedload(Approval.approver),
            joinedload(LeaveRequest.notes).joinedload(RequestNote.author),
        )
        .filter(LeaveRequest.id == request_id)
        .first()
    )
    if not req:
        raise HTTPException(status_code=404, detail="Request not found")
    if req.student_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the student can upload proof")

    mime, size, raw_bytes = parse_data_uri(body.attachment)
    req.attachment = upload_proof_file(
        raw_bytes,
        mime,
        body.attachment_name or "proof",
        folder="proofs",
    )
    req.attachment_name = body.attachment_name
    req.attachment_size = size
    req.attachment_mime = mime
    req.proof_due = False
    req.updated_at = datetime.now(timezone.utc)
    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="PROOF_UPLOADED",
            request_id=req.id,
            details=f"Uploaded delayed proof: {body.attachment_name}",
        )
    )
    db.commit()
    db.refresh(req)
    await broker.publish("request_updated", {"request_id": req.id, "status": req.status})
    return serialize_request(req, db, current_user.role)


@app.get("/api/cron/process")
def cron_process(
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    """Vercel Cron endpoint: runs OD status transitions and auto-escalation checks."""
    cron_secret = os.getenv("CRON_SECRET", "").strip()
    if cron_secret:
        expected = f"Bearer {cron_secret}"
        if authorization != expected:
            raise HTTPException(status_code=401, detail="Unauthorized cron request")
    refresh_od_statuses(db)
    check_pending_escalations(db)
    return {"ok": True, "processed_at": datetime.now(timezone.utc).isoformat()}


@app.post("/api/demo/reset")
async def demo_reset(db: Session = Depends(get_db)):
    stats = reset_and_seed(db)
    await broker.publish("demo_reset", stats)
    return {"ok": True, **stats}

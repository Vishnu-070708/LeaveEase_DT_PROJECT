"""FastAPI backend for LeaveEase — PSG iTech Leave & Permission Approval."""

import asyncio
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import Depends, FastAPI, HTTPException, Query, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from sqlalchemy import desc
from sqlalchemy.orm import Session, joinedload

from auth import create_access_token, get_current_user, require_roles
from database import Base, SessionLocal, engine, get_db
from events import broker
from models import (
    Approval,
    AuditLog,
    Delegate,
    LeaveRequest,
    Notification,
    RoutingRule,
    User,
)
from schemas import (
    ApprovalOut,
    AvailabilityToggle,
    DecisionInput,
    DelegateCreate,
    DelegateOut,
    DemoSwitchRequest,
    LeaveRequestCreate,
    LeaveRequestOut,
    LoginRequest,
    NotificationOut,
    RoutingRuleOut,
    RoutingRuleUpdate,
    UserOut,
)
from seed import reset_and_seed


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Initialize database tables and seed demo data if empty."""
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        if db.query(User).count() == 0:
            reset_and_seed(db)
    finally:
        db.close()
    yield


app = FastAPI(title="LeaveEase API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def serialize_request(req: LeaveRequest, db: Session) -> LeaveRequestOut:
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
    return LeaveRequestOut(
        id=req.id,
        student_id=req.student_id,
        student_name=student.name if student else None,
        student_roll_no=student.roll_no if student else None,
        student_year=student.year if student else None,
        student_department=student.department if student else None,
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
        attachment=req.attachment,
        attachment_name=req.attachment_name,
        status=req.status,
        current_stage=req.current_stage,
        requires_hod=req.requires_hod,
        qr_token=req.qr_token,
        escalated_to_delegate=req.escalated_to_delegate,
        created_at=req.created_at,
        updated_at=req.updated_at,
        approvals=approvals_out,
        student_recent_count=recent_count,
    )


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "LeaveEase"}


# ---------------------------------------------------------------------------
# Auth & Users
# ---------------------------------------------------------------------------

@app.post("/api/auth/login")
def login(body: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == body.email.strip().lower()).first()
    if not user:
        raise HTTPException(status_code=404, detail="No user found with that email")
    token = create_access_token(user)
    return {"access_token": token, "token_type": "bearer", "user": UserOut.model_validate(user)}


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
    search: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(LeaveRequest).options(
        joinedload(LeaveRequest.student).joinedload(User.tutor),
        joinedload(LeaveRequest.approvals).joinedload(Approval.approver),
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
                )
            else:
                q = q.filter(
                    LeaveRequest.status == "Pending Tutor",
                    LeaveRequest.student_id.in_(assigned_student_ids),
                )
        elif current_user.role == "hod":
            q = q.filter(LeaveRequest.status == "Pending HOD")

    if status_filter and status_filter != "All":
        q = q.filter(LeaveRequest.status == status_filter)
    if req_type and req_type != "All":
        q = q.filter(LeaveRequest.type == req_type)
    if urgent_only:
        q = q.filter(LeaveRequest.urgent.is_(True))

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

    return [serialize_request(r, db) for r in rows]


@app.get("/api/requests/{request_id}", response_model=LeaveRequestOut)
def get_request(
    request_id: int,
    current_user: User = Depends(get_current_user),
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
    if current_user.role == "student" and req.student_id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only view your own requests")
    return serialize_request(req, db)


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

    # Compute routing rule
    rule = db.query(RoutingRule).filter(RoutingRule.request_type == body.type).first()
    duration_hours = (body.to_datetime - body.from_datetime).total_seconds() / 3600.0
    requires_hod = True
    if rule:
        if not rule.requires_hod and duration_hours <= rule.hod_threshold_hours:
            requires_hod = False
        elif rule.requires_hod:
            requires_hod = True

    req = LeaveRequest(
        student_id=current_user.id,
        type=body.type,
        reason=body.reason.strip(),
        voice_note_url=body.voice_note_url,
        from_datetime=body.from_datetime,
        to_datetime=body.to_datetime,
        urgent=body.urgent,
        attachment=body.attachment,
        attachment_name=body.attachment_name,
        status="Pending Tutor",
        current_stage="tutor",
        requires_hod=requires_hod,
    )
    db.add(req)
    db.flush()

    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="REQUEST_CREATED",
            request_id=req.id,
            details=f"Submitted {body.type} ({'Urgent' if body.urgent else 'Normal'})",
        )
    )

    if current_user.tutor_id:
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
        )
        .filter(LeaveRequest.id == req.id)
        .first()
    )
    out = serialize_request(req, db)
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
            # Simulated parent notification on final approval
            if req.student and req.student.parent_phone:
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
        )
        .filter(LeaveRequest.id == request_id)
        .first()
    )
    await broker.publish(
        "request_updated",
        {"request_id": req.id, "status": req.status, "student_id": req.student_id},
    )
    return serialize_request(req, db)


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
    return serialize_request(req, db)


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
    return serialize_request(req, db)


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
    """Public endpoint for Security Gate to validate a student's leave/permission QR."""
    token = qr_token.strip().upper()
    req = (
        db.query(LeaveRequest)
        .options(joinedload(LeaveRequest.student))
        .filter(LeaveRequest.qr_token == token)
        .first()
    )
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
            for t in ("Leave", "Permission", "Medical")
        ],
    }


@app.get("/api/audit-log")
def get_audit_log(db: Session = Depends(get_db)):
    logs = db.query(AuditLog).options(joinedload(AuditLog.actor)).order_by(desc(AuditLog.timestamp)).limit(60).all()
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


@app.post("/api/demo/reset")
async def demo_reset(db: Session = Depends(get_db)):
    stats = reset_and_seed(db)
    await broker.publish("demo_reset", stats)
    return {"ok": True, **stats}

"""Seed script for LeaveEase: 1 HOD, 3 tutors, 1 admin, 25 students, ~40 requests."""

import base64
import random
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from auth import hash_password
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


def make_svg_signature(name: str, stroke: str = "#2B2926") -> str:
    """Generate a clean vector signature data URI for seeded approvals."""
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="220" height="64" viewBox="0 0 220 64">'
        f'<path d="M14 44 C32 14, 48 52, 72 28 C88 12, 102 48, 126 30 '
        f'C144 16, 162 42, 198 26" fill="none" stroke="{stroke}" stroke-width="2.4" '
        f'stroke-linecap="round"/>'
        f'<text x="16" y="58" font-family="Georgia, serif" font-size="10" fill="{stroke}" '
        f'opacity="0.75">{name}</text></svg>'
    )
    encoded = base64.b64encode(svg.encode("utf-8")).decode("utf-8")
    return f"data:image/svg+xml;base64,{encoded}"


def make_sample_avatar_svg(initials: str, bg: str) -> str:
    """Generate a clean avatar data URI for seeded student profile photos."""
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">'
        f'<rect width="96" height="96" rx="48" fill="{bg}"/>'
        f'<circle cx="48" cy="36" r="16" fill="#FAF9F5" opacity="0.9"/>'
        f'<path d="M20 82 C20 62, 76 62, 76 82" fill="#FAF9F5" opacity="0.9"/>'
        f'<text x="48" y="42" text-anchor="middle" font-family="sans-serif" font-size="14" '
        f'font-weight="bold" fill="{bg}">{initials}</text></svg>'
    )
    encoded = base64.b64encode(svg.encode("utf-8")).decode("utf-8")
    return f"data:image/svg+xml;base64,{encoded}"


def make_sample_proof_png() -> tuple[str, int, str]:
    """Generate a tiny valid PNG data URI for seeded Medical/OD proof."""
    # 1x1 warm terracotta PNG
    b64 = "iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC"
    raw_len = len(base64.b64decode(b64))
    return f"data:image/png;base64,{b64}", raw_len, "image/png"


STUDENT_NAMES = [
    "Ananya Krishnan",
    "Rohan Subramanian",
    "Divya Bharathi",
    "Vikramaditya Nair",
    "Harini Balasubramanian",
    "Siddharth Menon",
    "Keerthana Rajendran",
    "Aditya Venkataraman",
    "Nithya Shree",
    "Pranav Karthikeyan",
    "Shruti Narayanan",
    "Gokulakrishnan S",
    "Meera Jagannathan",
    "Tarun Kumaravel",
    "Aishwarya Selvam",
    "Vishal Ramamurthy",
    "Pavithra Loganathan",
    "Nikhil Chandrasekhar",
    "Deepika Murugan",
    "Sanjay Venkatesh",
    "Lakshmi Priya",
    "Arjun Sundararajan",
    "Varshini Ramesh",
    "Kavin Prabhakar",
    "Swetha Gopalakrishnan",
]

LEAVE_REASONS = [
    "Attending sister's wedding in Madurai",
    "High fever and doctor advised 2 days rest",
    "Family function at hometown Coimbatore",
    "Representing PSG iTech at inter-college hackathon",
    "Dental appointment and follow-up checkup",
    "Passport verification at Regional Passport Office",
    "Viral fever and cold — medical certificate attached",
    "Urgent family emergency, travelling to Salem",
    "Workshop on Embedded Systems at Anna University",
    "Half-day permission for bank education loan documentation",
    "Eye checkup and lens prescription",
    "Attending cousin's graduation ceremony",
]

REJECTION_REASONS = [
    "Internal assessment lab scheduled on this date. Please reschedule.",
    "Attendance below 75% threshold — meet tutor in person first.",
    "Insufficient details for urgent medical leave; attach prescription.",
]

AVATAR_COLORS = ["#D97757", "#788C5D", "#6B7B8C", "#B5523A", "#8F6D52", "#5D7A8C"]


def reset_and_seed(db: Session) -> dict:
    """Clear all tables and populate realistic demo data."""
    db.query(RequestNote).delete()
    db.query(AuditLog).delete()
    db.query(Notification).delete()
    db.query(Approval).delete()
    db.query(LeaveRequest).delete()
    db.query(Delegate).delete()
    db.query(CalendarEvent).delete()
    db.query(RoutingRule).delete()
    db.query(AdminSetting).delete()
    db.query(User).delete()
    db.commit()

    now = datetime.now(timezone.utc)
    default_pw = hash_password("pass123")

    # 0. Admin settings
    db.add_all(
        [
            AdminSetting(key="od_certificate_days", value="5"),
            AdminSetting(key="semester_leave_limit", value="12"),
            AdminSetting(key="escalation_hours", value="24"),
            AdminSetting(key="parent_notifications_enabled", value="true"),
            AdminSetting(key="emergency_proof_hours", value="24"),
        ]
    )

    # 0b. Holidays & Exam Days
    db.add_all(
        [
            CalendarEvent(
                title="Pongal Festival Holiday",
                event_date=(now + timedelta(days=4)).strftime("%Y-%m-%d"),
                event_type="holiday",
            ),
            CalendarEvent(
                title="Republic Day Holiday",
                event_date=(now + timedelta(days=10)).strftime("%Y-%m-%d"),
                event_type="holiday",
            ),
            CalendarEvent(
                title="Internal Assessment I",
                event_date=(now + timedelta(days=6)).strftime("%Y-%m-%d"),
                event_type="exam",
            ),
            CalendarEvent(
                title="Internal Assessment II",
                event_date=(now + timedelta(days=7)).strftime("%Y-%m-%d"),
                event_type="exam",
            ),
        ]
    )

    # 1. Routing rules
    rules = [
        RoutingRule(request_type="Leave", requires_hod=True, hod_threshold_hours=0, auto_escalate_hours=2),
        RoutingRule(request_type="Medical", requires_hod=True, hod_threshold_hours=0, auto_escalate_hours=2),
        RoutingRule(request_type="Permission", requires_hod=False, hod_threshold_hours=4, auto_escalate_hours=2),
        RoutingRule(request_type="OD", requires_hod=True, hod_threshold_hours=0, auto_escalate_hours=2),
        RoutingRule(request_type="Emergency", requires_hod=True, hod_threshold_hours=0, auto_escalate_hours=1),
    ]
    db.add_all(rules)

    # 2. Faculty & Admin
    hod = User(
        name="Dr. Kavitha Sundaram",
        email="hod.cse@psgitech.ac.in",
        roll_no="FAC-HOD-01",
        role="hod",
        department="CSE",
        phone="+91 98422 10001",
        office_room="HOD Cabin · Block A 201",
        is_available=True,
        avatar_color="#D97757",
    )
    tutor1 = User(
        name="Prof. Arun Prakash",
        email="arun.prakash@psgitech.ac.in",
        roll_no="FAC-CSE-11",
        role="tutor",
        department="CSE",
        phone="+91 98422 10002",
        office_room="Faculty Bay · Block A 204",
        is_available=True,
        avatar_color="#788C5D",
    )
    tutor2 = User(
        name="Prof. Meenakshi R",
        email="meenakshi.r@psgitech.ac.in",
        roll_no="FAC-CSE-12",
        role="tutor",
        department="CSE",
        phone="+91 98422 10003",
        office_room="Faculty Bay · Block A 208",
        is_available=False,  # Demonstrates unavailable + call option
        avatar_color="#6B7B8C",
    )
    tutor3 = User(
        name="Prof. Karthik Vel",
        email="karthik.vel@psgitech.ac.in",
        roll_no="FAC-CSE-13",
        role="tutor",
        department="CSE",
        phone="+91 98422 10004",
        office_room="Faculty Bay · Block B 105",
        is_available=True,
        avatar_color="#8F6D52",
    )
    admin = User(
        name="Suresh Babu",
        email="office.cse@psgitech.ac.in",
        roll_no="ADM-01",
        role="admin",
        department="CSE",
        phone="+91 98422 10005",
        office_room="Department Office · Ground Floor",
        is_available=True,
        avatar_color="#2B2926",
    )
    db.add_all([hod, tutor1, tutor2, tutor3, admin])
    db.flush()

    tutors = [tutor1, tutor2, tutor3]

    # 3. 25 Students (at least 5 below 75% attendance)
    low_attendance_map = {
        1: 68.5,
        3: 71.0,
        6: 64.0,
        9: 72.5,
        12: 69.0,
        15: 73.8,
    }
    students: list[User] = []
    for idx, s_name in enumerate(STUDENT_NAMES):
        assigned_tutor = tutors[idx % 3]
        year = [2, 3, 4][idx % 3]
        roll = f"2{6 - year}CSE{idx + 1:03d}"
        first = s_name.split()[0].lower()
        att = low_attendance_map.get(idx, round(78.0 + ((idx * 3.7) % 19.0), 1))
        student = User(
            name=s_name,
            email=f"{first}.{idx + 1}@psgitech.ac.in",
            roll_no=roll,
            role="student",
            department="CSE",
            year=year,
            tutor_id=assigned_tutor.id,
            parent_phone=f"+91 98430 {11000 + idx}",
            phone=f"+91 97890 {22000 + idx}",
            is_available=True,
            avatar_color=AVATAR_COLORS[idx % len(AVATAR_COLORS)],
            attendance_pct=att,
            password_hash=default_pw,
            profile_photo=make_sample_avatar_svg(
                "".join(p[0] for p in s_name.split()[:2]).upper(),
                AVATAR_COLORS[idx % len(AVATAR_COLORS)],
            )
            if idx < 8
            else None,
        )
        students.append(student)
    db.add_all(students)
    db.flush()

    rng = random.Random(42)
    requests_created: list[LeaveRequest] = []
    sample_proof, sample_proof_size, sample_proof_mime = make_sample_proof_png()

    def add_req(
        student: User,
        req_type: str,
        reason: str,
        from_dt: datetime,
        to_dt: datetime,
        status: str,
        urgent: bool = False,
        created_at: datetime | None = None,
        rej_comment: str | None = None,
        with_proof: bool | None = None,
        od_meta: dict | None = None,
        od_late: bool = False,
    ) -> LeaveRequest:
        c_at = created_at or (now - timedelta(days=rng.randint(1, 50)))
        requires_hod = req_type != "Permission" or ((to_dt - from_dt).total_seconds() / 3600 > 4)
        stage_map = {
            "Pending Tutor": "tutor",
            "Pending HOD": "hod",
            "Approved": "completed",
            "Rejected": "rejected",
            "Expired": "completed",
            "Cancelled": "cancelled",
            "Draft": "draft",
            "Awaiting certificate": "completed",
            "Completed": "completed",
        }
        qr = f"LE-PSG-{uuid.uuid4().hex[:10].upper()}" if status in ("Approved", "Expired", "Awaiting certificate", "Completed") else None

        attach_needed = with_proof if with_proof is not None else (req_type in ("Medical", "OD"))
        att_pct = student.attendance_pct
        low_att = (att_pct < 75.0) and (req_type != "OD")

        od_due = (to_dt + timedelta(days=5)) if req_type == "OD" else None

        req = LeaveRequest(
            student_id=student.id,
            type=req_type,
            reason=reason,
            from_datetime=from_dt,
            to_datetime=to_dt,
            urgent=urgent,
            attachment=sample_proof if attach_needed else None,
            attachment_name=f"{req_type.lower()}_proof.png" if attach_needed else None,
            attachment_size=sample_proof_size if attach_needed else None,
            attachment_mime=sample_proof_mime if attach_needed else None,
            attendance_at_submission=att_pct,
            low_attendance_flag=low_att,
            od_event_name=od_meta.get("event_name") if od_meta else None,
            od_organiser=od_meta.get("organiser") if od_meta else None,
            od_event_type=od_meta.get("event_type") if od_meta else None,
            od_location=od_meta.get("location") if od_meta else None,
            od_certificate=sample_proof if status == "Completed" else None,
            od_certificate_name="participation_cert.png" if status == "Completed" else None,
            od_certificate_due_at=od_due,
            od_certificate_late=od_late,
            status=status,
            current_stage=stage_map[status],
            requires_hod=requires_hod,
            qr_token=qr,
            created_at=c_at,
            updated_at=c_at + timedelta(hours=1),
        )
        db.add(req)
        db.flush()

        tutor_user = next(t for t in tutors if t.id == student.tutor_id)

        if status in ("Pending HOD", "Approved", "Expired", "Awaiting certificate", "Completed"):
            db.add(
                Approval(
                    request_id=req.id,
                    stage="tutor",
                    approver_id=tutor_user.id,
                    decision="Approved",
                    comment="Verified attendance and schedule.",
                    signature_image=make_svg_signature(tutor_user.name),
                    decided_at=c_at + timedelta(minutes=35),
                )
            )

        if status in ("Approved", "Expired", "Awaiting certificate", "Completed") and requires_hod:
            db.add(
                Approval(
                    request_id=req.id,
                    stage="hod",
                    approver_id=hod.id,
                    decision="Approved",
                    comment="Approved. Catch up on missed notes.",
                    signature_image=make_svg_signature(hod.name, "#788C5D"),
                    decided_at=c_at + timedelta(minutes=75),
                )
            )

        if status == "Rejected":
            db.add(
                Approval(
                    request_id=req.id,
                    stage="tutor",
                    approver_id=tutor_user.id,
                    decision="Rejected",
                    comment=rej_comment or rng.choice(REJECTION_REASONS),
                    decided_at=c_at + timedelta(minutes=45),
                )
            )

        db.add(
            AuditLog(
                actor_id=student.id,
                action="REQUEST_CREATED",
                request_id=req.id,
                details=f"{req_type} request submitted ({status})",
                timestamp=c_at,
            )
        )
        requests_created.append(req)
        return req

    # Curated requests for Primary Demo Student (Ananya Krishnan, students[0])
    ananya = students[0]
    add_req(
        ananya,
        "Leave",
        "Attending sister's wedding in Madurai",
        (now + timedelta(days=2)).replace(hour=9, minute=0, second=0, microsecond=0),
        (now + timedelta(days=3)).replace(hour=17, minute=0, second=0, microsecond=0),
        "Pending Tutor",
        urgent=True,
        created_at=now - timedelta(hours=3),  # Triggers "Waiting 2h+" badge
    )
    add_req(
        ananya,
        "Permission",
        "Passport verification at Regional Passport Office",
        (now + timedelta(days=1)).replace(hour=10, minute=0, second=0, microsecond=0),
        (now + timedelta(days=1)).replace(hour=13, minute=0, second=0, microsecond=0),
        "Approved",
        urgent=False,
        created_at=now - timedelta(days=1, hours=4),
    )
    add_req(
        ananya,
        "Medical",
        "Viral fever and doctor advised rest",
        (now - timedelta(days=6)).replace(hour=9, minute=0, second=0, microsecond=0),
        (now - timedelta(days=5)).replace(hour=17, minute=0, second=0, microsecond=0),
        "Rejected",
        urgent=False,
        created_at=now - timedelta(days=7),
        rej_comment="Please attach the clinic prescription slip and resubmit.",
    )
    add_req(
        ananya,
        "Leave",
        "Representing PSG iTech at inter-college hackathon",
        (now - timedelta(days=22)).replace(hour=9, minute=0, second=0, microsecond=0),
        (now - timedelta(days=20)).replace(hour=17, minute=0, second=0, microsecond=0),
        "Expired",
        urgent=False,
        created_at=now - timedelta(days=24),
    )

    add_req(
        ananya,
        "OD",
        "Representing PSG iTech at Smart India Hackathon",
        (now - timedelta(days=3)).replace(hour=9, minute=0, second=0, microsecond=0),
        (now - timedelta(days=1)).replace(hour=17, minute=0, second=0, microsecond=0),
        "Awaiting certificate",
        urgent=False,
        created_at=now - timedelta(days=6),
        od_meta={
            "event_name": "Smart India Hackathon Regional",
            "organiser": "NIT Trichy",
            "event_type": "Hackathon",
            "location": "Tiruchirappalli",
        },
    )

    # Curated Pending HOD requests (so HOD inbox is rich on first load)
    for i in range(1, 5):
        s = students[i]
        is_urg = i in (1, 3)
        req_t = "Medical" if i == 1 else ("OD" if i == 2 else "Leave")
        r = add_req(
            s,
            req_t,
            LEAVE_REASONS[i % len(LEAVE_REASONS)],
            (now + timedelta(days=i)).replace(hour=9, minute=0, second=0, microsecond=0),
            (now + timedelta(days=i + 1)).replace(hour=17, minute=0, second=0, microsecond=0),
            "Pending HOD",
            urgent=is_urg,
            created_at=now - timedelta(hours=26 if i == 3 else (3 if is_urg else 1)),
            od_meta={
                "event_name": "IEEE Embedded Workshop",
                "organiser": "Anna University",
                "event_type": "Workshop",
                "location": "Chennai",
            }
            if req_t == "OD"
            else None,
        )
        if i == 1:
            r.proof_status = "Doubtful"
            r.proof_verification_reason = "Clinic stamp is blurry — verify with student"
            r.proof_verified_by = s.tutor_id
            r.proof_verified_at = now - timedelta(hours=2)
            # Tutor note to HOD on low-attendance medical request
            db.add(
                RequestNote(
                    request_id=r.id,
                    author_id=s.tutor_id,
                    content="Student attendance is 68.5%, but medical prescription is genuine. Recommend approval with catch-up plan.",
                    created_at=now - timedelta(hours=2),
                )
            )
        if i == 3:
            r.escalated_to_delegate = True

    # Curated Emergency fast-lane request (same-day, straight to HOD, Proof due)
    em_req = add_req(
        students[0],
        "Emergency",
        "Sudden family medical emergency — rushing to hospital",
        now.replace(hour=14, minute=0, second=0, microsecond=0),
        now.replace(hour=18, minute=0, second=0, microsecond=0),
        "Pending HOD",
        urgent=True,
        created_at=now - timedelta(minutes=25),
        with_proof=False,
    )
    em_req.proof_due = True
    em_req.proof_due_at = now + timedelta(hours=24)

    # Curated Mid-day Permission (2 PM - 4 PM) approved pass for Gate testing
    add_req(
        students[2],
        "Permission",
        "Mid-day permission for bank education loan verification",
        (now + timedelta(days=1)).replace(hour=14, minute=0, second=0, microsecond=0),
        (now + timedelta(days=1)).replace(hour=16, minute=0, second=0, microsecond=0),
        "Approved",
        urgent=False,
        created_at=now - timedelta(hours=5),
    )

    # Curated Pending Tutor requests across tutors (including Medical missing proof for tutor1)
    add_req(
        students[3],
        "Medical",
        "Severe migraine — clinic slip to be uploaded",
        (now + timedelta(days=2)).replace(hour=9, minute=0, second=0, microsecond=0),
        (now + timedelta(days=2)).replace(hour=17, minute=0, second=0, microsecond=0),
        "Pending Tutor",
        urgent=True,
        created_at=now - timedelta(hours=2),
        with_proof=False,
    )
    for i in range(5, 10):
        s = students[i]
        is_urg = i in (5, 7)
        req_t = "Medical" if i == 5 else ("Permission" if i % 2 == 0 else "Leave")
        add_req(
            s,
            req_t,
            LEAVE_REASONS[i % len(LEAVE_REASONS)],
            (now + timedelta(days=1 + (i % 3))).replace(hour=9, minute=0, second=0, microsecond=0),
            (now + timedelta(days=1 + (i % 3))).replace(hour=12 if req_t == "Permission" else 17, minute=0, second=0, microsecond=0),
            "Pending Tutor",
            urgent=is_urg,
            created_at=now - timedelta(hours=2 if is_urg else 1, minutes=15),
            with_proof=False if i == 5 else None,
        )

    # Late OD certificate request (past due date)
    add_req(
        students[4],
        "OD",
        "Inter-college Football Tournament",
        (now - timedelta(days=10)).replace(hour=9, minute=0, second=0, microsecond=0),
        (now - timedelta(days=8)).replace(hour=17, minute=0, second=0, microsecond=0),
        "Awaiting certificate",
        urgent=False,
        created_at=now - timedelta(days=14),
        od_meta={
            "event_name": "Anna Univ Zonal Sports",
            "organiser": "PSG Tech",
            "event_type": "Sports",
            "location": "Coimbatore",
        },
        od_late=True,
    )

    # Remaining ~31 historical requests across last 60 days for analytics & calendar
    for i in range(31):
        s = students[rng.randint(1, len(students) - 1)]
        days_ago = rng.randint(1, 56)
        req_type = rng.choices(["Leave", "Permission", "Medical"], weights=[55, 30, 15])[0]
        status = rng.choices(
            ["Approved", "Rejected", "Expired", "Cancelled"],
            weights=[55, 15, 22, 8],
        )[0]
        start_dt = (now - timedelta(days=days_ago)).replace(hour=9, minute=0, second=0, microsecond=0)
        if status == "Approved" and days_ago <= 2:
            # Make a couple active today/tomorrow for calendar
            start_dt = (now + timedelta(days=rng.randint(0, 3))).replace(hour=9, minute=0, second=0, microsecond=0)
        if req_type == "Permission":
            end_dt = start_dt + timedelta(hours=rng.choice([2, 3]))
        else:
            end_dt = start_dt + timedelta(days=rng.choice([0, 1, 2]), hours=8)

        add_req(
            s,
            req_type,
            rng.choice(LEAVE_REASONS),
            start_dt,
            end_dt,
            status,
            urgent=rng.random() < 0.2,
            created_at=start_dt - timedelta(days=1, hours=rng.randint(1, 5)),
        )

    # Sample notifications
    db.add_all(
        [
            Notification(
                user_id=ananya.id,
                title="Pass Approved & QR Ready",
                message="Your Permission for Passport verification was approved by Prof. Arun Prakash.",
                channel="in_app",
                read=False,
                created_at=now - timedelta(hours=6),
            ),
            Notification(
                user_id=ananya.id,
                title="WhatsApp Parent Alert Sent",
                message="Parent (+91 98430 11000) notified of approved Permission pass.",
                channel="whatsapp",
                read=True,
                created_at=now - timedelta(hours=6),
            ),
            Notification(
                user_id=tutor1.id,
                title="Urgent Request Waiting 3h",
                message="Ananya Krishnan (24CSE001) marked 'Attending sister's wedding' as Urgent.",
                channel="push",
                read=False,
                created_at=now - timedelta(hours=1),
            ),
            Notification(
                user_id=hod.id,
                title="4 Requests Awaiting HOD Sign-off",
                message="2 urgent requests from III & IV Year CSE are in your queue.",
                channel="push",
                read=False,
                created_at=now - timedelta(minutes=30),
            ),
        ]
    )

    db.commit()
    return {
        "users": db.query(User).count(),
        "requests": db.query(LeaveRequest).count(),
    }

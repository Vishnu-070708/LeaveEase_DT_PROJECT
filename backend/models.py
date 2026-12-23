"""SQLAlchemy ORM models matching the LeaveEase data model and business rules."""

from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from database import Base


def utcnow() -> datetime:
    """Return timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


class User(Base):
    """College user: Student, Tutor, HOD, or Admin/Office."""

    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    email = Column(String(160), unique=True, index=True, nullable=False)
    roll_no = Column(String(40), nullable=True)
    role = Column(String(20), nullable=False, index=True)  # student, tutor, hod, admin
    department = Column(String(60), nullable=False, default="CSE")
    year = Column(Integer, nullable=True)  # 1..4 for students
    tutor_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    parent_phone = Column(String(30), nullable=True)
    phone = Column(String(30), nullable=True)
    office_room = Column(String(80), nullable=True)
    is_available = Column(Boolean, default=True, nullable=False)
    avatar_color = Column(String(20), default="#D97757", nullable=False)
    attendance_pct = Column(Float, default=85.0, nullable=False)
    password_hash = Column(String(128), nullable=True)
    profile_photo = Column(Text, nullable=True)

    tutor = relationship("User", remote_side=[id], uselist=False)


class LeaveRequest(Base):
    """A student's leave, permission, or medical request."""

    __tablename__ = "leave_requests"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    type = Column(String(30), nullable=False)  # Leave, Permission, Medical, OD
    reason = Column(Text, nullable=False)
    voice_note_url = Column(Text, nullable=True)
    from_datetime = Column(DateTime(timezone=True), nullable=False)
    to_datetime = Column(DateTime(timezone=True), nullable=False)
    urgent = Column(Boolean, default=False, nullable=False)
    attachment = Column(Text, nullable=True)
    attachment_name = Column(String(200), nullable=True)
    attachment_size = Column(Integer, nullable=True)
    attachment_mime = Column(String(100), nullable=True)
    attendance_at_submission = Column(Float, nullable=True)
    low_attendance_flag = Column(Boolean, default=False, nullable=False)
    balance_exceed_note = Column(Text, nullable=True)
    leave_days = Column(Float, default=1.0, nullable=False)
    proof_status = Column(String(20), default="Pending", nullable=False)  # Pending, Verified, Doubtful
    proof_verification_reason = Column(Text, nullable=True)
    proof_verified_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    proof_verified_at = Column(DateTime(timezone=True), nullable=True)
    proof_due = Column(Boolean, default=False, nullable=False)
    proof_due_at = Column(DateTime(timezone=True), nullable=True)
    od_event_name = Column(String(200), nullable=True)
    od_organiser = Column(String(200), nullable=True)
    od_event_type = Column(String(50), nullable=True)
    od_location = Column(String(200), nullable=True)
    od_certificate = Column(Text, nullable=True)
    od_certificate_name = Column(String(200), nullable=True)
    od_certificate_due_at = Column(DateTime(timezone=True), nullable=True)
    od_certificate_late = Column(Boolean, default=False, nullable=False)
    # Statuses: Draft, Pending Tutor, Pending HOD, Approved, Rejected, Cancelled, Expired, Awaiting certificate, Completed
    status = Column(String(30), nullable=False, default="Pending Tutor", index=True)
    current_stage = Column(String(30), nullable=False, default="tutor")
    requires_hod = Column(Boolean, default=True, nullable=False)
    qr_token = Column(String(80), unique=True, index=True, nullable=True)
    escalated_to_delegate = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    student = relationship("User", foreign_keys=[student_id])
    approvals = relationship(
        "Approval",
        back_populates="request",
        cascade="all, delete-orphan",
        order_by="Approval.decided_at",
    )
    notes = relationship(
        "RequestNote",
        back_populates="request",
        cascade="all, delete-orphan",
        order_by="RequestNote.created_at",
    )


class Approval(Base):
    """Decision record for Tutor or HOD approval stage."""

    __tablename__ = "approvals"

    id = Column(Integer, primary_key=True, index=True)
    request_id = Column(Integer, ForeignKey("leave_requests.id"), nullable=False, index=True)
    stage = Column(String(20), nullable=False)  # tutor, hod
    approver_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    decision = Column(String(20), nullable=False)  # Approved, Rejected
    comment = Column(Text, nullable=True)
    signature_image = Column(Text, nullable=True)
    voice_note_url = Column(Text, nullable=True)
    decided_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    request = relationship("LeaveRequest", back_populates="approvals")
    approver = relationship("User", foreign_keys=[approver_id])


class Notification(Base):
    """In-app and simulated mobile/WhatsApp/SMS notifications."""

    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    title = Column(String(140), nullable=False, default="LeaveEase Update")
    message = Column(Text, nullable=False)
    channel = Column(String(20), nullable=False, default="in_app")  # in_app, push, whatsapp, sms
    read = Column(Boolean, default=False, nullable=False)
    request_id = Column(Integer, ForeignKey("leave_requests.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class Delegate(Base):
    """HOD 'I am away' delegation record."""

    __tablename__ = "delegates"

    id = Column(Integer, primary_key=True, index=True)
    hod_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    delegate_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    from_date = Column(DateTime(timezone=True), nullable=False)
    to_date = Column(DateTime(timezone=True), nullable=False)
    active = Column(Boolean, default=True, nullable=False)

    hod = relationship("User", foreign_keys=[hod_id])
    delegate = relationship("User", foreign_keys=[delegate_id])


class AuditLog(Base):
    """Immutable audit trail for every significant action."""

    __tablename__ = "audit_log"

    id = Column(Integer, primary_key=True, index=True)
    actor_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    action = Column(String(80), nullable=False)
    request_id = Column(Integer, ForeignKey("leave_requests.id"), nullable=True)
    details = Column(Text, nullable=True)
    timestamp = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    actor = relationship("User", foreign_keys=[actor_id])


class RoutingRule(Base):
    """Admin-configurable approval routing rules."""

    __tablename__ = "routing_rules"

    id = Column(Integer, primary_key=True, index=True)
    request_type = Column(String(30), unique=True, nullable=False)  # Leave, Permission, Medical
    requires_hod = Column(Boolean, default=True, nullable=False)
    hod_threshold_hours = Column(Integer, default=4, nullable=False)
    auto_escalate_hours = Column(Integer, default=2, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class RequestNote(Base):
    """Internal tutor/HOD note on a request (never shown to students)."""

    __tablename__ = "request_notes"

    id = Column(Integer, primary_key=True, index=True)
    request_id = Column(Integer, ForeignKey("leave_requests.id"), nullable=False, index=True)
    author_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    content = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    request = relationship("LeaveRequest", back_populates="notes")
    author = relationship("User", foreign_keys=[author_id])


class AdminSetting(Base):
    """Key-value configurable college/department settings."""

    __tablename__ = "admin_settings"

    id = Column(Integer, primary_key=True, index=True)
    key = Column(String(80), unique=True, nullable=False, index=True)
    value = Column(String(200), nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class CalendarEvent(Base):
    """Admin-configured holidays and exam days."""

    __tablename__ = "calendar_events"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(160), nullable=False)
    event_date = Column(String(10), nullable=False, index=True)  # YYYY-MM-DD
    event_type = Column(String(20), nullable=False)  # holiday | exam
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

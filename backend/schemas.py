"""Pydantic schemas for LeaveEase API requests and responses."""

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    email: Optional[str] = None
    student_id: Optional[str] = None
    password: Optional[str] = None


class ProfilePhotoUpdate(BaseModel):
    profile_photo: str


class DemoSwitchRequest(BaseModel):
    role: Optional[str] = None
    user_id: Optional[int] = None


class UserOut(BaseModel):
    id: int
    name: str
    email: str
    roll_no: Optional[str] = None
    role: str
    department: str
    year: Optional[int] = None
    tutor_id: Optional[int] = None
    parent_phone: Optional[str] = None
    phone: Optional[str] = None
    office_room: Optional[str] = None
    is_available: bool
    avatar_color: str
    attendance_pct: float = 85.0
    profile_photo: Optional[str] = None

    class Config:
        from_attributes = True


class ApprovalOut(BaseModel):
    id: int
    request_id: int
    stage: str
    approver_id: int
    approver_name: Optional[str] = None
    approver_role: Optional[str] = None
    decision: str
    comment: Optional[str] = None
    signature_image: Optional[str] = None
    voice_note_url: Optional[str] = None
    decided_at: datetime

    class Config:
        from_attributes = True


class RequestNoteCreate(BaseModel):
    content: str = Field(..., min_length=1, max_length=1000)


class RequestNoteOut(BaseModel):
    id: int
    request_id: int
    author_id: int
    author_name: Optional[str] = None
    author_role: Optional[str] = None
    content: str
    created_at: datetime

    class Config:
        from_attributes = True


class LeaveRequestCreate(BaseModel):
    type: str = Field(..., pattern="^(Leave|Permission|Medical|OD|Emergency)$")
    reason: str = Field(..., min_length=3, max_length=1000)
    from_datetime: datetime
    to_datetime: datetime
    urgent: bool = False
    attachment: Optional[str] = None
    attachment_name: Optional[str] = None
    voice_note_url: Optional[str] = None
    low_attendance_acknowledged: bool = False
    od_event_name: Optional[str] = None
    od_organiser: Optional[str] = None
    od_event_type: Optional[str] = Field(None, pattern="^(Hackathon|Sports|Workshop|Competition|Other)$")
    od_location: Optional[str] = None
    balance_exceed_note: Optional[str] = None


class LeaveRequestOut(BaseModel):
    id: int
    student_id: int
    student_name: Optional[str] = None
    student_roll_no: Optional[str] = None
    student_year: Optional[int] = None
    student_department: Optional[str] = None
    student_attendance_pct: Optional[float] = None
    student_profile_photo: Optional[str] = None
    tutor_id: Optional[int] = None
    tutor_name: Optional[str] = None
    tutor_available: Optional[bool] = None
    tutor_phone: Optional[str] = None
    tutor_room: Optional[str] = None
    type: str
    reason: str
    voice_note_url: Optional[str] = None
    from_datetime: datetime
    to_datetime: datetime
    urgent: bool
    has_attachment: bool = False
    attachment_name: Optional[str] = None
    attachment_size: Optional[int] = None
    attachment_mime: Optional[str] = None
    attendance_at_submission: Optional[float] = None
    low_attendance_flag: bool = False
    balance_exceed_note: Optional[str] = None
    leave_days: float = 1.0
    proof_status: str = "Pending"
    proof_verification_reason: Optional[str] = None
    proof_verified_at: Optional[datetime] = None
    proof_due: bool = False
    proof_due_at: Optional[datetime] = None
    od_event_name: Optional[str] = None
    od_organiser: Optional[str] = None
    od_event_type: Optional[str] = None
    od_location: Optional[str] = None
    has_od_certificate: bool = False
    od_certificate_name: Optional[str] = None
    od_certificate_due_at: Optional[datetime] = None
    od_certificate_late: bool = False
    status: str
    current_stage: str
    requires_hod: bool
    qr_token: Optional[str] = None
    escalated_to_delegate: bool
    created_at: datetime
    updated_at: datetime
    approvals: list[ApprovalOut] = []
    notes: list[RequestNoteOut] = []
    notes_count: int = 0
    student_recent_count: int = 0

    class Config:
        from_attributes = True


class OdCertificateUpload(BaseModel):
    certificate: str
    certificate_name: str


class AdminSettingOut(BaseModel):
    key: str
    value: str

    class Config:
        from_attributes = True


class AdminSettingUpdate(BaseModel):
    value: str = Field(..., min_length=1, max_length=200)


class StudentHistoryItem(BaseModel):
    id: int
    type: str
    reason: str
    from_datetime: datetime
    to_datetime: datetime
    status: str
    decided_by: Optional[str] = None


class StudentSummaryOut(BaseModel):
    id: int
    name: str
    roll_no: Optional[str] = None
    year: Optional[int] = None
    department: str
    attendance_pct: float
    total_leaves_taken: int
    counts_by_type: dict[str, int]
    od_count: int
    history: list[StudentHistoryItem]


class ProofVerifyInput(BaseModel):
    status: str = Field(..., pattern="^(Verified|Doubtful)$")
    reason: Optional[str] = None


class CalendarEventCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=160)
    event_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    event_type: str = Field(..., pattern="^(holiday|exam)$")


class CalendarEventOut(BaseModel):
    id: int
    title: str
    event_date: str
    event_type: str
    created_at: datetime

    class Config:
        from_attributes = True


class LeaveBalanceOut(BaseModel):
    limit_days: float
    used_days: float
    remaining_days: float
    by_type: dict[str, float]
    od_days: float


class BulkApproveInput(BaseModel):
    request_ids: list[int]


class BulkApproveOut(BaseModel):
    approved_ids: list[int]
    skipped: list[dict]


class ProofUploadInput(BaseModel):
    attachment: str
    attachment_name: str


class DecisionInput(BaseModel):
    decision: str = Field(..., pattern="^(Approved|Rejected)$")
    comment: Optional[str] = None
    signature_image: Optional[str] = None
    voice_note_url: Optional[str] = None


class DelegateCreate(BaseModel):
    delegate_id: int
    from_date: datetime
    to_date: datetime
    active: bool = True


class DelegateOut(BaseModel):
    id: int
    hod_id: int
    delegate_id: int
    delegate_name: Optional[str] = None
    from_date: datetime
    to_date: datetime
    active: bool

    class Config:
        from_attributes = True


class RoutingRuleUpdate(BaseModel):
    requires_hod: bool
    hod_threshold_hours: int = Field(ge=0, le=72)
    auto_escalate_hours: int = Field(ge=1, le=48)


class RoutingRuleOut(BaseModel):
    id: int
    request_type: str
    requires_hod: bool
    hod_threshold_hours: int
    auto_escalate_hours: int
    updated_at: datetime

    class Config:
        from_attributes = True


class NotificationOut(BaseModel):
    id: int
    user_id: int
    title: str
    message: str
    channel: str
    read: bool
    request_id: Optional[int] = None
    created_at: datetime

    class Config:
        from_attributes = True


class AvailabilityToggle(BaseModel):
    is_available: bool

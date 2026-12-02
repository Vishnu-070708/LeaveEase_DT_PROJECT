"""Pydantic schemas for LeaveEase API requests and responses."""

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    email: str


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


class LeaveRequestCreate(BaseModel):
    type: str = Field(..., pattern="^(Leave|Permission|Medical)$")
    reason: str = Field(..., min_length=3, max_length=1000)
    from_datetime: datetime
    to_datetime: datetime
    urgent: bool = False
    attachment: Optional[str] = None
    attachment_name: Optional[str] = None
    voice_note_url: Optional[str] = None


class LeaveRequestOut(BaseModel):
    id: int
    student_id: int
    student_name: Optional[str] = None
    student_roll_no: Optional[str] = None
    student_year: Optional[int] = None
    student_department: Optional[str] = None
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
    attachment: Optional[str] = None
    attachment_name: Optional[str] = None
    status: str
    current_stage: str
    requires_hod: bool
    qr_token: Optional[str] = None
    escalated_to_delegate: bool
    created_at: datetime
    updated_at: datetime
    approvals: list[ApprovalOut] = []
    student_recent_count: int = 0

    class Config:
        from_attributes = True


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

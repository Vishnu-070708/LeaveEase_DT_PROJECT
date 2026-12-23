export type UserRole = "student" | "tutor" | "hod" | "admin";

export type RequestType = "Leave" | "Permission" | "Medical" | "OD" | "Emergency";

export type OdEventType = "Hackathon" | "Sports" | "Workshop" | "Competition" | "Other";

export type RequestStatus =
  | "Draft"
  | "Pending Tutor"
  | "Pending HOD"
  | "Approved"
  | "Rejected"
  | "Cancelled"
  | "Expired"
  | "Awaiting certificate"
  | "Completed";

export interface User {
  id: number;
  name: string;
  email: string;
  roll_no?: string | null;
  role: UserRole;
  department: string;
  year?: number | null;
  tutor_id?: number | null;
  parent_phone?: string | null;
  phone?: string | null;
  office_room?: string | null;
  is_available: boolean;
  avatar_color: string;
  attendance_pct: number;
  profile_photo?: string | null;
}

export interface RequestNote {
  id: number;
  request_id: number;
  author_id: number;
  author_name?: string | null;
  author_role?: string | null;
  content: string;
  created_at: string;
}

export interface Approval {
  id: number;
  request_id: number;
  stage: "tutor" | "hod";
  approver_id: number;
  approver_name?: string | null;
  approver_role?: string | null;
  decision: "Approved" | "Rejected";
  comment?: string | null;
  signature_image?: string | null;
  voice_note_url?: string | null;
  decided_at: string;
}

export interface LeaveRequest {
  id: number;
  student_id: number;
  student_name?: string | null;
  student_roll_no?: string | null;
  student_year?: number | null;
  student_department?: string | null;
  student_attendance_pct?: number | null;
  student_profile_photo?: string | null;
  tutor_id?: number | null;
  tutor_name?: string | null;
  tutor_available?: boolean | null;
  tutor_phone?: string | null;
  tutor_room?: string | null;
  type: RequestType;
  reason: string;
  voice_note_url?: string | null;
  from_datetime: string;
  to_datetime: string;
  urgent: boolean;
  has_attachment: boolean;
  attachment_name?: string | null;
  attachment_size?: number | null;
  attachment_mime?: string | null;
  attendance_at_submission?: number | null;
  low_attendance_flag: boolean;
  balance_exceed_note?: string | null;
  leave_days: number;
  proof_status: "Pending" | "Verified" | "Doubtful";
  proof_verification_reason?: string | null;
  proof_verified_at?: string | null;
  proof_due: boolean;
  proof_due_at?: string | null;
  od_event_name?: string | null;
  od_organiser?: string | null;
  od_event_type?: OdEventType | null;
  od_location?: string | null;
  has_od_certificate: boolean;
  od_certificate_name?: string | null;
  od_certificate_due_at?: string | null;
  od_certificate_late: boolean;
  status: RequestStatus;
  current_stage: string;
  requires_hod: boolean;
  qr_token?: string | null;
  escalated_to_delegate: boolean;
  created_at: string;
  updated_at: string;
  approvals: Approval[];
  notes: RequestNote[];
  notes_count: number;
  student_recent_count: number;
}

export interface StudentHistoryItem {
  id: number;
  type: RequestType;
  reason: string;
  from_datetime: string;
  to_datetime: string;
  status: RequestStatus;
  decided_by?: string | null;
}

export interface StudentSummary {
  id: number;
  name: string;
  roll_no?: string | null;
  year?: number | null;
  department: string;
  attendance_pct: number;
  total_leaves_taken: number;
  counts_by_type: Record<string, number>;
  od_count: number;
  history: StudentHistoryItem[];
}

export interface AdminSetting {
  key: string;
  value: string;
}

export interface AppNotification {
  id: number;
  user_id: number;
  title: string;
  message: string;
  channel: "in_app" | "push" | "whatsapp" | "sms";
  read: boolean;
  request_id?: number | null;
  created_at: string;
}

export interface DelegateRecord {
  id: number;
  hod_id: number;
  delegate_id: number;
  delegate_name?: string | null;
  from_date: string;
  to_date: string;
  active: boolean;
}

export interface RoutingRule {
  id: number;
  request_type: RequestType;
  requires_hod: boolean;
  hod_threshold_hours: number;
  auto_escalate_hours: number;
  updated_at: string;
}

export interface GateVerification {
  verdict: "Valid" | "Expired" | "Not approved";
  reason: string;
  qr_token: string;
  request_id?: number;
  type?: RequestType;
  student_name?: string;
  roll_no?: string;
  department?: string;
  student_profile_photo?: string | null;
  from_datetime?: string;
  to_datetime?: string;
  status?: string;
}

export interface CalendarEvent {
  id: number;
  title: string;
  event_date: string;
  event_type: "holiday" | "exam";
  created_at: string;
}

export interface LeaveBalance {
  limit_days: number;
  used_days: number;
  remaining_days: number;
  by_type: Record<string, number>;
  od_days: number;
}

export interface AuditLogEntry {
  id: number;
  actor_name: string;
  actor_role: string;
  action: string;
  request_id?: number | null;
  details?: string | null;
  timestamp: string;
}

export interface AnalyticsData {
  summary: {
    total: number;
    approved: number;
    rejected: number;
    pending: number;
    urgent: number;
    approval_rate: number;
    avg_approval_hours: number;
  };
  top_reasons: { name: string; count: number }[];
  busiest_days: { day: string; requests: number }[];
  by_type: { type: string; count: number }[];
}

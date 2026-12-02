export type UserRole = "student" | "tutor" | "hod" | "admin";

export type RequestType = "Leave" | "Permission" | "Medical";

export type RequestStatus =
  | "Draft"
  | "Pending Tutor"
  | "Pending HOD"
  | "Approved"
  | "Rejected"
  | "Cancelled"
  | "Expired";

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
  attachment?: string | null;
  attachment_name?: string | null;
  status: RequestStatus;
  current_stage: string;
  requires_hod: boolean;
  qr_token?: string | null;
  escalated_to_delegate: boolean;
  created_at: string;
  updated_at: string;
  approvals: Approval[];
  student_recent_count: number;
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
  from_datetime?: string;
  to_datetime?: string;
  status?: string;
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

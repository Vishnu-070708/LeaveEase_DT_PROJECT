import { useAppStore } from "../store/useAppStore";
import type {
  AdminSetting,
  AnalyticsData,
  AppNotification,
  AuditLogEntry,
  CalendarEvent,
  DelegateRecord,
  GateVerification,
  LeaveBalance,
  LeaveRequest,
  RequestNote,
  RoutingRule,
  StudentSummary,
  User,
  UserRole,
} from "../types";

export const API_BASE_URL = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = useAppStore.getState().token;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      detail = data.detail || detail;
    } catch {
      // ignore parse failure
    }
    throw new ApiError(detail, res.status);
  }
  return res.json() as Promise<T>;
}

export const api = {
  login: (payload: string | { email?: string; student_id?: string; password?: string }) =>
    apiFetch<{ access_token: string; user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(typeof payload === "string" ? { email: payload } : payload),
    }),

  updateProfilePhoto: (profile_photo: string) =>
    apiFetch<User>("/api/users/me/photo", {
      method: "POST",
      body: JSON.stringify({ profile_photo }),
    }),

  demoSwitch: (body: { role?: UserRole; user_id?: number }) =>
    apiFetch<{ access_token: string; user: User }>("/api/auth/demo-switch", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  getMe: () => apiFetch<User>("/api/auth/me"),

  listUsers: (role?: UserRole) =>
    apiFetch<User[]>(role ? `/api/users?role=${role}` : "/api/users"),

  toggleAvailability: (is_available: boolean) =>
    apiFetch<User>("/api/users/me/availability", {
      method: "POST",
      body: JSON.stringify({ is_available }),
    }),

  listRequests: (params: {
    scope?: "auto" | "mine" | "inbox" | "all";
    status?: string;
    type?: string;
    urgent_only?: boolean;
    low_attendance_only?: boolean;
    from_date?: string;
    to_date?: string;
    search?: string;
  } = {}) => {
    const qs = new URLSearchParams();
    if (params.scope) qs.set("scope", params.scope);
    if (params.status) qs.set("status", params.status);
    if (params.type) qs.set("type", params.type);
    if (params.urgent_only) qs.set("urgent_only", "true");
    if (params.low_attendance_only) qs.set("low_attendance_only", "true");
    if (params.from_date) qs.set("from_date", params.from_date);
    if (params.to_date) qs.set("to_date", params.to_date);
    if (params.search) qs.set("search", params.search);
    const query = qs.toString();
    return apiFetch<LeaveRequest[]>(`/api/requests${query ? `?${query}` : ""}`);
  },

  getRequest: (id: number) => apiFetch<LeaveRequest>(`/api/requests/${id}`),

  createRequest: (payload: {
    type: string;
    reason: string;
    from_datetime: string;
    to_datetime: string;
    urgent: boolean;
    attachment?: string | null;
    attachment_name?: string | null;
    voice_note_url?: string | null;
    low_attendance_acknowledged?: boolean;
    od_event_name?: string | null;
    od_organiser?: string | null;
    od_event_type?: string | null;
    od_location?: string | null;
    balance_exceed_note?: string | null;
  }) =>
    apiFetch<LeaveRequest>("/api/requests", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  fetchAttachmentBlob: async (
    requestId: number,
    kind: "proof" | "certificate" = "proof",
    download = false
  ): Promise<{ blob: Blob; url: string }> => {
    const token = useAppStore.getState().token;
    const res = await fetch(
      `${API_BASE_URL}/api/requests/${requestId}/attachment?kind=${kind}${download ? "&download=true" : ""}`,
      {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      }
    );
    if (!res.ok) {
      throw new ApiError("Could not load attachment", res.status);
    }
    const blob = await res.blob();
    return { blob, url: URL.createObjectURL(blob) };
  },

  uploadOdCertificate: (requestId: number, certificate: string, certificate_name: string) =>
    apiFetch<LeaveRequest>(`/api/requests/${requestId}/od-certificate`, {
      method: "POST",
      body: JSON.stringify({ certificate, certificate_name }),
    }),

  addNote: (requestId: number, content: string) =>
    apiFetch<RequestNote>(`/api/requests/${requestId}/notes`, {
      method: "POST",
      body: JSON.stringify({ content }),
    }),

  getStudentSummary: (studentId: number) =>
    apiFetch<StudentSummary>(`/api/students/${studentId}/summary`),

  getSettings: () => apiFetch<AdminSetting[]>("/api/settings"),

  updateSetting: (key: string, value: string) =>
    apiFetch<AdminSetting>(`/api/settings/${key}`, {
      method: "PUT",
      body: JSON.stringify({ value }),
    }),

  getStudentBalance: (studentId: number) =>
    apiFetch<LeaveBalance>(`/api/students/${studentId}/balance`),

  bulkApprove: (request_ids: number[]) =>
    apiFetch<{ approved_ids: number[]; skipped: { id: number; reason: string }[] }>(
      "/api/requests/bulk-approve",
      {
        method: "POST",
        body: JSON.stringify({ request_ids }),
      }
    ),

  uploadDelayedProof: (requestId: number, attachment: string, attachment_name: string) =>
    apiFetch<LeaveRequest>(`/api/requests/${requestId}/proof`, {
      method: "POST",
      body: JSON.stringify({ attachment, attachment_name }),
    }),

  verifyProof: (requestId: number, status: "Verified" | "Doubtful", reason?: string) =>
    apiFetch<LeaveRequest>(`/api/requests/${requestId}/verify-proof`, {
      method: "POST",
      body: JSON.stringify({ status, reason }),
    }),

  listCalendarEvents: () => apiFetch<CalendarEvent[]>("/api/calendar-events"),

  createCalendarEvent: (payload: { title: string; event_date: string; event_type: "holiday" | "exam" }) =>
    apiFetch<CalendarEvent>("/api/calendar-events", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  deleteCalendarEvent: (id: number) =>
    apiFetch<{ ok: boolean }>(`/api/calendar-events/${id}`, { method: "DELETE" }),

  getAuditLog: (params: { action?: string; role?: string; request_id?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.action) qs.set("action", params.action);
    if (params.role) qs.set("role", params.role);
    if (params.request_id) qs.set("request_id", String(params.request_id));
    const q = qs.toString();
    return apiFetch<AuditLogEntry[]>(`/api/audit-log${q ? `?${q}` : ""}`);
  },

  decideRequest: (
    id: number,
    payload: {
      decision: "Approved" | "Rejected";
      comment?: string;
      signature_image?: string | null;
      voice_note_url?: string | null;
    }
  ) =>
    apiFetch<LeaveRequest>(`/api/requests/${id}/decision`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  undoDecision: (id: number) =>
    apiFetch<LeaveRequest>(`/api/requests/${id}/undo`, { method: "POST" }),

  cancelRequest: (id: number) =>
    apiFetch<LeaveRequest>(`/api/requests/${id}/cancel`, { method: "POST" }),

  nudgeRequest: (id: number) =>
    apiFetch<LeaveRequest>(`/api/requests/${id}/nudge`, { method: "POST" }),

  verifyQr: (qrToken: string) =>
    apiFetch<GateVerification>(`/api/verify/${encodeURIComponent(qrToken)}`),

  listNotifications: () => apiFetch<AppNotification[]>("/api/notifications"),

  markRead: (id: number) =>
    apiFetch<{ ok: boolean }>(`/api/notifications/${id}/read`, { method: "POST" }),

  markAllRead: () =>
    apiFetch<{ ok: boolean }>("/api/notifications/read-all", { method: "POST" }),

  listDelegates: () => apiFetch<DelegateRecord[]>("/api/delegates"),

  setDelegate: (payload: {
    delegate_id: number;
    from_date: string;
    to_date: string;
    active: boolean;
  }) =>
    apiFetch<DelegateRecord>("/api/delegates", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  clearDelegate: (id: number) =>
    apiFetch<{ ok: boolean }>(`/api/delegates/${id}`, { method: "DELETE" }),

  getRoutingRules: () => apiFetch<RoutingRule[]>("/api/routing-rules"),

  updateRoutingRule: (
    requestType: string,
    payload: { requires_hod: boolean; hod_threshold_hours: number; auto_escalate_hours: number }
  ) =>
    apiFetch<RoutingRule>(`/api/routing-rules/${requestType}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  getAnalytics: () => apiFetch<AnalyticsData>("/api/analytics"),

  resetDemo: () =>
    apiFetch<{ ok: boolean; users: number; requests: number }>("/api/demo/reset", {
      method: "POST",
    }),
};

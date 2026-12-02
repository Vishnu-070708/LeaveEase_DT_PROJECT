import { useAppStore } from "../store/useAppStore";
import type {
  AnalyticsData,
  AppNotification,
  DelegateRecord,
  GateVerification,
  LeaveRequest,
  RoutingRule,
  User,
  UserRole,
} from "../types";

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

  const res = await fetch(path, { ...options, headers });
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
  login: (email: string) =>
    apiFetch<{ access_token: string; user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email }),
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
    search?: string;
  } = {}) => {
    const qs = new URLSearchParams();
    if (params.scope) qs.set("scope", params.scope);
    if (params.status) qs.set("status", params.status);
    if (params.type) qs.set("type", params.type);
    if (params.urgent_only) qs.set("urgent_only", "true");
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
  }) =>
    apiFetch<LeaveRequest>("/api/requests", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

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

import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { jsPDF } from "jspdf";
import { Calendar, Download, Eye, FileSpreadsheet, Plus, Search, Settings2, ShieldAlert, Trash2 } from "lucide-react";
import { api } from "../api/client";
import { useAppStore } from "../store/useAppStore";
import { AnimatedCounter } from "../components/AnimatedCounter";
import {
  AttendanceChip,
  StatusBadge,
  TypeBadge,
} from "../components/StatusBadge";
import { StudentSummaryModal } from "../components/StudentSummaryModal";
import { formatDateRange } from "../utils/format";

const CHART_COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)"];

export function AdminOfficePage() {
  const { addToast } = useAppStore();
  const qc = useQueryClient();
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get("tab") as "requests" | "analytics" | "rules" | "calendar" | "audit" | null;

  const [tab, setTab] = useState<"requests" | "analytics" | "rules" | "calendar" | "audit">(
    initialTab && ["requests", "analytics", "rules", "calendar", "audit"].includes(initialTab)
      ? initialTab
      : "requests"
  );
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [typeFilter, setTypeFilter] = useState("All");
  const [lowAttOnly, setLowAttOnly] = useState(false);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [viewStudentId, setViewStudentId] = useState<number | null>(null);
  const [odCertDays, setOdCertDays] = useState("5");
  const [leaveLimit, setLeaveLimit] = useState("12");
  const [escalationHours, setEscalationHours] = useState("24");
  const [parentNotifEnabled, setParentNotifEnabled] = useState(true);
  const [emergencyProofHours, setEmergencyProofHours] = useState("24");
  const [calTitle, setCalTitle] = useState("");
  const [calDate, setCalDate] = useState("");
  const [calType, setCalType] = useState<"holiday" | "exam">("holiday");
  const [auditActionFilter, setAuditActionFilter] = useState("All");
  const [auditRoleFilter, setAuditRoleFilter] = useState("All");

  const { data: requests = [] } = useQuery({
    queryKey: ["requests", "all", statusFilter, typeFilter, lowAttOnly, fromDate, toDate, search],
    queryFn: () =>
      api.listRequests({
        scope: "all",
        status: statusFilter,
        type: typeFilter,
        low_attendance_only: lowAttOnly,
        from_date: fromDate || undefined,
        to_date: toDate || undefined,
        search: search.trim() || undefined,
      }),
  });

  const { data: settings = [] } = useQuery({
    queryKey: ["admin-settings"],
    queryFn: async () => {
      const list = await api.getSettings();
      const f1 = list.find((s) => s.key === "od_certificate_days");
      if (f1) setOdCertDays(f1.value);
      const f2 = list.find((s) => s.key === "semester_leave_limit");
      if (f2) setLeaveLimit(f2.value);
      const f3 = list.find((s) => s.key === "escalation_hours");
      if (f3) setEscalationHours(f3.value);
      const f4 = list.find((s) => s.key === "parent_notifications_enabled");
      if (f4) setParentNotifEnabled(f4.value.toLowerCase() === "true");
      const f5 = list.find((s) => s.key === "emergency_proof_hours");
      if (f5) setEmergencyProofHours(f5.value);
      return list;
    },
  });

  const { data: calendarEvents = [] } = useQuery({
    queryKey: ["calendar-events"],
    queryFn: api.listCalendarEvents,
  });

  const { data: auditLogs = [] } = useQuery({
    queryKey: ["audit-log", auditActionFilter, auditRoleFilter],
    queryFn: () =>
      api.getAuditLog({
        action: auditActionFilter !== "All" ? auditActionFilter : undefined,
        role: auditRoleFilter !== "All" ? auditRoleFilter : undefined,
      }),
    enabled: tab === "audit",
  });

  const { data: analytics } = useQuery({
    queryKey: ["analytics"],
    queryFn: api.getAnalytics,
  });

  const { data: rules = [] } = useQuery({
    queryKey: ["routing-rules"],
    queryFn: api.getRoutingRules,
  });

  const exportCsv = () => {
    const odCount = requests.filter((r) => r.type === "OD").length;
    const nonOdCount = requests.length - odCount;
    const headers = [
      "ID",
      "Student",
      "Roll No",
      "Attendance %",
      "Type",
      "Counts As Present (OD)",
      "From",
      "To",
      "Status",
      "Urgent",
      "Reason",
    ];
    const lines = [
      headers.join(","),
      ...requests.map((r) =>
        [
          r.id,
          `"${(r.student_name || "").replace(/"/g, '""')}"`,
          r.student_roll_no || "",
          r.attendance_at_submission ?? "",
          r.type,
          r.type === "OD" ? "Yes" : "No",
          r.from_datetime,
          r.to_datetime,
          r.status,
          r.urgent ? "Yes" : "No",
          `"${r.reason.replace(/"/g, '""')}"`,
        ].join(",")
      ),
      "",
      `Summary,Non-OD Requests: ${nonOdCount},OD Requests (Separate): ${odCount}`,
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "LeaveEase-Requests-Export.csv";
    a.click();
    URL.revokeObjectURL(url);
    addToast({ title: "CSV exported", variant: "success" });
  };

  const exportPdfSummary = () => {
    const odCount = requests.filter((r) => r.type === "OD").length;
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    doc.setFont("times", "bold");
    doc.setFontSize(18);
    doc.text("PSG iTech · LeaveEase NAAC / NBA Audit Report", 40, 48);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(
      `Generated ${new Date().toLocaleString()} · ${requests.length} total (${requests.length - odCount} Leave/Perm/Med, ${odCount} OD)`,
      40,
      68
    );

    let y = 100;
    for (const r of requests.slice(0, 28)) {
      doc.setFont("helvetica", "bold");
      doc.text(`#${r.id} ${r.student_name} (${r.student_roll_no})`, 40, y);
      doc.setFont("helvetica", "normal");
      doc.text(`${r.type} · ${r.status} · ${r.reason.slice(0, 52)}`, 230, y);
      y += 22;
      if (y > 780) break;
    }
    doc.save("LeaveEase-Department-Report.pdf");
    addToast({ title: "PDF report downloaded", variant: "success" });
  };

  const tooltipStyle = {
    backgroundColor: "var(--bg-card)",
    border: "1px solid var(--border-subtle)",
    borderRadius: "12px",
    color: "var(--text-charcoal)",
    fontSize: "12px",
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Admin / Office Portal
          </p>
          <h1 className="heading-1 mt-0.5">Department Operations</h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={exportCsv}
            className="touch-target inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-oat)] px-3.5 py-2 text-xs font-semibold ring-1 ring-[var(--border-subtle)]"
          >
            <FileSpreadsheet className="h-4 w-4 text-[var(--accent-olive)]" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={exportPdfSummary}
            className="touch-target inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-terracotta)] px-3.5 py-2 text-xs font-bold text-[var(--text-on-accent)]"
          >
            <Download className="h-4 w-4" />
            Export PDF
          </button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "requests", label: "All Requests" },
            { id: "analytics", label: "Analytics" },
            { id: "rules", label: "Rules & Settings" },
            { id: "calendar", label: "Holidays & Exams" },
            { id: "audit", label: "Audit Trail" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`touch-target rounded-full px-4 py-2 text-xs font-semibold transition ${
              tab === t.id
                ? "bg-[var(--text-charcoal)] text-[var(--bg-ivory)]"
                : "bg-[var(--bg-oat)] text-[var(--text-charcoal)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "requests" && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="absolute left-3 top-3 h-4 w-4 text-[var(--text-muted)]" />
              <input
                type="text"
                aria-label="Search requests"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student, roll no, or reason..."
                className="touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] py-2 pl-9 pr-3 text-sm"
              />
            </div>
            <select
              aria-label="Filter by type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="touch-target rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs font-semibold"
            >
              {["All", "Leave", "Permission", "Medical", "OD", "Emergency"].map((t) => (
                <option key={t} value={t}>
                  Type: {t}
                </option>
              ))}
            </select>
            <input
              type="date"
              aria-label="From date filter"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="touch-target rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-2 text-xs"
            />
            <input
              type="date"
              aria-label="To date filter"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="touch-target rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-2 text-xs"
            />
            <button
              type="button"
              onClick={() => setLowAttOnly((v) => !v)}
              className={`touch-target rounded-xl px-3 py-2 text-xs font-semibold ${
                lowAttOnly
                  ? "bg-[var(--accent-clay)] text-white"
                  : "border border-[var(--border-subtle)] bg-[var(--bg-card)]"
              }`}
            >
              Low Att. (&lt;75%)
            </button>
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="touch-target rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs font-semibold"
            >
              {[
                "All",
                "Pending Tutor",
                "Pending HOD",
                "Approved",
                "Awaiting certificate",
                "Completed",
                "Rejected",
                "Expired",
                "Cancelled",
              ].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {/* Mobile Stacked Cards */}
          <div className="space-y-2.5 md:hidden">
            {requests.map((r) => (
              <div key={r.id} className="surface-card space-y-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold">{r.student_name}</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {r.student_roll_no} · {r.type}
                    </p>
                  </div>
                  <StatusBadge status={r.status} />
                </div>
                <p className="text-xs">{r.reason}</p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {formatDateRange(r.from_datetime, r.to_datetime, r.type)}
                </p>
              </div>
            ))}
          </div>

          {/* Tablet / Desktop Table */}
          <div className="surface-card hidden overflow-x-auto p-2 md:block">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                  <th className="px-3 py-2.5 font-semibold">Student</th>
                  <th className="px-3 py-2.5 font-semibold">Type</th>
                  <th className="px-3 py-2.5 font-semibold">Dates</th>
                  <th className="px-3 py-2.5 font-semibold">Reason</th>
                  <th className="px-3 py-2.5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => (
                  <tr
                    key={r.id}
                    className="border-b border-[var(--border-subtle)] last:border-0"
                  >
                    <td className="px-3 py-2.5">
                      <p className="font-semibold">{r.student_name}</p>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <span className="text-[11px] text-[var(--text-muted)]">{r.student_roll_no}</span>
                        <AttendanceChip pct={r.attendance_at_submission} />
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-medium">
                      <TypeBadge type={r.type} />
                    </td>
                    <td className="px-3 py-2.5 text-[var(--text-muted)]">
                      {formatDateRange(r.from_datetime, r.to_datetime, r.type)}
                    </td>
                    <td className="max-w-xs truncate px-3 py-2.5">{r.reason}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <StatusBadge status={r.status} />
                        <button
                          type="button"
                          onClick={() => setViewStudentId(r.student_id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-oat)] px-2 py-1 text-[11px] font-semibold"
                        >
                          <Eye className="h-3 w-3" />
                          View
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "analytics" && analytics && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: "Total Requests", val: analytics.summary.total, suffix: "" },
              { label: "Approval Rate", val: analytics.summary.approval_rate, suffix: "%" },
              { label: "Avg Approval Time", val: analytics.summary.avg_approval_hours, suffix: "h" },
              { label: "Pending Now", val: analytics.summary.pending, suffix: "" },
            ].map((k) => (
              <div
                key={k.label}
                className="surface-card bg-gradient-to-br from-[var(--bg-elevated)]/60 to-[var(--bg-card)] p-4"
              >
                <p className="text-xs font-medium text-[var(--text-muted)]">{k.label}</p>
                <p className="mt-1 font-serif-heading text-2xl font-bold sm:text-3xl">
                  <AnimatedCounter value={k.val} suffix={k.suffix} />
                </p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="surface-card p-5" role="region" aria-label="Busiest Days Chart">
              <h2 className="heading-2 mb-3">Busiest Days</h2>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.busiest_days} accessibilityLayer={false}>
                    <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="day" stroke="var(--chart-axis)" fontSize={12} />
                    <YAxis stroke="var(--chart-axis)" fontSize={12} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="requests" fill="var(--chart-1)" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="surface-card p-5" role="region" aria-label="Top Leave Reasons Chart">
              <h2 className="heading-2 mb-3">Top Leave Reasons</h2>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart accessibilityLayer={false}>
                    <Pie
                      data={analytics.top_reasons}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={78}
                      paddingAngle={3}
                    >
                      {analytics.top_reasons.map((_, i) => (
                        <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 flex flex-wrap justify-center gap-3 text-[11px]">
                {analytics.top_reasons.map((item, i) => (
                  <span key={item.name} className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }}
                    />
                    {item.name} ({item.count})
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === "rules" && (
        <div className="space-y-3">
          <div className="surface-card flex flex-wrap items-center justify-between gap-4 p-4">
            <div>
              <p className="font-serif-heading text-base font-bold">OD Participation Certificate Window</p>
              <p className="text-xs text-[var(--text-muted)]">
                Days after OD event ends before flagging &ldquo;Certificate pending&rdquo; (current:{" "}
                {settings.find((s) => s.key === "od_certificate_days")?.value || odCertDays} days)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={30}
                value={odCertDays}
                onChange={(e) => setOdCertDays(e.target.value)}
                className="w-20 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold"
              />
              <button
                type="button"
                onClick={async () => {
                  await api.updateSetting("od_certificate_days", odCertDays);
                  await qc.invalidateQueries({ queryKey: ["admin-settings"] });
                  addToast({ title: "OD certificate window updated", variant: "success" });
                }}
                className="touch-target rounded-xl bg-[var(--accent-terracotta)] px-3.5 py-2 text-xs font-bold text-white"
              >
                Save
              </button>
            </div>
          </div>

          <div className="surface-card flex flex-wrap items-center justify-between gap-4 p-4">
            <div>
              <p className="font-serif-heading text-base font-bold">Semester Leave Limit (Days)</p>
              <p className="text-xs text-[var(--text-muted)]">
                Default semester limit before balance warning (OD not counted)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={60}
                value={leaveLimit}
                onChange={(e) => setLeaveLimit(e.target.value)}
                className="w-20 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold"
              />
              <button
                type="button"
                onClick={async () => {
                  await api.updateSetting("semester_leave_limit", leaveLimit);
                  await qc.invalidateQueries({ queryKey: ["admin-settings"] });
                  addToast({ title: "Semester leave limit updated", variant: "success" });
                }}
                className="touch-target rounded-xl bg-[var(--accent-terracotta)] px-3.5 py-2 text-xs font-bold text-white"
              >
                Save
              </button>
            </div>
          </div>

          <div className="surface-card flex flex-wrap items-center justify-between gap-4 p-4">
            <div>
              <p className="font-serif-heading text-base font-bold">Auto-Escalation Threshold (Hours)</p>
              <p className="text-xs text-[var(--text-muted)]">
                Pending requests older than this auto-escalate to delegate
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={168}
                value={escalationHours}
                onChange={(e) => setEscalationHours(e.target.value)}
                className="w-20 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold"
              />
              <button
                type="button"
                onClick={async () => {
                  await api.updateSetting("escalation_hours", escalationHours);
                  await qc.invalidateQueries({ queryKey: ["admin-settings"] });
                  addToast({ title: "Escalation threshold updated", variant: "success" });
                }}
                className="touch-target rounded-xl bg-[var(--accent-terracotta)] px-3.5 py-2 text-xs font-bold text-white"
              >
                Save
              </button>
            </div>
          </div>

          <div className="surface-card flex flex-wrap items-center justify-between gap-4 p-4">
            <div>
              <p className="font-serif-heading text-base font-bold">Parent Notification Simulation</p>
              <p className="text-xs text-[var(--text-muted)]">
                Show simulated WhatsApp/SMS parent message preview when leave is approved
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                const next = !parentNotifEnabled;
                setParentNotifEnabled(next);
                await api.updateSetting("parent_notifications_enabled", next ? "true" : "false");
                await qc.invalidateQueries({ queryKey: ["admin-settings"] });
                addToast({
                  title: next ? "Parent notifications enabled" : "Parent notifications disabled",
                  variant: "success",
                });
              }}
              className={`touch-target rounded-xl px-4 py-2 text-xs font-bold ${
                parentNotifEnabled
                  ? "bg-[var(--accent-olive)] text-white"
                  : "bg-[var(--bg-oat)]"
              }`}
            >
              {parentNotifEnabled ? "ON" : "OFF"}
            </button>
          </div>

          <div className="surface-card flex flex-wrap items-center justify-between gap-4 p-4">
            <div>
              <p className="font-serif-heading text-base font-bold">Emergency Proof Window (Hours)</p>
              <p className="text-xs text-[var(--text-muted)]">
                Hours allowed to upload proof after an Emergency fast-lane request
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={72}
                value={emergencyProofHours}
                onChange={(e) => setEmergencyProofHours(e.target.value)}
                className="w-20 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold"
              />
              <button
                type="button"
                onClick={async () => {
                  await api.updateSetting("emergency_proof_hours", emergencyProofHours);
                  await qc.invalidateQueries({ queryKey: ["admin-settings"] });
                  addToast({ title: "Emergency proof window updated", variant: "success" });
                }}
                className="touch-target rounded-xl bg-[var(--accent-terracotta)] px-3.5 py-2 text-xs font-bold text-white"
              >
                Save
              </button>
            </div>
          </div>

          {rules.map((rule) => (
            <div
              key={rule.id}
              className="surface-card flex flex-wrap items-center justify-between gap-4 p-4"
            >
              <div className="flex items-center gap-3">
                <Settings2 className="h-5 w-5 text-[var(--accent-terracotta)]" />
                <div>
                  <p className="font-serif-heading text-base font-bold">{rule.request_type}</p>
                  <p className="text-xs text-[var(--text-muted)]">
                    Auto-escalate after {rule.auto_escalate_hours}h · HOD threshold{" "}
                    {rule.hod_threshold_hours}h
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={async () => {
                  await api.updateRoutingRule(rule.request_type, {
                    requires_hod: !rule.requires_hod,
                    hod_threshold_hours: rule.hod_threshold_hours,
                    auto_escalate_hours: rule.auto_escalate_hours,
                  });
                  await qc.invalidateQueries({ queryKey: ["routing-rules"] });
                  addToast({
                    title: `${rule.request_type} routing updated`,
                    description: !rule.requires_hod
                      ? "Now requires HOD sign-off"
                      : "Tutor-only for short passes",
                    variant: "success",
                  });
                }}
                className={`touch-target rounded-xl px-3.5 py-2 text-xs font-semibold ${
                  rule.requires_hod
                    ? "bg-[var(--accent-terracotta)] text-white"
                    : "bg-[var(--bg-oat)]"
                }`}
              >
                {rule.requires_hod ? "Tutor + HOD" : "Tutor Only (≤4h)"}
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === "calendar" && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!calTitle.trim() || !calDate) return;
              await api.createCalendarEvent({ title: calTitle.trim(), event_date: calDate, event_type: calType });
              setCalTitle("");
              setCalDate("");
              await qc.invalidateQueries({ queryKey: ["calendar-events"] });
              addToast({ title: "Calendar event added", variant: "success" });
            }}
            className="surface-card flex flex-wrap items-end gap-3 p-4"
          >
            <div className="min-w-[180px] flex-1">
              <label className="mb-1 block text-xs font-semibold">Event Title</label>
              <input
                type="text"
                required
                value={calTitle}
                onChange={(e) => setCalTitle(e.target.value)}
                placeholder="e.g. Semester Exam / Pongal"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Date</label>
              <input
                type="date"
                required
                value={calDate}
                onChange={(e) => setCalDate(e.target.value)}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Type</label>
              <select
                value={calType}
                onChange={(e) => setCalType(e.target.value as "holiday" | "exam")}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold"
              >
                <option value="holiday">Holiday</option>
                <option value="exam">Exam Day</option>
              </select>
            </div>
            <button
              type="submit"
              className="touch-target inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-terracotta)] px-4 py-2 text-xs font-bold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Event
            </button>
          </form>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {calendarEvents.map((ev) => (
              <div key={ev.id} className="surface-card flex items-center justify-between p-3.5">
                <div className="flex items-center gap-2.5">
                  <Calendar className="h-4 w-4 text-[var(--accent-terracotta)]" />
                  <div>
                    <p className="text-sm font-semibold">{ev.title}</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {ev.event_date} · <span className="uppercase font-bold">{ev.event_type}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await api.deleteCalendarEvent(ev.id);
                    await qc.invalidateQueries({ queryKey: ["calendar-events"] });
                  }}
                  className="rounded-lg p-2 text-[var(--text-muted)] hover:bg-[var(--bg-oat)]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "audit" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter audit action"
              value={auditActionFilter}
              onChange={(e) => setAuditActionFilter(e.target.value)}
              className="touch-target rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs font-semibold"
            >
              {[
                "All",
                "REQUEST_CREATED",
                "TUTOR_APPROVED",
                "TUTOR_REJECTED",
                "HOD_APPROVED",
                "HOD_REJECTED",
                "NOTE_ADDED",
                "PROOF_VIEWED",
                "PROOF_VERIFIED",
                "PROOF_DOUBTFUL",
                "REQUEST_CANCELLED",
                "AUTO_ESCALATED",
              ].map((a) => (
                <option key={a} value={a}>
                  Action: {a}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter audit role"
              value={auditRoleFilter}
              onChange={(e) => setAuditRoleFilter(e.target.value)}
              className="touch-target rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs font-semibold"
            >
              {["All", "student", "tutor", "hod", "admin"].map((r) => (
                <option key={r} value={r}>
                  Role: {r}
                </option>
              ))}
            </select>
            <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
              <ShieldAlert className="h-3.5 w-3.5" />
              Immutable log (nothing deletable)
            </span>
          </div>

          <div className="surface-card overflow-x-auto p-2">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                  <th className="px-3 py-2 font-semibold">Time</th>
                  <th className="px-3 py-2 font-semibold">Actor</th>
                  <th className="px-3 py-2 font-semibold">Action</th>
                  <th className="px-3 py-2 font-semibold">Req #</th>
                  <th className="px-3 py-2 font-semibold">Details</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((l) => (
                  <tr key={l.id} className="border-b border-[var(--border-subtle)] last:border-0">
                    <td className="px-3 py-2 text-[var(--text-muted)]">
                      {new Date(l.timestamp).toLocaleString("en-IN", {
                        day: "numeric",
                        month: "short",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="px-3 py-2 font-semibold">
                      {l.actor_name}{" "}
                      <span className="text-[10px] uppercase text-[var(--text-muted)]">
                        ({l.actor_role})
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] font-bold">{l.action}</td>
                    <td className="px-3 py-2">{l.request_id ? `#${l.request_id}` : "-"}</td>
                    <td className="px-3 py-2 text-[var(--text-muted)]">{l.details || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <StudentSummaryModal
        studentId={viewStudentId}
        onClose={() => setViewStudentId(null)}
      />
    </div>
  );
}

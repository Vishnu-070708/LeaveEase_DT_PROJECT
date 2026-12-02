import { useState } from "react";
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
import { Download, FileSpreadsheet, Search, Settings2 } from "lucide-react";
import { api } from "../api/client";
import { useAppStore } from "../store/useAppStore";
import { AnimatedCounter } from "../components/AnimatedCounter";
import { StatusBadge } from "../components/StatusBadge";
import { formatDateRange } from "../utils/format";

const CHART_COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)"];

export function AdminOfficePage() {
  const { addToast } = useAppStore();
  const qc = useQueryClient();

  const [tab, setTab] = useState<"requests" | "analytics" | "rules">("requests");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  const { data: requests = [] } = useQuery({
    queryKey: ["requests", "all", statusFilter, search],
    queryFn: () =>
      api.listRequests({
        scope: "all",
        status: statusFilter,
        search: search.trim() || undefined,
      }),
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
    const headers = ["ID", "Student", "Roll No", "Type", "From", "To", "Status", "Urgent", "Reason"];
    const lines = [
      headers.join(","),
      ...requests.map((r) =>
        [
          r.id,
          `"${(r.student_name || "").replace(/"/g, '""')}"`,
          r.student_roll_no || "",
          r.type,
          r.from_datetime,
          r.to_datetime,
          r.status,
          r.urgent ? "Yes" : "No",
          `"${r.reason.replace(/"/g, '""')}"`,
        ].join(",")
      ),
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
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    doc.setFont("times", "bold");
    doc.setFontSize(18);
    doc.text("PSG iTech · LeaveEase Department Report", 40, 48);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(`Generated ${new Date().toLocaleString()} · ${requests.length} requests`, 40, 68);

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
            { id: "rules", label: "Routing Rules" },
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
                      <p className="text-[11px] text-[var(--text-muted)]">{r.student_roll_no}</p>
                    </td>
                    <td className="px-3 py-2.5 font-medium">{r.type}</td>
                    <td className="px-3 py-2.5 text-[var(--text-muted)]">
                      {formatDateRange(r.from_datetime, r.to_datetime, r.type)}
                    </td>
                    <td className="max-w-xs truncate px-3 py-2.5">{r.reason}</td>
                    <td className="px-3 py-2.5">
                      <StatusBadge status={r.status} />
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
    </div>
  );
}

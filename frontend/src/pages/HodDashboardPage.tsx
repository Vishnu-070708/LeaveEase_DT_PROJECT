import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { CalendarDays, CheckCircle2, Clock, PlaneTakeoff, Sparkles, Zap } from "lucide-react";
import { api } from "../api/client";
import { useAppStore } from "../store/useAppStore";
import { AnimatedCounter } from "../components/AnimatedCounter";
import {
  AttachmentChip,
  AttendanceChip,
  LowAttendanceBadge,
  NoteIndicatorChip,
  StatusBadge,
  TypeBadge,
  UrgentBadge,
} from "../components/StatusBadge";
import { formatDateRange } from "../utils/format";

export function HodDashboardPage() {
  const { user, addToast } = useAppStore();
  const qc = useQueryClient();
  const navigate = useNavigate();

  const [typeFilter, setTypeFilter] = useState<string>("All");
  const [selectedDelegateId, setSelectedDelegateId] = useState<number>(0);

  const { data: allRequests = [] } = useQuery({
    queryKey: ["requests", "all"],
    queryFn: () => api.listRequests({ scope: "all" }),
  });

  const { data: tutors = [] } = useQuery({
    queryKey: ["users", "tutor"],
    queryFn: () => api.listUsers("tutor"),
  });

  const { data: delegates = [] } = useQuery({
    queryKey: ["delegates"],
    queryFn: api.listDelegates,
  });

  const activeDelegate = delegates.find((d) => d.active);

  const pendingHod = allRequests.filter((r) => r.status === "Pending HOD");
  const urgentPending = pendingHod.filter((r) => r.urgent);
  const todayStr = new Date().toDateString();
  const approvedToday = allRequests.filter(
    (r) =>
      r.status === "Approved" &&
      r.approvals.some(
        (a) => a.decision === "Approved" && new Date(a.decided_at).toDateString() === todayStr
      )
  );

  const filteredPending =
    typeFilter === "All"
      ? pendingHod
      : pendingHod.filter((r) => r.type === typeFilter);

  const upcomingDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const dayName = d.toLocaleDateString("en-IN", { weekday: "short" });
    const isLongWeekend = dayName === "Fri" || dayName === "Mon";
    const onLeave = allRequests.filter((r) => {
      if (r.status !== "Approved" && r.status !== "Pending HOD") return false;
      const start = new Date(r.from_datetime);
      const end = new Date(r.to_datetime);
      const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      const dayEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59);
      return start <= dayEnd && end >= dayStart;
    });
    return { date: d, dayName, isLongWeekend, onLeave };
  });

  const handleToggleAway = async () => {
    try {
      if (activeDelegate) {
        await api.clearDelegate(activeDelegate.id);
        addToast({ title: "Welcome back! Delegate cleared.", variant: "success" });
      } else {
        const targetId = selectedDelegateId || tutors[0]?.id;
        if (!targetId) return;
        const from = new Date().toISOString();
        const to = new Date(Date.now() + 3 * 86400000).toISOString();
        await api.setDelegate({ delegate_id: targetId, from_date: from, to_date: to, active: true });
        addToast({
          title: "Delegate activated",
          description: "Pending HOD requests routed to selected tutor.",
          variant: "success",
        });
      }
      await qc.invalidateQueries({ queryKey: ["delegates"] });
    } catch (e) {
      addToast({ title: "Could not update delegate", description: String(e), variant: "error" });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            CSE Department · {user?.name}
          </p>
          <h1 className="heading-1 mt-0.5">HOD Overview</h1>
        </div>

        {/* "I am away" delegate switch */}
        <div className="surface-oat flex flex-wrap items-center gap-2 px-3.5 py-2">
          <PlaneTakeoff className="h-4 w-4 text-[var(--accent-terracotta)]" />
          {!activeDelegate && tutors.length > 0 && (
            <select
              aria-label="Choose delegate tutor"
              value={selectedDelegateId || tutors[0]?.id}
              onChange={(e) => setSelectedDelegateId(Number(e.target.value))}
              className="rounded-lg bg-[var(--bg-card)] px-2.5 py-1.5 text-xs font-medium ring-1 ring-[var(--border-subtle)]"
            >
              {tutors.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => navigate("/admin?tab=audit")}
            className="touch-target rounded-xl bg-[var(--bg-card)] px-3 py-1.5 text-xs font-semibold ring-1 ring-[var(--border-subtle)]"
          >
            Audit Trail
          </button>
          <button
            type="button"
            onClick={handleToggleAway}
            className={`touch-target rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
              activeDelegate
                ? "bg-[var(--accent-clay)] text-white"
                : "bg-[var(--bg-card)] text-[var(--text-charcoal)] shadow-xs ring-1 ring-[var(--border-subtle)]"
            }`}
          >
            {activeDelegate ? `Away → ${activeDelegate.delegate_name} (Clear)` : "I am away"}
          </button>
        </div>
      </div>

      {/* Gradient Stat Cards with Animated Counters */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          {
            label: "Pending HOD",
            value: pendingHod.length,
            Icon: Clock,
            color: "text-[var(--accent-terracotta)]",
            tint: "from-[var(--accent-terracotta-soft)]/50",
          },
          {
            label: "Urgent",
            value: urgentPending.length,
            Icon: Zap,
            color: "text-[var(--accent-clay)]",
            tint: "from-[var(--accent-clay-soft)]/50",
          },
          {
            label: "Approved Today",
            value: approvedToday.length,
            Icon: CheckCircle2,
            color: "text-[var(--accent-olive)]",
            tint: "from-[var(--accent-olive-soft)]/50",
          },
        ].map(({ label, value, Icon, color, tint }) => (
          <motion.div
            key={label}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className={`surface-card bg-gradient-to-br ${tint} to-[var(--bg-card)] p-4 sm:p-5`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-muted)]">{label}</span>
              <Icon className={`h-4 w-4 ${color}`} />
            </div>
            <p className="mt-2 font-serif-heading text-3xl font-bold">
              <AnimatedCounter value={value} />
            </p>
          </motion.div>
        ))}
      </div>

      {/* Leave Calendar with Long Weekend Flags */}
      <section className="surface-card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-[var(--accent-terracotta)]" />
            <h2 className="heading-2">7-Day Leave Calendar</h2>
          </div>
          <span className="text-[11px] font-medium text-[var(--text-muted)]">
            Long-weekend adjacent days flagged
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
          {upcomingDays.map((d) => (
            <div
              key={d.date.toISOString()}
              className={`rounded-2xl border border-[var(--border-subtle)] p-3 ${
                d.isLongWeekend ? "bg-[var(--accent-amber-soft)]" : "bg-[var(--bg-oat)]/60"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">{d.dayName}</span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  {d.date.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                </span>
              </div>
              {d.isLongWeekend && (
                <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--accent-amber-ink)]">
                  <Sparkles className="h-2.5 w-2.5" />
                  Long wknd
                </span>
              )}
              <p className="mt-2 text-lg font-bold">{d.onLeave.length}</p>
              <p className="text-[10px] text-[var(--text-muted)]">
                {d.onLeave.length === 1 ? "student away" : "students away"}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Filtered Queue */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="heading-2">HOD Queue Preview</h2>
          <div className="flex flex-wrap gap-1.5">
            {["All", "Leave", "Medical", "Permission", "OD"].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  typeFilter === t
                    ? "bg-[var(--accent-terracotta)] text-white"
                    : "bg-[var(--bg-oat)] text-[var(--text-charcoal)]"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredPending.map((req) => (
            <div
              key={req.id}
              onClick={() => navigate("/approver")}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter") navigate("/approver");
              }}
              className="surface-card cursor-pointer p-4 transition hover:-translate-y-0.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold">{req.student_name}</span>
                    <AttendanceChip pct={req.attendance_at_submission} />
                    {req.low_attendance_flag && <LowAttendanceBadge />}
                    {req.has_attachment && <AttachmentChip name={req.attachment_name} />}
                    <NoteIndicatorChip count={req.notes_count} />
                    {req.urgent && <UrgentBadge />}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
                    <TypeBadge type={req.type} />
                    <span>{formatDateRange(req.from_datetime, req.to_datetime, req.type)}</span>
                  </div>
                </div>
                <StatusBadge status={req.status} />
              </div>
              <p className="mt-2 line-clamp-2 text-xs text-[var(--text-charcoal)]">{req.reason}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

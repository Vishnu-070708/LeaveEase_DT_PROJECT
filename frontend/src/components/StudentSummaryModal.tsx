import { useQuery } from "@tanstack/react-query";
import { Award, Calendar, UserCheck, X } from "lucide-react";
import { api } from "../api/client";
import { AttendanceChip, StatusBadge, TypeBadge } from "./StatusBadge";
import { formatDateRange } from "../utils/format";

export function StudentSummaryModal({
  studentId,
  onClose,
}: {
  studentId: number | null;
  onClose: () => void;
}) {
  const { data, isLoading } = useQuery({
    queryKey: ["student-summary", studentId],
    queryFn: () => api.getStudentSummary(studentId!),
    enabled: !!studentId,
  });

  if (!studentId) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
      <div className="max-h-[88dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-[var(--bg-card)] p-5 shadow-2xl sm:rounded-3xl sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-terracotta-soft)] text-[var(--accent-terracotta)]">
              <UserCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-serif-heading text-xl font-bold">
                {data ? data.name : "Loading student..."}
              </h2>
              {data && (
                <p className="text-xs text-[var(--text-muted)]">
                  ID: {data.roll_no || "-"} · {data.department} · Year {data.year || "-"}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            aria-label="Close student summary"
            onClick={onClose}
            className="touch-target inline-flex items-center justify-center rounded-xl bg-[var(--bg-oat)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isLoading || !data ? (
          <div className="mt-4 h-48 animate-pulse rounded-2xl bg-[var(--bg-oat)]" />
        ) : (
          <div className="mt-4 space-y-4">
            {/* Key Metrics */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <div className="surface-oat p-3">
                <p className="text-[11px] font-semibold text-[var(--text-muted)]">Attendance</p>
                <div className="mt-1">
                  <AttendanceChip pct={data.attendance_pct} />
                </div>
              </div>
              <div className="surface-oat p-3">
                <p className="text-[11px] font-semibold text-[var(--text-muted)]">Total Leaves Taken</p>
                <p className="mt-0.5 font-serif-heading text-xl font-bold">
                  {data.total_leaves_taken}
                </p>
              </div>
              <div className="surface-oat col-span-2 p-3 sm:col-span-1">
                <p className="text-[11px] font-semibold text-[var(--text-muted)]">ODs (Separate)</p>
                <p className="mt-0.5 inline-flex items-center gap-1 font-serif-heading text-xl font-bold text-indigo-600 dark:text-indigo-300">
                  <Award className="h-4 w-4" />
                  {data.od_count}
                </p>
              </div>
            </div>

            {/* Count by type */}
            <div className="flex flex-wrap gap-2">
              {Object.entries(data.counts_by_type).map(([t, count]) => (
                <span
                  key={t}
                  className="rounded-xl bg-[var(--bg-oat)] px-3 py-1.5 text-xs font-semibold"
                >
                  {t}: {count}
                </span>
              ))}
              <span className="rounded-xl bg-indigo-500/15 px-3 py-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                OD: {data.od_count}
              </span>
            </div>

            {/* Previous Requests */}
            <div>
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                <Calendar className="h-3.5 w-3.5" />
                Previous Requests ({data.history.length})
              </h3>
              {data.history.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No previous requests.</p>
              ) : (
                <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                  {data.history.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <TypeBadge type={item.type} />
                          <span className="text-[var(--text-muted)]">
                            {formatDateRange(item.from_datetime, item.to_datetime, item.type)}
                          </span>
                        </div>
                        <StatusBadge status={item.status} />
                      </div>
                      <p className="mt-1 font-medium text-[var(--text-charcoal)]">{item.reason}</p>
                      {item.decided_by && (
                        <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                          Decided by: {item.decided_by}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

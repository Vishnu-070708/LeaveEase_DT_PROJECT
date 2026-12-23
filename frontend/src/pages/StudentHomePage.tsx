import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  Plus,
  MapPin,
  Phone,
  BellRing,
  ChevronRight,
  RotateCcw,
  FileText,
  Sparkles,
  Eye,
  Camera,
  XCircle,
} from "lucide-react";
import { api } from "../api/client";
import { useAppStore } from "../store/useAppStore";
import { AnimatedStepper } from "../components/AnimatedStepper";
import {
  AttachmentChip,
  AttendanceChip,
  CertificatePendingBadge,
  LowAttendanceBadge,
  StatusBadge,
  TypeBadge,
  UrgentBadge,
  WaitingBadge,
} from "../components/StatusBadge";
import { StudentSummaryModal } from "../components/StudentSummaryModal";
import { EmptyState } from "../components/EmptyState";
import { formatDateRange, getDurationLabel } from "../utils/format";

export function StudentHomePage() {
  const { user, setUser, addToast, setResubmitDraft } = useAppStore();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [viewStudentId, setViewStudentId] = useState<number | null>(null);

  const { data: requests = [], isLoading, refetch } = useQuery({
    queryKey: ["requests", "mine", user?.id],
    queryFn: () => api.listRequests({ scope: "mine" }),
    enabled: !!user,
  });

  const { data: balance } = useQuery({
    queryKey: ["student-balance", user?.id],
    queryFn: () => api.getStudentBalance(user!.id),
    enabled: !!user,
  });

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      addToast({ title: "Photo too large", description: "Max 2 MB allowed.", variant: "error" });
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const updated = await api.updateProfilePhoto(String(reader.result));
        setUser(updated);
        addToast({ title: "Profile photo updated", variant: "success" });
      } catch (err) {
        addToast({ title: "Upload failed", description: String(err), variant: "error" });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCancelActive = async (id: number) => {
    try {
      await api.cancelRequest(id);
      await qc.invalidateQueries({ queryKey: ["requests"] });
      addToast({ title: "Request cancelled", variant: "default" });
    } catch (err) {
      addToast({ title: "Cancel failed", description: String(err), variant: "error" });
    }
  };

  const activeRequest = requests.find(
    (r) => r.status === "Pending Tutor" || r.status === "Pending HOD"
  );
  const historyRequests = requests.filter((r) => r.id !== activeRequest?.id);
  const odHistoryCount = historyRequests.filter((r) => r.type === "OD").length;
  const leaveHistoryCount = historyRequests.filter((r) => r.type !== "OD").length;

  const handleNudge = async (id: number) => {
    try {
      await api.nudgeRequest(id);
      await refetch();
      addToast({
        title: "Reminder sent",
        description: "Approver nudged with a phone push alert.",
        variant: "success",
      });
    } catch (e) {
      addToast({ title: "Could not nudge", description: String(e), variant: "error" });
    }
  };

  return (
    <div className="space-y-6">
      {/* Greeting + Primary CTA */}
      <section className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <label className="group relative cursor-pointer" title="Update profile photo">
            {user?.profile_photo ? (
              <img
                src={user.profile_photo}
                alt={user.name}
                className="h-14 w-14 rounded-2xl object-cover ring-2 ring-[var(--border-subtle)]"
              />
            ) : (
              <div
                className="flex h-14 w-14 items-center justify-center rounded-2xl text-lg font-bold text-white"
                style={{ backgroundColor: user?.avatar_color || "#D97757" }}
              >
                {user?.name?.[0] || "S"}
              </div>
            )}
            <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--bg-card)] shadow-sm ring-1 ring-[var(--border-subtle)]">
              <Camera className="h-3 w-3 text-[var(--accent-terracotta)]" />
            </span>
            <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
          </label>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {user?.department} · {user?.year ? `Year ${user.year}` : "Student"} · {user?.roll_no}
              </p>
              <AttendanceChip pct={user?.attendance_pct} />
            </div>
            <h1 className="heading-1 mt-0.5">Hello, {user?.name.split(" ")[0]}</h1>
            <p className="mt-0.5 text-sm text-[var(--text-muted)]">
              Apply for leave or permission in under 2 minutes.
            </p>
          </div>
        </div>

        <motion.button
          whileTap={{ scale: 0.97 }}
          type="button"
          onClick={() => {
            setResubmitDraft(null);
            navigate("/student/new");
          }}
          className="touch-target flex items-center justify-center gap-2 rounded-2xl bg-[var(--accent-terracotta)] px-5 py-3.5 text-sm font-bold text-[var(--text-on-accent)] shadow-md transition hover:bg-[var(--accent-terracotta-hover)]"
        >
          <Plus className="h-5 w-5" />
          New request
        </motion.button>
      </section>

      {/* Semester Leave Balance */}
      {balance && (
        <section className="surface-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Semester Leave Balance
              </p>
              <p className="mt-0.5 text-sm font-semibold">
                {balance.remaining_days} of {balance.limit_days} days remaining{" "}
                <span className="text-xs font-normal text-[var(--text-muted)]">
                  ({balance.used_days} used)
                </span>
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
              <span className="rounded-lg bg-[var(--bg-oat)] px-2.5 py-1">
                Leave: {balance.by_type.Leave ?? 0}d
              </span>
              <span className="rounded-lg bg-[var(--bg-oat)] px-2.5 py-1">
                Medical: {balance.by_type.Medical ?? 0}d
              </span>
              <span className="rounded-lg bg-[var(--bg-oat)] px-2.5 py-1">
                Perm: {balance.by_type.Permission ?? 0}d
              </span>
              <span className="rounded-lg bg-indigo-500/15 px-2.5 py-1 text-indigo-700 dark:text-indigo-300">
                OD: {balance.od_days}d (Not counted)
              </span>
            </div>
          </div>
        </section>
      )}

      {/* Active Request Hero */}
      {isLoading ? (
        <div className="surface-card h-56 animate-pulse p-6" />
      ) : activeRequest ? (
        <motion.section
          layoutId={`request-card-${activeRequest.id}`}
          className="surface-hero p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent-terracotta)]">
                  Active Request · #{activeRequest.id}
                </span>
                <TypeBadge type={activeRequest.type} />
                <AttendanceChip pct={activeRequest.attendance_at_submission} />
                {activeRequest.low_attendance_flag && <LowAttendanceBadge />}
                {activeRequest.has_attachment && <AttachmentChip name={activeRequest.attachment_name} />}
                {activeRequest.urgent && <UrgentBadge />}
                <WaitingBadge createdAt={activeRequest.created_at} status={activeRequest.status} />
              </div>
              <h2 className="heading-2 mt-1.5">
                {activeRequest.type} ·{" "}
                {formatDateRange(
                  activeRequest.from_datetime,
                  activeRequest.to_datetime,
                  activeRequest.type
                )}
              </h2>
              <p className="mt-1 text-sm text-[var(--text-muted)]">{activeRequest.reason}</p>
            </div>
            <StatusBadge status={activeRequest.status} />
          </div>

          <div className="mt-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-oat)]/60 p-4">
            <AnimatedStepper request={activeRequest} />
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate(`/requests/${activeRequest.id}`)}
              className="touch-target inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-oat)] px-3.5 py-2 text-xs font-semibold hover:opacity-90"
            >
              <FileText className="h-3.5 w-3.5" />
              View details
            </button>
            <button
              type="button"
              onClick={() => handleNudge(activeRequest.id)}
              className="touch-target inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-oat)] px-3.5 py-2 text-xs font-semibold hover:opacity-90"
            >
              <BellRing className="h-3.5 w-3.5 text-[var(--accent-terracotta)]" />
              Nudge approver
            </button>
            <button
              type="button"
              onClick={() => setViewStudentId(activeRequest.student_id)}
              className="touch-target inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-oat)] px-3.5 py-2 text-xs font-semibold hover:opacity-90"
            >
              <Eye className="h-3.5 w-3.5 text-[var(--accent-terracotta)]" />
              View student
            </button>
            <button
              type="button"
              onClick={() => handleCancelActive(activeRequest.id)}
              className="touch-target inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-clay-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-clay-ink)] hover:opacity-90"
            >
              <XCircle className="h-3.5 w-3.5" />
              Cancel
            </button>
            <button
              type="button"
              onClick={() => navigate("/map")}
              className="touch-target inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-oat)] px-3.5 py-2 text-xs font-semibold hover:opacity-90"
            >
              <MapPin className="h-3.5 w-3.5 text-[var(--accent-olive)]" />
              Find my approver
            </button>
            {activeRequest.tutor_available === false && activeRequest.tutor_phone && (
              <a
                href={`tel:${activeRequest.tutor_phone}`}
                className="touch-target inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-clay)] px-3.5 py-2 text-xs font-semibold text-white"
              >
                <Phone className="h-3.5 w-3.5" />
                Tutor away · Call {activeRequest.tutor_phone}
              </a>
            )}
          </div>
        </motion.section>
      ) : (
        <EmptyState
          title="No active leave requests"
          description="Need a day off or a few hours of permission? Start a 3-step request anytime."
          action={
            <button
              type="button"
              onClick={() => navigate("/student/new")}
              className="touch-target inline-flex items-center gap-2 rounded-xl bg-[var(--accent-terracotta)] px-4 py-2 text-xs font-semibold text-white"
            >
              <Sparkles className="h-4 w-4" />
              Create first request
            </button>
          }
        />
      )}

      {/* Recent History */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="heading-2">Recent History</h2>
          <span className="text-xs font-medium text-[var(--text-muted)]">
            {leaveHistoryCount} leave/perm · {odHistoryCount} OD
          </span>
        </div>

        {historyRequests.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">
            Your completed or rejected requests will appear here.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {historyRequests.map((req) => (
              <motion.article
                key={req.id}
                layoutId={`request-card-${req.id}`}
                className="surface-card flex flex-col justify-between p-4 transition hover:-translate-y-0.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <TypeBadge type={req.type} />
                      <span className="text-[11px] text-[var(--text-muted)]">
                        · {getDurationLabel(req.from_datetime, req.to_datetime)}
                      </span>
                      <AttendanceChip pct={req.attendance_at_submission} />
                      {req.has_attachment && <AttachmentChip name={req.attachment_name} />}
                      {req.od_certificate_late && <CertificatePendingBadge />}
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm font-semibold">{req.reason}</p>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      {formatDateRange(req.from_datetime, req.to_datetime, req.type)}
                    </p>
                  </div>
                  <StatusBadge status={req.status} />
                </div>

                {req.status === "Rejected" && (
                  <div className="mt-3 flex items-center justify-between rounded-xl bg-[var(--accent-clay-soft)] px-3 py-2 text-xs">
                    <span className="truncate font-medium text-[var(--accent-clay-ink)]">
                      {req.approvals[req.approvals.length - 1]?.comment || "Rejected"}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setResubmitDraft(req);
                        navigate("/student/new");
                      }}
                      className="ml-2 inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-semibold shadow-xs"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Resubmit
                    </button>
                  </div>
                )}

                <div className="mt-3 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setViewStudentId(req.student_id)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[var(--text-muted)] hover:bg-[var(--bg-oat)] hover:text-[var(--text-charcoal)]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>View student</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/requests/${req.id}`)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[var(--text-muted)] hover:bg-[var(--bg-oat)] hover:text-[var(--text-charcoal)]"
                  >
                    <span>Open</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </motion.article>
            ))}
          </div>
        )}
      </section>

      <StudentSummaryModal
        studentId={viewStudentId}
        onClose={() => setViewStudentId(null)}
      />
    </div>
  );
}

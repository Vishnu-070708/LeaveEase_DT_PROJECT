import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import confetti from "canvas-confetti";
import {
  Check,
  Eye,
  History,
  MessageSquareText,
  Paperclip,
  PhoneOff,
  UserCheck,
  X,
} from "lucide-react";
import { api } from "../api/client";
import { useAppStore } from "../store/useAppStore";
import { EmptyState } from "../components/EmptyState";
import {
  AttachmentChip,
  AttendanceChip,
  CertificatePendingBadge,
  EscalatedBadge,
  LowAttendanceBadge,
  NoteIndicatorChip,
  ProofDueBadge,
  ProofStatusBadge,
  StatusBadge,
  TypeBadge,
  UrgentBadge,
  WaitingBadge,
} from "../components/StatusBadge";
import { SignaturePadModal } from "../components/SignaturePadModal";
import { RejectModal } from "../components/RejectModal";
import { NoteModal } from "../components/NoteModal";
import { StudentSummaryModal } from "../components/StudentSummaryModal";
import { ProofViewer } from "../components/ProofViewer";
import { formatDateRange, getDurationLabel } from "../utils/format";
import type { LeaveRequest } from "../types";

export function ApproverInboxPage() {
  const { user, setUser, addToast } = useAppStore();
  const qc = useQueryClient();

  const [approveTarget, setApproveTarget] = useState<LeaveRequest | null>(null);
  const [rejectTarget, setRejectTarget] = useState<LeaveRequest | null>(null);
  const [noteTarget, setNoteTarget] = useState<LeaveRequest | null>(null);
  const [viewStudentId, setViewStudentId] = useState<number | null>(null);
  const [expandedProofId, setExpandedProofId] = useState<number | null>(null);
  const [doubtfulReason, setDoubtfulReason] = useState("");
  const [urgentOnly, setUrgentOnly] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  const { data: requests = [], isLoading } = useQuery({
    queryKey: ["requests", "inbox", user?.id, urgentOnly],
    queryFn: () => api.listRequests({ scope: "inbox", urgent_only: urgentOnly }),
    enabled: !!user,
  });

  const handleToggleAvailability = async () => {
    if (!user) return;
    try {
      const updated = await api.toggleAvailability(!user.is_available);
      setUser(updated);
      addToast({
        title: updated.is_available ? "Marked Available" : "Marked Away",
        description: updated.is_available
          ? "Students see you as available on campus."
          : "Students will see a Tap-to-Call option.",
        variant: "default",
      });
    } catch (e) {
      addToast({ title: "Update failed", description: String(e), variant: "error" });
    }
  };

  const triggerUndoToast = (req: LeaveRequest, decision: string) => {
    addToast(
      {
        title: `${decision} #${req.id}`,
        description: `${req.student_name} · ${req.type}`,
        variant: decision === "Approved" ? "success" : "default",
        actionLabel: "Undo (5s)",
        onAction: async () => {
          await api.undoDecision(req.id);
          await qc.invalidateQueries({ queryKey: ["requests"] });
          addToast({ title: "Decision undone", variant: "default" });
        },
      },
      5000
    );
  };

  const handleConfirmApprove = async (signatureImage: string | null) => {
    if (!approveTarget) return;
    const target = approveTarget;
    setApproveTarget(null);
    try {
      const updated = await api.decideRequest(target.id, {
        decision: "Approved",
        comment: "Approved via LeaveEase mobile inbox.",
        signature_image: signatureImage,
      });
      await qc.invalidateQueries({ queryKey: ["requests"] });
      if (updated.status === "Approved") {
        confetti({ particleCount: 55, spread: 60, origin: { y: 0.7 } });
      }
      triggerUndoToast(target, "Approved");
    } catch (e) {
      addToast({ title: "Approval failed", description: String(e), variant: "error" });
    }
  };

  const handleConfirmReject = async (comment: string, voiceUrl: string | null) => {
    if (!rejectTarget) return;
    const target = rejectTarget;
    setRejectTarget(null);
    try {
      await api.decideRequest(target.id, {
        decision: "Rejected",
        comment,
        voice_note_url: voiceUrl,
      });
      await qc.invalidateQueries({ queryKey: ["requests"] });
      triggerUndoToast(target, "Rejected");
    } catch (e) {
      addToast({ title: "Rejection failed", description: String(e), variant: "error" });
    }
  };

  const handleConfirmNote = async (content: string) => {
    if (!noteTarget) return;
    try {
      await api.addNote(noteTarget.id, content);
      await qc.invalidateQueries({ queryKey: ["requests"] });
      addToast({ title: "Note saved", description: "Visible to Tutor and HOD only.", variant: "success" });
      setNoteTarget(null);
    } catch (e) {
      addToast({ title: "Could not save note", description: String(e), variant: "error" });
    }
  };

  const handleVerifyProof = async (reqId: number, status: "Verified" | "Doubtful", reason?: string) => {
    try {
      await api.verifyProof(reqId, status, reason);
      await qc.invalidateQueries({ queryKey: ["requests"] });
      setDoubtfulReason("");
      addToast({ title: `Proof marked ${status}`, variant: status === "Verified" ? "success" : "warning" });
    } catch (e) {
      addToast({ title: "Verification failed", description: String(e), variant: "error" });
    }
  };

  const isBulkEligible = (req: LeaveRequest): boolean => {
    const att = req.attendance_at_submission ?? 85;
    if (req.status !== "Pending HOD") return false;
    if (att < 75 || req.low_attendance_flag) return false;
    if ((req.type === "Medical" || req.type === "OD") && req.proof_status !== "Verified") return false;
    if (req.od_certificate_late || req.proof_due || req.proof_status === "Doubtful") return false;
    return true;
  };

  const eligibleIds = requests.filter(isBulkEligible).map((r) => r.id);

  const handleBulkApprove = async () => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const res = await api.bulkApprove(selectedIds);
      await qc.invalidateQueries({ queryKey: ["requests"] });
      setSelectedIds([]);
      if (res.approved_ids.length > 0) {
        confetti({ particleCount: 65, spread: 70, origin: { y: 0.7 } });
      }
      addToast({
        title: `Bulk approved ${res.approved_ids.length} request(s)`,
        description: res.skipped.length ? `${res.skipped.length} skipped (ineligible)` : undefined,
        variant: "success",
      });
    } catch (e) {
      addToast({ title: "Bulk approve failed", description: String(e), variant: "error" });
    } finally {
      setBulkBusy(false);
    }
  };

  const handleSwipeEnd = (
    req: LeaveRequest,
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    const missingProof = (req.type === "Medical" || req.type === "OD") && !req.has_attachment;
    if (info.offset.x > 110 && !missingProof) {
      setApproveTarget(req);
    } else if (info.offset.x < -110) {
      setRejectTarget(req);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            {user?.role === "hod" ? "HOD Queue" : "Tutor Inbox"} · Urgent First
          </p>
          <h1 className="heading-1 mt-0.5">Pending Approvals</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user?.role === "hod" && eligibleIds.length > 0 && (
            <>
              <button
                type="button"
                onClick={() =>
                  setSelectedIds(selectedIds.length === eligibleIds.length ? [] : eligibleIds)
                }
                className="touch-target rounded-xl bg-[var(--bg-oat)] px-3 py-2 text-xs font-semibold"
              >
                {selectedIds.length === eligibleIds.length
                  ? "Clear Selection"
                  : `Select Eligible (${eligibleIds.length})`}
              </button>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={handleBulkApprove}
                  className="touch-target rounded-xl bg-[var(--accent-olive)] px-3.5 py-2 text-xs font-bold text-white shadow-xs"
                >
                  Bulk Approve ({selectedIds.length})
                </button>
              )}
            </>
          )}
          <button
            type="button"
            onClick={() => setUrgentOnly((u) => !u)}
            className={`touch-target rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              urgentOnly ? "bg-[var(--accent-clay)] text-white" : "bg-[var(--bg-oat)]"
            }`}
          >
            {urgentOnly ? "Urgent Only" : "All Pending"}
          </button>

          <button
            type="button"
            onClick={handleToggleAvailability}
            className={`touch-target inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              user?.is_available
                ? "bg-[var(--accent-olive-soft)] text-[var(--accent-olive-ink)]"
                : "bg-[var(--accent-clay-soft)] text-[var(--accent-clay-ink)]"
            }`}
          >
            {user?.is_available ? (
              <UserCheck className="h-3.5 w-3.5" />
            ) : (
              <PhoneOff className="h-3.5 w-3.5" />
            )}
            {user?.is_available ? "Available" : "Away"}
          </button>
        </div>
      </div>

      <p className="text-xs text-[var(--text-muted)] sm:hidden">
        Tip: Swipe right on a card to approve, or swipe left to reject.
      </p>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="surface-card h-36 animate-pulse p-5" />
          ))}
        </div>
      ) : requests.length === 0 ? (
        <EmptyState
          title="Inbox is all caught up"
          description="No pending leave or permission requests require your sign-off right now."
        />
      ) : (
        <div className="space-y-3">
          <AnimatePresence>
            {requests.map((req) => {
              const missingProof =
                (req.type === "Medical" || req.type === "OD") && !req.has_attachment;
              const proofExpanded = expandedProofId === req.id;

              return (
              <motion.div
                key={req.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: 40 }}
                drag="x"
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.35}
                onDragEnd={(e, info) => handleSwipeEnd(req, e, info)}
                whileDrag={{ scale: 1.01 }}
                className={`surface-card p-4 sm:p-5 ${
                  req.urgent ? "ring-2 ring-[var(--accent-clay)]/50" : ""
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-3">
                    {user?.role === "hod" && (
                      <input
                        type="checkbox"
                        aria-label={`Select request #${req.id} for bulk approve`}
                        disabled={!isBulkEligible(req)}
                        checked={selectedIds.includes(req.id)}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, req.id] : prev.filter((id) => id !== req.id)
                          )
                        }
                        title={
                          isBulkEligible(req)
                            ? "Eligible for bulk approve"
                            : "Ineligible: requires >=75% att., verified proof, and no flags"
                        }
                        className="mt-1.5 h-4 w-4 accent-[var(--accent-olive)] disabled:opacity-35"
                      />
                    )}
                    {req.student_profile_photo && (
                      <img
                        src={req.student_profile_photo}
                        alt={req.student_name || "Student"}
                        className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-[var(--border-subtle)]"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-serif-heading text-lg font-bold">
                          {req.student_name}
                        </span>
                        <span className="text-xs font-medium text-[var(--text-muted)]">
                          {req.student_roll_no} · Yr {req.student_year}
                        </span>
                        <AttendanceChip pct={req.attendance_at_submission} />
                        {req.low_attendance_flag && <LowAttendanceBadge />}
                        {req.od_certificate_late && <CertificatePendingBadge />}
                        {req.urgent && <UrgentBadge />}
                        <EscalatedBadge escalated={req.escalated_to_delegate} />
                        <ProofDueBadge proofDue={req.proof_due} />
                        <WaitingBadge createdAt={req.created_at} status={req.status} />
                        {req.has_attachment && <AttachmentChip name={req.attachment_name} />}
                        <ProofStatusBadge status={req.proof_status} reason={req.proof_verification_reason} />
                        <NoteIndicatorChip count={req.notes_count} />
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--accent-terracotta)]">
                        <TypeBadge type={req.type} />
                        <span>
                          {formatDateRange(req.from_datetime, req.to_datetime, req.type)} (
                          {getDurationLabel(req.from_datetime, req.to_datetime)})
                        </span>
                      </div>
                    </div>
                  </div>
                  <StatusBadge status={req.status} />
                </div>

                {req.type === "OD" && req.od_event_name && (
                  <div className="mt-2 rounded-xl bg-indigo-500/10 px-3 py-2 text-xs text-indigo-800 dark:text-indigo-200">
                    <span className="font-bold">{req.od_event_name}</span> ({req.od_event_type}) ·{" "}
                    {req.od_organiser} · {req.od_location}
                  </div>
                )}

                <p className="mt-2.5 text-sm text-[var(--text-charcoal)]">{req.reason}</p>

                {req.balance_exceed_note && (
                  <p className="mt-1.5 rounded-xl bg-[var(--accent-amber-soft)] px-3 py-1.5 text-xs text-[var(--accent-amber-ink)]">
                    <span className="font-bold">Balance Exceed Note:</span> {req.balance_exceed_note}
                  </p>
                )}

                {req.proof_status === "Doubtful" && req.proof_verification_reason && (
                  <p className="mt-1.5 rounded-xl bg-[var(--accent-clay-soft)] px-3 py-1.5 text-xs text-[var(--accent-clay-ink)]">
                    <span className="font-bold">Doubtful Proof:</span> {req.proof_verification_reason}
                  </p>
                )}

                {missingProof && (
                  <p className="mt-2 text-xs font-bold text-[var(--accent-clay)]">
                    No proof attached
                  </p>
                )}

                {req.notes.length > 0 && (
                  <div className="mt-2.5 space-y-1.5 rounded-xl bg-[var(--accent-amber-soft)]/70 p-3 text-xs">
                    <p className="font-bold text-[var(--accent-amber-ink)]">
                      Internal Faculty Notes
                    </p>
                    {req.notes.map((n) => (
                      <p key={n.id} className="text-[var(--text-charcoal)]">
                        <span className="font-semibold">{n.author_name}:</span> {n.content}
                      </p>
                    ))}
                  </div>
                )}

                {req.voice_note_url && (
                  <audio controls src={req.voice_note_url} className="mt-2 h-8 w-full" />
                )}

                {proofExpanded && req.has_attachment && (
                  <div className="mt-3 space-y-2">
                    <ProofViewer
                      requestId={req.id}
                      hasAttachment={req.has_attachment}
                      attachmentName={req.attachment_name}
                      attachmentSize={req.attachment_size}
                      attachmentMime={req.attachment_mime}
                    />
                    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[var(--bg-oat)]/60 p-2.5 text-xs">
                      <button
                        type="button"
                        onClick={() => handleVerifyProof(req.id, "Verified")}
                        className="rounded-lg bg-[var(--accent-olive)] px-3 py-1.5 font-semibold text-white"
                      >
                        Mark Verified
                      </button>
                      <input
                        type="text"
                        value={doubtfulReason}
                        onChange={(e) => setDoubtfulReason(e.target.value)}
                        placeholder="Optional reason if doubtful..."
                        className="flex-1 rounded-lg bg-[var(--bg-card)] px-2.5 py-1.5 text-xs ring-1 ring-[var(--border-subtle)]"
                      />
                      <button
                        type="button"
                        onClick={() => handleVerifyProof(req.id, "Doubtful", doubtfulReason)}
                        className="rounded-lg bg-[var(--accent-clay)] px-3 py-1.5 font-semibold text-white"
                      >
                        Mark Doubtful
                      </button>
                    </div>
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--border-subtle)] pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                      <History className="h-3.5 w-3.5" />
                      {req.student_recent_count} in 30d
                    </span>
                    <button
                      type="button"
                      onClick={() => setViewStudentId(req.student_id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-oat)] px-2.5 py-1 text-xs font-semibold hover:opacity-85"
                    >
                      <Eye className="h-3.5 w-3.5 text-[var(--accent-terracotta)]" />
                      View student
                    </button>
                    {req.has_attachment && (
                      <button
                        type="button"
                        onClick={() => setExpandedProofId(proofExpanded ? null : req.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-oat)] px-2.5 py-1 text-xs font-semibold hover:opacity-85"
                      >
                        <Paperclip className="h-3.5 w-3.5 text-[var(--accent-terracotta)]" />
                        {proofExpanded ? "Hide proof" : "View proof"}
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setNoteTarget(req)}
                      className="touch-target inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-amber-soft)] px-3 py-2 text-xs font-semibold text-[var(--accent-amber-ink)] transition hover:opacity-90"
                    >
                      <MessageSquareText className="h-3.5 w-3.5" />
                      Note
                    </button>
                    <button
                      type="button"
                      onClick={() => setRejectTarget(req)}
                      className="touch-target inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-clay-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-clay-ink)] transition hover:opacity-90"
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={missingProof}
                      onClick={() => setApproveTarget(req)}
                      className="touch-target inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-olive)] px-4 py-2 text-xs font-bold text-[var(--text-on-accent)] shadow-xs transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Approve
                    </button>
                  </div>
                </div>
              </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      <SignaturePadModal
        open={!!approveTarget}
        title={`Approve ${approveTarget?.student_name || ""}`}
        onClose={() => setApproveTarget(null)}
        onConfirm={handleConfirmApprove}
      />

      <RejectModal
        open={!!rejectTarget}
        studentName={rejectTarget?.student_name}
        onClose={() => setRejectTarget(null)}
        onConfirm={handleConfirmReject}
      />

      <NoteModal
        open={!!noteTarget}
        studentName={noteTarget?.student_name}
        onClose={() => setNoteTarget(null)}
        onConfirm={handleConfirmNote}
      />

      <StudentSummaryModal
        studentId={viewStudentId}
        onClose={() => setViewStudentId(null)}
      />
    </div>
  );
}

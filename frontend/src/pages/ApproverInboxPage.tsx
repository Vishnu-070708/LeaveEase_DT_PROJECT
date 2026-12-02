import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import confetti from "canvas-confetti";
import { Check, History, PhoneOff, UserCheck, X } from "lucide-react";
import { api } from "../api/client";
import { useAppStore } from "../store/useAppStore";
import { EmptyState } from "../components/EmptyState";
import { StatusBadge, UrgentBadge, WaitingBadge } from "../components/StatusBadge";
import { SignaturePadModal } from "../components/SignaturePadModal";
import { RejectModal } from "../components/RejectModal";
import { formatDateRange, getDurationLabel } from "../utils/format";
import type { LeaveRequest } from "../types";

export function ApproverInboxPage() {
  const { user, setUser, addToast } = useAppStore();
  const qc = useQueryClient();

  const [approveTarget, setApproveTarget] = useState<LeaveRequest | null>(null);
  const [rejectTarget, setRejectTarget] = useState<LeaveRequest | null>(null);
  const [urgentOnly, setUrgentOnly] = useState(false);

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

  const handleSwipeEnd = (
    req: LeaveRequest,
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (info.offset.x > 110) {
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

        <div className="flex items-center gap-2">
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
            {requests.map((req) => (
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
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-serif-heading text-lg font-bold">
                        {req.student_name}
                      </span>
                      <span className="text-xs font-medium text-[var(--text-muted)]">
                        {req.student_roll_no} · Yr {req.student_year}
                      </span>
                      {req.urgent && <UrgentBadge />}
                      <WaitingBadge createdAt={req.created_at} status={req.status} />
                    </div>
                    <p className="mt-1 text-xs font-semibold text-[var(--accent-terracotta)]">
                      {req.type} · {formatDateRange(req.from_datetime, req.to_datetime, req.type)} (
                      {getDurationLabel(req.from_datetime, req.to_datetime)})
                    </p>
                  </div>
                  <StatusBadge status={req.status} />
                </div>

                <p className="mt-2.5 text-sm text-[var(--text-charcoal)]">{req.reason}</p>

                {req.voice_note_url && (
                  <audio controls src={req.voice_note_url} className="mt-2 h-8 w-full" />
                )}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
                  <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                    <History className="h-3.5 w-3.5" />
                    {req.student_recent_count} request{req.student_recent_count === 1 ? "" : "s"} in
                    last 30d
                  </span>

                  <div className="flex items-center gap-2">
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
                      onClick={() => setApproveTarget(req)}
                      className="touch-target inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-olive)] px-4 py-2 text-xs font-bold text-[var(--text-on-accent)] shadow-xs transition hover:opacity-95"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Approve
                    </button>
                  </div>
                </div>
              </motion.div>
            ))}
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
    </div>
  );
}

import { motion } from "framer-motion";
import { Check, Clock, X } from "lucide-react";
import type { LeaveRequest } from "../types";
import { formatDateTime } from "../utils/format";

export function AnimatedStepper({ request }: { request: LeaveRequest }) {
  const tutorApproval = request.approvals.find((a) => a.stage === "tutor");
  const hodApproval = request.approvals.find((a) => a.stage === "hod");

  const steps = [
    {
      key: "submitted",
      label: "Submitted",
      sub: formatDateTime(request.created_at),
      state: "done" as const,
      comment: null as string | null,
    },
    {
      key: "tutor",
      label: request.tutor_name ? `Tutor · ${request.tutor_name.replace("Prof. ", "")}` : "Tutor Review",
      sub: tutorApproval
        ? `${tutorApproval.decision} · ${formatDateTime(tutorApproval.decided_at)}`
        : request.status === "Pending Tutor"
        ? "Awaiting review"
        : "Pending",
      state:
        tutorApproval?.decision === "Approved"
          ? ("done" as const)
          : tutorApproval?.decision === "Rejected"
          ? ("rejected" as const)
          : request.status === "Pending Tutor"
          ? ("active" as const)
          : ("pending" as const),
      comment: tutorApproval?.comment || null,
    },
    ...(request.requires_hod
      ? [
          {
            key: "hod",
            label: "HOD Sign-off",
            sub: hodApproval
              ? `${hodApproval.decision} · ${formatDateTime(hodApproval.decided_at)}`
              : request.status === "Pending HOD"
              ? request.escalated_to_delegate
                ? "Escalated to delegate"
                : "In HOD queue"
              : "Next after tutor",
            state:
              hodApproval?.decision === "Approved"
                ? ("done" as const)
                : hodApproval?.decision === "Rejected"
                ? ("rejected" as const)
                : request.status === "Pending HOD"
                ? ("active" as const)
                : ("pending" as const),
            comment: hodApproval?.comment || null,
          },
        ]
      : []),
    {
      key: "pass",
      label: request.status === "Rejected" ? "Closed" : "Digital Pass",
      sub:
        request.status === "Approved"
          ? `QR Ready · ${request.qr_token}`
          : request.status === "Expired"
          ? "Pass expired"
          : request.status === "Rejected"
          ? "Edit & resubmit"
          : "Generated on approval",
      state:
        request.status === "Approved" || request.status === "Expired"
          ? ("done" as const)
          : request.status === "Rejected"
          ? ("rejected" as const)
          : ("pending" as const),
      comment: null,
    },
  ];

  return (
    <div className="space-y-3">
      {steps.map((step, idx) => {
        const isLast = idx === steps.length - 1;
        const circleClass =
          step.state === "done"
            ? "bg-[var(--accent-olive)] text-white"
            : step.state === "rejected"
            ? "bg-[var(--accent-clay)] text-white"
            : step.state === "active"
            ? "bg-[var(--accent-terracotta)] text-white ring-4 ring-[var(--accent-terracotta)]/20"
            : "bg-[var(--bg-oat)] text-[var(--text-muted)]";

        return (
          <div key={step.key} className="relative flex gap-3.5">
            {!isLast && (
              <div
                className="absolute left-[13px] top-7 h-[calc(100%-6px)] w-0.5 bg-[var(--bg-oat)]"
                aria-hidden="true"
              >
                {step.state === "done" && (
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: "100%" }}
                    transition={{ duration: 0.4 }}
                    className="w-full bg-[var(--accent-olive)]"
                  />
                )}
              </div>
            )}
            <motion.div
              initial={{ scale: 0.85 }}
              animate={{ scale: 1 }}
              className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${circleClass}`}
            >
              {step.state === "done" ? (
                <Check className="h-3.5 w-3.5" />
              ) : step.state === "rejected" ? (
                <X className="h-3.5 w-3.5" />
              ) : step.state === "active" ? (
                <Clock className="h-3.5 w-3.5 animate-pulse" />
              ) : (
                <span>{idx + 1}</span>
              )}
            </motion.div>
            <div className="pb-2 min-w-0 flex-1">
              <p className="text-sm font-semibold leading-tight">{step.label}</p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">{step.sub}</p>
              {step.comment && (
                <p className="mt-1.5 rounded-xl bg-[var(--bg-oat)] px-3 py-1.5 text-xs italic text-[var(--text-charcoal)]">
                  “{step.comment}”
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

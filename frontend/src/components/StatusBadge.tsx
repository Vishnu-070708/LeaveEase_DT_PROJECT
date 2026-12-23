import {
  AlertTriangle,
  Award,
  Ban,
  CheckCircle2,
  Clock,
  FileEdit,
  Hourglass,
  MessageSquareText,
  Paperclip,
  XCircle,
} from "lucide-react";
import type { RequestStatus, RequestType } from "../types";
import { getWaitingHours } from "../utils/format";

const STATUS_META: Record<
  RequestStatus,
  { bg: string; text: string; Icon: typeof Clock }
> = {
  Draft: {
    bg: "bg-[var(--neutral-soft)]",
    text: "text-[var(--neutral-ink)]",
    Icon: FileEdit,
  },
  "Pending Tutor": {
    bg: "bg-[var(--accent-terracotta-soft)]",
    text: "text-[var(--accent-terracotta-ink)]",
    Icon: Clock,
  },
  "Pending HOD": {
    bg: "bg-[var(--accent-amber-soft)]",
    text: "text-[var(--accent-amber-ink)]",
    Icon: Hourglass,
  },
  Approved: {
    bg: "bg-[var(--accent-olive-soft)]",
    text: "text-[var(--accent-olive-ink)]",
    Icon: CheckCircle2,
  },
  Rejected: {
    bg: "bg-[var(--accent-clay-soft)]",
    text: "text-[var(--accent-clay-ink)]",
    Icon: XCircle,
  },
  Cancelled: {
    bg: "bg-[var(--neutral-soft)]",
    text: "text-[var(--neutral-ink)]",
    Icon: Ban,
  },
  Expired: {
    bg: "bg-[var(--accent-amber-soft)]",
    text: "text-[var(--accent-amber-ink)]",
    Icon: AlertTriangle,
  },
  "Awaiting certificate": {
    bg: "bg-[var(--accent-amber-soft)]",
    text: "text-[var(--accent-amber-ink)]",
    Icon: Award,
  },
  Completed: {
    bg: "bg-[var(--accent-olive-soft)]",
    text: "text-[var(--accent-olive-ink)]",
    Icon: CheckCircle2,
  },
};

export function StatusBadge({ status }: { status: RequestStatus }) {
  const meta = STATUS_META[status] || STATUS_META.Draft;
  const Icon = meta.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold tracking-tight ring-1 ring-inset ring-current/15 ${meta.bg} ${meta.text}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{status}</span>
    </span>
  );
}

export function UrgentBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-clay)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-on-accent)] shadow-xs">
      <AlertTriangle className="h-3 w-3" />
      Urgent
    </span>
  );
}

export function WaitingBadge({
  createdAt,
  status,
}: {
  createdAt: string;
  status: RequestStatus;
}) {
  if (status !== "Pending Tutor" && status !== "Pending HOD") return null;
  const hrs = getWaitingHours(createdAt);
  if (hrs < 2) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-amber-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-amber-ink)] ring-1 ring-inset ring-current/15">
      <Clock className="h-3 w-3" />
      <span>Waiting {hrs}h</span>
    </span>
  );
}

export function AttendanceChip({ pct }: { pct?: number | null }) {
  if (pct === null || pct === undefined) return null;
  const ok = pct >= 75;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ring-current/15 ${
        ok
          ? "bg-[var(--accent-olive-soft)] text-[var(--accent-olive-ink)]"
          : "bg-[var(--accent-clay-soft)] text-[var(--accent-clay-ink)]"
      }`}
    >
      <span>{pct.toFixed(1)}% att.</span>
    </span>
  );
}

export function TypeBadge({ type }: { type: RequestType }) {
  if (type === "OD") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 ring-1 ring-inset ring-indigo-500/25 dark:text-indigo-300">
        <Award className="h-3 w-3" />
        OD
      </span>
    );
  }
  if (type === "Emergency") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-clay)] px-2.5 py-0.5 text-[11px] font-bold text-white shadow-xs">
        <AlertTriangle className="h-3 w-3" />
        Emergency
      </span>
    );
  }
  return (
    <span className="text-xs font-bold text-[var(--accent-terracotta-ink)]">{type}</span>
  );
}

export function ProofDueBadge({ proofDue }: { proofDue?: boolean }) {
  if (!proofDue) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-amber-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--accent-amber-ink)] ring-1 ring-inset ring-current/20">
      <Clock className="h-3 w-3" />
      Proof due
    </span>
  );
}

export function LowAttendanceBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-clay-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--accent-clay-ink)] ring-1 ring-inset ring-current/20">
      <AlertTriangle className="h-3 w-3" />
      Low attendance
    </span>
  );
}

export function CertificatePendingBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-clay-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--accent-clay-ink)] ring-1 ring-inset ring-current/20">
      <AlertTriangle className="h-3 w-3" />
      Certificate pending
    </span>
  );
}

export function AttachmentChip({ name }: { name?: string | null }) {
  return (
    <span
      title={name || "Proof attached"}
      className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-oat)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]"
    >
      <Paperclip className="h-3 w-3" />
      <span>Proof</span>
    </span>
  );
}

export function NoteIndicatorChip({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-amber-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-amber-ink)] ring-1 ring-inset ring-current/15">
      <MessageSquareText className="h-3 w-3" />
      <span>
        {count} Note{count > 1 ? "s" : ""}
      </span>
    </span>
  );
}

export function ProofStatusBadge({
  status,
  reason,
}: {
  status?: "Pending" | "Verified" | "Doubtful";
  reason?: string | null;
}) {
  if (!status || status === "Pending") return null;
  const verified = status === "Verified";
  return (
    <span
      title={reason || status}
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ring-current/15 ${
        verified
          ? "bg-[var(--accent-olive-soft)] text-[var(--accent-olive-ink)]"
          : "bg-[var(--accent-clay-soft)] text-[var(--accent-clay-ink)]"
      }`}
    >
      {verified ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
      <span>Proof: {status}</span>
    </span>
  );
}

export function EscalatedBadge({ escalated }: { escalated: boolean }) {
  if (!escalated) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-clay-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--accent-clay-ink)] ring-1 ring-inset ring-current/20">
      <AlertTriangle className="h-3 w-3" />
      Escalated
    </span>
  );
}

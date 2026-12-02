import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  FileEdit,
  Hourglass,
  XCircle,
} from "lucide-react";
import type { RequestStatus } from "../types";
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
      Waiting {hrs}h
    </span>
  );
}

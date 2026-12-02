export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatDateRange(fromIso: string, toIso: string, type: string): string {
  const from = new Date(fromIso);
  const to = new Date(toIso);
  const sameDay = from.toDateString() === to.toDateString();

  if (type === "Permission" || sameDay) {
    const dayStr = from.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
    const startT = from.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
    const endT = to.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
    return `${dayStr} · ${startT} – ${endT}`;
  }

  return `${formatShortDate(fromIso)} – ${formatShortDate(toIso)}`;
}

export function getWaitingHours(createdAtIso: string): number {
  const created = new Date(createdAtIso).getTime();
  return Math.max(0, Math.floor((Date.now() - created) / (1000 * 60 * 60)));
}

export function getDurationLabel(fromIso: string, toIso: string): string {
  const hrs = Math.max(1, Math.round((new Date(toIso).getTime() - new Date(fromIso).getTime()) / 3600000));
  if (hrs < 24) return `${hrs}h`;
  const days = Math.max(1, Math.round(hrs / 24));
  return `${days} day${days > 1 ? "s" : ""}`;
}

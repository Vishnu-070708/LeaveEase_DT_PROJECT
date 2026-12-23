import type { ReactNode } from "react";

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="surface-oat flex flex-col items-center justify-center px-6 py-10 text-center">
      <svg
        width="88"
        height="72"
        viewBox="0 0 88 72"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="mb-3 opacity-90"
        aria-hidden="true"
      >
        <rect x="14" y="12" width="60" height="48" rx="14" fill="var(--bg-card)" />
        <path
          d="M28 30H60M28 40H48"
          stroke="var(--accent-terracotta)"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <circle cx="64" cy="18" r="10" fill="var(--accent-olive)" />
        <path
          d="M60 18L63 21L69 15"
          stroke="white"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <h3 className="font-serif-heading text-lg font-semibold">{title}</h3>
      <p className="mt-1 max-w-xs text-sm text-[var(--text-muted)]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

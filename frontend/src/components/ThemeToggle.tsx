import { Monitor, Moon, Sun } from "lucide-react";
import { useAppStore } from "../store/useAppStore";

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useAppStore();

  const options = [
    { id: "light" as const, label: "Light", Icon: Sun },
    { id: "dark" as const, label: "Dark", Icon: Moon },
    { id: "system" as const, label: "System", Icon: Monitor },
  ];

  if (compact) {
    const next = theme === "light" ? "dark" : theme === "dark" ? "system" : "light";
    const CurrentIcon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;
    return (
      <button
        type="button"
        onClick={() => setTheme(next)}
        aria-label={`Theme: ${theme}. Tap to switch to ${next}`}
        title={`Theme: ${theme}`}
        className="touch-target inline-flex items-center justify-center rounded-full bg-[var(--bg-oat)] text-[var(--text-charcoal)] ring-1 ring-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] active:scale-95"
      >
        <CurrentIcon className="h-4 w-4" />
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label="Theme preference"
      className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-oat)] p-1 ring-1 ring-[var(--border-subtle)]"
    >
      {options.map(({ id, label, Icon }) => {
        const active = theme === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => setTheme(id)}
            aria-pressed={active}
            aria-label={`${label} theme`}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
              active
                ? "bg-[var(--bg-card)] text-[var(--accent-terracotta)] shadow-xs"
                : "text-[var(--text-muted)] hover:text-[var(--text-charcoal)]"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{label}</span>
          </button>
        );
      })}
    </div>
  );
}

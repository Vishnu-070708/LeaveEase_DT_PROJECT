import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, MessageSquare, Smartphone } from "lucide-react";
import { api } from "../api/client";
import { useAppStore } from "../store/useAppStore";
import { EmptyState } from "../components/EmptyState";
import { formatDateTime } from "../utils/format";

export function NotificationsPage() {
  const { user, addToast } = useAppStore();
  const qc = useQueryClient();

  const { data: notifications = [], isLoading } = useQuery({
    queryKey: ["notifications", user?.id],
    queryFn: api.listNotifications,
    enabled: !!user,
  });

  const handleMarkAll = async () => {
    await api.markAllRead();
    await qc.invalidateQueries({ queryKey: ["notifications"] });
    addToast({ title: "All notifications marked read", variant: "success" });
  };

  const simulatedMobile = notifications.filter((n) => n.channel !== "in_app");

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
      {/* In-App Notification Centre */}
      <section className="space-y-4 lg:col-span-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="heading-1">Notifications</h1>
            <p className="text-xs text-[var(--text-muted)]">Real-time updates for your account</p>
          </div>
          {notifications.length > 0 && (
            <button
              type="button"
              onClick={handleMarkAll}
              className="touch-target inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-oat)] px-3.5 py-2 text-xs font-semibold ring-1 ring-[var(--border-subtle)]"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </button>
          )}
        </div>

        {isLoading ? (
          <div className="surface-card h-48 animate-pulse p-5" />
        ) : notifications.length === 0 ? (
          <EmptyState
            title="No notifications yet"
            description="Status updates and faculty nudges will appear here."
          />
        ) : (
          <div className="space-y-2.5">
            {notifications.map((n) => (
              <div
                key={n.id}
                onClick={async () => {
                  if (!n.read) {
                    await api.markRead(n.id);
                    qc.invalidateQueries({ queryKey: ["notifications"] });
                  }
                }}
                role="button"
                tabIndex={0}
                onKeyDown={async (e) => {
                  if ((e.key === "Enter" || e.key === " ") && !n.read) {
                    await api.markRead(n.id);
                    qc.invalidateQueries({ queryKey: ["notifications"] });
                  }
                }}
                className={`surface-card cursor-pointer p-4 transition ${
                  !n.read ? "ring-2 ring-[var(--accent-terracotta)]/45" : "opacity-85"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Bell className="h-4 w-4 shrink-0 text-[var(--accent-terracotta)]" />
                    <p className="text-sm font-semibold">{n.title}</p>
                  </div>
                  <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                    {formatDateTime(n.created_at)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--text-muted)]">{n.message}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Simulated Phone Push / WhatsApp / SMS Preview Panel */}
      <section className="space-y-3 lg:col-span-2">
        <div className="surface-oat p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-[var(--accent-olive)]" />
            <h2 className="heading-2">Phone Push & WhatsApp Preview</h2>
          </div>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Simulated mobile alerts (faculty phone push & parent WhatsApp/SMS — no real SMS sent).
          </p>

          <div className="mt-4 space-y-3">
            {(simulatedMobile.length > 0 ? simulatedMobile : notifications.slice(0, 3)).map((m) => (
              <div
                key={`sim-${m.id}`}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5 shadow-sm"
              >
                <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                  <span className="inline-flex items-center gap-1 font-bold uppercase tracking-wider text-[var(--accent-terracotta)]">
                    <MessageSquare className="h-3 w-3" />
                    {m.channel === "whatsapp" ? "WhatsApp · Parent" : "LeaveEase Push"}
                  </span>
                  <span>now</span>
                </div>
                <p className="mt-1 text-xs font-bold">{m.title}</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
                  {m.message}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

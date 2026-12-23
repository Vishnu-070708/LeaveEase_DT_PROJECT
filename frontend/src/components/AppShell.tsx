import type { ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  Home,
  PlusCircle,
  Inbox,
  LayoutDashboard,
  ShieldCheck,
  Bell,
  MapPin,
  BarChart3,
  LogOut,
  WifiOff,
  RefreshCw,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { useAppStore } from "../store/useAppStore";
import { ThemeToggle } from "./ThemeToggle";

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout, isOffline, queuedRequests } = useAppStore();
  const navigate = useNavigate();

  const { data: notifications = [] } = useQuery({
    queryKey: ["notifications", user?.id],
    queryFn: api.listNotifications,
    enabled: !!user,
  });

  const unreadCount = notifications.filter((n) => !n.read).length;

  const navItems = (() => {
    if (!user) return [];
    if (user.role === "student") {
      return [
        { to: "/student", label: "Home", Icon: Home },
        { to: "/student/new", label: "New", Icon: PlusCircle },
        { to: "/map", label: "Campus", Icon: MapPin },
        { to: "/notifications", label: "Alerts", Icon: Bell, badge: unreadCount },
      ];
    }
    if (user.role === "tutor") {
      return [
        { to: "/approver", label: "Inbox", Icon: Inbox },
        { to: "/map", label: "Campus", Icon: MapPin },
        { to: "/notifications", label: "Alerts", Icon: Bell, badge: unreadCount },
        { to: "/gate", label: "Gate QR", Icon: ShieldCheck },
      ];
    }
    if (user.role === "hod") {
      return [
        { to: "/hod", label: "Dashboard", Icon: LayoutDashboard },
        { to: "/approver", label: "Inbox", Icon: Inbox },
        { to: "/notifications", label: "Alerts", Icon: Bell, badge: unreadCount },
        { to: "/gate", label: "Gate QR", Icon: ShieldCheck },
      ];
    }
    return [
      { to: "/admin", label: "Office", Icon: BarChart3 },
      { to: "/hod", label: "Calendar", Icon: LayoutDashboard },
      { to: "/gate", label: "Gate QR", Icon: ShieldCheck },
      { to: "/notifications", label: "Alerts", Icon: Bell, badge: unreadCount },
    ];
  })();

  const isExactRoot = (to: string) =>
    to === "/student" || to === "/approver" || to === "/hod" || to === "/admin";

  return (
    <div className="min-h-dvh bg-[var(--bg-ivory)] text-[var(--text-charcoal)] md:flex">
      {/* Tablet Collapsed Icon Rail (md) & Desktop Full Sidebar (lg+) */}
      {user && (
        <aside className="hidden md:sticky md:top-0 md:flex md:h-dvh md:w-20 md:shrink-0 md:flex-col md:justify-between md:border-r md:border-[var(--border-subtle)] md:bg-[var(--bg-oat)]/65 md:p-3 lg:w-64 lg:p-5">
          <div>
            <div className="flex items-center justify-center gap-2.5 pb-6 lg:justify-start lg:px-2">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-terracotta)] font-serif-heading text-lg font-bold text-[var(--text-on-accent)] shadow-xs">
                L
              </div>
              <div className="hidden lg:block">
                <p className="font-serif-heading text-lg font-bold leading-none">LeaveEase</p>
                <p className="mt-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                  PSG iTech · CSE
                </p>
              </div>
            </div>

            <nav className="space-y-1.5" aria-label="Main Navigation">
              {navItems.map(({ to, label, Icon, badge }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={isExactRoot(to)}
                  title={label}
                  aria-label={label}
                  className={({ isActive }) =>
                    `touch-target relative flex items-center justify-center rounded-2xl px-3 py-2.5 text-sm font-medium transition lg:justify-between lg:px-3.5 ${
                      isActive
                        ? "bg-[var(--bg-card)] text-[var(--accent-terracotta)] shadow-xs ring-1 ring-[var(--border-subtle)]"
                        : "text-[var(--text-muted)] hover:bg-[var(--bg-card)]/60 hover:text-[var(--text-charcoal)]"
                    }`
                  }
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-5 w-5 shrink-0 lg:h-4 lg:w-4" />
                    <span className="hidden lg:inline">{label}</span>
                  </span>
                  {badge ? (
                    <span className="absolute right-2 top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent-terracotta)] px-1 text-[10px] font-bold text-white lg:static lg:h-5 lg:px-2 lg:text-[11px]">
                      {badge}
                    </span>
                  ) : null}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="space-y-3">
            <div className="flex justify-center lg:justify-start">
              <div className="lg:hidden">
                <ThemeToggle compact />
              </div>
              <div className="hidden lg:block">
                <ThemeToggle />
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--bg-card)] p-2.5 ring-1 ring-[var(--border-subtle)] lg:p-3.5">
              <div className="flex flex-col items-center gap-2 lg:flex-row lg:gap-2.5">
                <div
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                  style={{ backgroundColor: user.avatar_color }}
                >
                  {user.name
                    .split(" ")
                    .map((p) => p[0])
                    .slice(0, 2)
                    .join("")}
                </div>
                <div className="hidden min-w-0 flex-1 lg:block">
                  <p className="truncate text-xs font-semibold">{user.name}</p>
                  <p className="truncate text-[11px] text-[var(--text-muted)] capitalize">
                    {user.role} {user.roll_no ? `· ${user.roll_no}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Sign out"
                  title="Sign out"
                  onClick={() => {
                    logout();
                    navigate("/login");
                  }}
                  className="touch-target inline-flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-oat)]"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </aside>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-8">
        {/* Weak internet / offline banner */}
        {(isOffline || queuedRequests.length > 0) && (
          <div className="flex items-center justify-center gap-2 bg-[var(--accent-amber)] px-4 py-2 text-xs font-semibold text-[#1A1917]">
            {isOffline ? (
              <WifiOff className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" />
            )}
            <span>
              {isOffline
                ? "Offline mode — cached data shown; new requests will sync when connected."
                : `Syncing ${queuedRequests.length} queued request(s)...`}
            </span>
          </div>
        )}

        {/* Mobile Top Bar */}
        {user ? (
          <header className="glass-bar sticky top-0 z-30 flex items-center justify-between border-b px-4 py-2.5 pt-[calc(0.625rem+env(safe-area-inset-top))] md:hidden">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-terracotta)] font-serif-heading text-base font-bold text-[var(--text-on-accent)]">
                L
              </div>
              <div>
                <p className="font-serif-heading text-base font-bold leading-none">LeaveEase</p>
                <p className="text-[11px] font-medium text-[var(--text-muted)]">PSG iTech</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <ThemeToggle compact />
              <button
                type="button"
                aria-label="Notifications"
                onClick={() => navigate("/notifications")}
                className="touch-target relative inline-flex items-center justify-center rounded-full bg-[var(--bg-oat)] ring-1 ring-[var(--border-subtle)]"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent-terracotta)] px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                aria-label="Sign out"
                onClick={() => {
                  logout();
                  navigate("/login");
                }}
                className="touch-target inline-flex items-center justify-center rounded-full bg-[var(--bg-oat)] text-[var(--text-muted)] ring-1 ring-[var(--border-subtle)]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </header>
        ) : (
          <header className="flex justify-end px-4 pt-3 sm:px-6">
            <ThemeToggle />
          </header>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-4 sm:px-6 md:px-8 md:pt-6">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      {user && (
        <nav
          aria-label="Mobile Navigation"
          className="glass-bar fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t px-2 py-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] md:hidden"
        >
          {navItems.map(({ to, label, Icon, badge }) => (
            <NavLink
              key={to}
              to={to}
              end={isExactRoot(to)}
              className={({ isActive }) =>
                `touch-target relative flex flex-col items-center justify-center gap-0.5 rounded-xl px-3 py-1 text-[11px] font-medium transition ${
                  isActive ? "text-[var(--accent-terracotta)]" : "text-[var(--text-muted)]"
                }`
              }
            >
              <Icon className="h-5 w-5" />
              <span>{label}</span>
              {badge ? (
                <span className="absolute right-1.5 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent-terracotta)] px-1 text-[9px] font-bold text-white">
                  {badge}
                </span>
              ) : null}
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  );
}

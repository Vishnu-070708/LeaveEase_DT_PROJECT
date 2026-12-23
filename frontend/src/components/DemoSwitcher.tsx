import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles,
  RotateCcw,
  ShieldCheck,
  ChevronDown,
  UserCheck,
} from "lucide-react";
import { api } from "../api/client";
import { useAppStore } from "../store/useAppStore";
import { ThemeToggle } from "./ThemeToggle";
import type { UserRole } from "../types";

const DEMO_ROLES: { role: UserRole; label: string; sub: string }[] = [
  { role: "student", label: "Student", sub: "Ananya Krishnan" },
  { role: "tutor", label: "Tutor", sub: "Prof. Arun Prakash" },
  { role: "hod", label: "HOD", sub: "Dr. Kavitha Sundaram" },
  { role: "admin", label: "Admin", sub: "Suresh Babu" },
];

export function DemoSwitcher() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const { user, setAuth, addToast } = useAppStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const handleSwitch = async (role: UserRole) => {
    setBusy(true);
    try {
      const res = await api.demoSwitch({ role });
      setAuth(res.access_token, res.user);
      await queryClient.invalidateQueries();
      setOpen(false);
      addToast({
        title: `Switched to ${res.user.name}`,
        description: `Viewing as ${role.toUpperCase()}`,
        variant: "success",
      });
      if (role === "student") navigate("/student");
      else if (role === "tutor") navigate("/approver");
      else if (role === "hod") navigate("/hod");
      else if (role === "admin") navigate("/admin");
    } catch (e) {
      addToast({ title: "Switch failed", description: String(e), variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    setBusy(true);
    try {
      const res = await api.resetDemo();
      const switched = await api.demoSwitch({ role: user?.role || "student" });
      setAuth(switched.access_token, switched.user);
      await queryClient.invalidateQueries();
      setOpen(false);
      addToast({
        title: "Demo data reset",
        description: `Seeded ${res.users} users & ${res.requests} requests`,
        variant: "success",
      });
    } catch (e) {
      addToast({ title: "Reset failed", description: String(e), variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-3 z-40 md:bottom-5 md:right-5">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.95 }}
            style={{ boxShadow: "var(--shadow-float)" }}
            className="mb-2.5 w-72 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Settings & Demo
              </span>
              <ThemeToggle />
            </div>

            <div className="space-y-1.5">
              {DEMO_ROLES.map((item) => {
                const active = user?.role === item.role;
                return (
                  <button
                    key={item.role}
                    type="button"
                    disabled={busy}
                    onClick={() => handleSwitch(item.role)}
                    className={`touch-target flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition ${
                      active
                        ? "bg-[var(--accent-terracotta)] text-[var(--text-on-accent)]"
                        : "bg-[var(--bg-oat)]/80 hover:bg-[var(--bg-oat)]"
                    }`}
                  >
                    <div>
                      <p className="font-semibold">{item.label}</p>
                      <p className={`text-[11px] ${active ? "opacity-85" : "text-[var(--text-muted)]"}`}>
                        {item.sub}
                      </p>
                    </div>
                    {active && <UserCheck className="h-4 w-4" />}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  navigate("/gate");
                }}
                className="touch-target flex w-full items-center gap-2 rounded-xl bg-[var(--bg-oat)]/80 px-3 py-2 text-left text-xs font-semibold hover:bg-[var(--bg-oat)]"
              >
                <ShieldCheck className="h-4 w-4 text-[var(--accent-olive)]" />
                Security Gate Verify
              </button>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleReset}
              className="touch-target mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] py-2 text-xs font-semibold text-[var(--text-muted)] hover:bg-[var(--bg-oat)]"
            >
              <RotateCcw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
              Reset demo data
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        style={{ boxShadow: "var(--shadow-float)" }}
        className="touch-target flex items-center gap-2 rounded-full bg-[var(--text-charcoal)] px-4 py-2.5 text-xs font-semibold text-[var(--bg-ivory)] transition active:scale-95"
      >
        <Sparkles className="h-3.5 w-3.5 text-[var(--accent-terracotta)]" />
        <span>Demo: {user ? user.role.toUpperCase() : "Switch"}</span>
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
    </div>
  );
}

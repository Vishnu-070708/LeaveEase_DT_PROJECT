import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, GraduationCap, ShieldCheck, UserCheck, Users, Building2 } from "lucide-react";
import { api } from "../api/client";
import { useAppStore } from "../store/useAppStore";
import type { UserRole } from "../types";

const QUICK_PERSONAS: {
  role: UserRole;
  title: string;
  name: string;
  desc: string;
  Icon: typeof GraduationCap;
}[] = [
  {
    role: "student",
    title: "Student",
    name: "Ananya Krishnan · 24CSE001",
    desc: "Submit leave in 3 steps & track live",
    Icon: GraduationCap,
  },
  {
    role: "tutor",
    title: "Class Tutor",
    name: "Prof. Arun Prakash",
    desc: "Swipe-to-approve inbox & sign",
    Icon: UserCheck,
  },
  {
    role: "hod",
    title: "HOD · CSE",
    name: "Dr. Kavitha Sundaram",
    desc: "Final sign-off, calendar & delegate",
    Icon: Users,
  },
  {
    role: "admin",
    title: "Admin / Office",
    name: "Suresh Babu",
    desc: "Analytics, routing rules & exports",
    Icon: Building2,
  },
];

export function LoginPage() {
  const [loginMode, setLoginMode] = useState<"student_id" | "email">("student_id");
  const [studentId, setStudentId] = useState("24CSE001");
  const [password, setPassword] = useState("pass123");
  const [email, setEmail] = useState("ananya.1@psgitech.ac.in");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const setAuth = useAppStore((s) => s.setAuth);
  const navigate = useNavigate();

  const redirectByRole = (role: UserRole) => {
    if (role === "student") navigate("/student");
    else if (role === "tutor") navigate("/approver");
    else if (role === "hod") navigate("/hod");
    else navigate("/admin");
  };

  const handleFormLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res =
        loginMode === "student_id"
          ? await api.login({ student_id: studentId, password })
          : await api.login({ email });
      setAuth(res.access_token, res.user);
      redirectByRole(res.user.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in");
    } finally {
      setLoading(false);
    }
  };

  const handleQuickRole = async (role: UserRole) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.demoSwitch({ role });
      setAuth(res.access_token, res.user);
      redirectByRole(res.user.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-3rem)] max-w-md flex-col justify-center py-8">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-6 text-center"
      >
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-terracotta)] font-serif-heading text-2xl font-bold text-[var(--text-on-accent)] shadow-md">
          L
        </div>
        <h1 className="font-serif-heading text-3xl font-bold tracking-tight">LeaveEase</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Paperless leave & permission approval · PSG iTech
        </p>
      </motion.div>

      <div className="surface-card p-5 sm:p-6">
        <p className="mb-3 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          One-Tap Demo Access
        </p>
        <div className="grid grid-cols-1 gap-2.5">
          {QUICK_PERSONAS.map(({ role, title, name, desc, Icon }) => (
            <button
              key={role}
              type="button"
              disabled={loading}
              onClick={() => handleQuickRole(role)}
              className="group flex items-center gap-3.5 rounded-2xl bg-[var(--bg-oat)]/70 p-3.5 text-left transition hover:bg-[var(--bg-oat)] active:scale-[0.99]"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-card)] text-[var(--accent-terracotta)] shadow-sm">
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">{title}</span>
                  <ArrowRight className="h-4 w-4 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5" />
                </div>
                <p className="truncate text-xs font-medium text-[var(--text-charcoal)]/80">{name}</p>
                <p className="truncate text-[11px] text-[var(--text-muted)]">{desc}</p>
              </div>
            </button>
          ))}
        </div>

        <div className="my-5 flex items-center gap-3 text-xs text-[var(--text-muted)]">
          <div className="h-px flex-1 bg-black/10 dark:bg-white/10" />
          <span>or sign in with Student ID / Email</span>
          <div className="h-px flex-1 bg-black/10 dark:bg-white/10" />
        </div>

        <div className="mb-3 grid grid-cols-2 gap-1.5 rounded-xl bg-[var(--bg-oat)] p-1">
          <button
            type="button"
            onClick={() => setLoginMode("student_id")}
            className={`rounded-lg py-1.5 text-xs font-semibold transition ${
              loginMode === "student_id"
                ? "bg-[var(--bg-card)] shadow-xs"
                : "text-[var(--text-muted)]"
            }`}
          >
            Student ID
          </button>
          <button
            type="button"
            onClick={() => setLoginMode("email")}
            className={`rounded-lg py-1.5 text-xs font-semibold transition ${
              loginMode === "email"
                ? "bg-[var(--bg-card)] shadow-xs"
                : "text-[var(--text-muted)]"
            }`}
          >
            College Email
          </button>
        </div>

        <form onSubmit={handleFormLogin} className="space-y-3">
          {loginMode === "student_id" ? (
            <>
              <div>
                <label htmlFor="student-id-input" className="mb-1 block text-xs font-semibold">
                  Student ID (Register No)
                </label>
                <input
                  id="student-id-input"
                  type="text"
                  required
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  placeholder="e.g. 24CSE001"
                  className="w-full rounded-xl bg-[var(--bg-oat)]/60 px-3.5 py-2.5 text-sm font-mono uppercase outline-none ring-1 ring-black/10 focus:ring-2 focus:ring-[var(--accent-terracotta)] dark:ring-white/10"
                />
              </div>
              <div>
                <label htmlFor="password-input" className="mb-1 block text-xs font-semibold">
                  Password
                </label>
                <input
                  id="password-input"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Demo password: pass123"
                  className="w-full rounded-xl bg-[var(--bg-oat)]/60 px-3.5 py-2.5 text-sm outline-none ring-1 ring-black/10 focus:ring-2 focus:ring-[var(--accent-terracotta)] dark:ring-white/10"
                />
              </div>
            </>
          ) : (
            <div>
              <label htmlFor="email-input" className="mb-1 block text-xs font-semibold">
                College Email
              </label>
              <input
                id="email-input"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@psgitech.ac.in"
                className="w-full rounded-xl bg-[var(--bg-oat)]/60 px-3.5 py-2.5 text-sm outline-none ring-1 ring-black/10 focus:ring-2 focus:ring-[var(--accent-terracotta)] dark:ring-white/10"
              />
            </div>
          )}
          {error && <p className="text-xs font-medium text-[var(--accent-clay)]">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[var(--accent-terracotta)] py-2.5 text-sm font-bold text-[var(--text-on-accent)] shadow-sm transition hover:bg-[var(--accent-terracotta-hover)] active:scale-[0.98] disabled:opacity-60"
          >
            {loading ? "Signing in..." : loginMode === "student_id" ? "Sign in with Student ID" : "Continue with Email"}
          </button>
        </form>

        <button
          type="button"
          onClick={() => navigate("/gate")}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--bg-oat)]/50 py-2.5 text-xs font-semibold text-[var(--text-charcoal)] hover:bg-[var(--bg-oat)]"
        >
          <ShieldCheck className="h-4 w-4 text-[var(--accent-olive)]" />
          Open Security Gate QR Verifier
        </button>
      </div>
    </div>
  );
}

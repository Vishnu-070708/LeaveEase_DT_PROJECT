import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  Plus,
  MapPin,
  Phone,
  BellRing,
  ChevronRight,
  RotateCcw,
  FileText,
  Sparkles,
} from "lucide-react";
import { api } from "../api/client";
import { useAppStore } from "../store/useAppStore";
import { AnimatedStepper } from "../components/AnimatedStepper";
import { StatusBadge, UrgentBadge, WaitingBadge } from "../components/StatusBadge";
import { EmptyState } from "../components/EmptyState";
import { formatDateRange, getDurationLabel } from "../utils/format";

export function StudentHomePage() {
  const { user, addToast, setResubmitDraft } = useAppStore();
  const navigate = useNavigate();

  const { data: requests = [], isLoading, refetch } = useQuery({
    queryKey: ["requests", "mine", user?.id],
    queryFn: () => api.listRequests({ scope: "mine" }),
    enabled: !!user,
  });

  const activeRequest = requests.find(
    (r) => r.status === "Pending Tutor" || r.status === "Pending HOD"
  );
  const historyRequests = requests.filter((r) => r.id !== activeRequest?.id);

  const handleNudge = async (id: number) => {
    try {
      await api.nudgeRequest(id);
      await refetch();
      addToast({
        title: "Reminder sent",
        description: "Approver nudged with a phone push alert.",
        variant: "success",
      });
    } catch (e) {
      addToast({ title: "Could not nudge", description: String(e), variant: "error" });
    }
  };

  return (
    <div className="space-y-6">
      {/* Greeting + Primary CTA */}
      <section className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {user?.department} · {user?.year ? `Year ${user.year}` : "Student"} · {user?.roll_no}
          </p>
          <h1 className="heading-1 mt-0.5">Hello, {user?.name.split(" ")[0]}</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Apply for leave or permission in under 2 minutes.
          </p>
        </div>

        <motion.button
          whileTap={{ scale: 0.97 }}
          type="button"
          onClick={() => {
            setResubmitDraft(null);
            navigate("/student/new");
          }}
          className="touch-target flex items-center justify-center gap-2 rounded-2xl bg-[var(--accent-terracotta)] px-5 py-3.5 text-sm font-bold text-[var(--text-on-accent)] shadow-md transition hover:bg-[var(--accent-terracotta-hover)]"
        >
          <Plus className="h-5 w-5" />
          New request
        </motion.button>
      </section>

      {/* Active Request Hero */}
      {isLoading ? (
        <div className="surface-card h-56 animate-pulse p-6" />
      ) : activeRequest ? (
        <motion.section
          layoutId={`request-card-${activeRequest.id}`}
          className="surface-hero p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent-terracotta)]">
                  Active Request · #{activeRequest.id}
                </span>
                {activeRequest.urgent && <UrgentBadge />}
                <WaitingBadge createdAt={activeRequest.created_at} status={activeRequest.status} />
              </div>
              <h2 className="heading-2 mt-1.5">
                {activeRequest.type} ·{" "}
                {formatDateRange(
                  activeRequest.from_datetime,
                  activeRequest.to_datetime,
                  activeRequest.type
                )}
              </h2>
              <p className="mt-1 text-sm text-[var(--text-muted)]">{activeRequest.reason}</p>
            </div>
            <StatusBadge status={activeRequest.status} />
          </div>

          <div className="mt-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-oat)]/60 p-4">
            <AnimatedStepper request={activeRequest} />
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate(`/requests/${activeRequest.id}`)}
              className="touch-target inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-oat)] px-3.5 py-2 text-xs font-semibold hover:opacity-90"
            >
              <FileText className="h-3.5 w-3.5" />
              View details
            </button>
            <button
              type="button"
              onClick={() => handleNudge(activeRequest.id)}
              className="touch-target inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-oat)] px-3.5 py-2 text-xs font-semibold hover:opacity-90"
            >
              <BellRing className="h-3.5 w-3.5 text-[var(--accent-terracotta)]" />
              Nudge approver
            </button>
            <button
              type="button"
              onClick={() => navigate("/map")}
              className="touch-target inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-oat)] px-3.5 py-2 text-xs font-semibold hover:opacity-90"
            >
              <MapPin className="h-3.5 w-3.5 text-[var(--accent-olive)]" />
              Find my approver
            </button>
            {activeRequest.tutor_available === false && activeRequest.tutor_phone && (
              <a
                href={`tel:${activeRequest.tutor_phone}`}
                className="touch-target inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-clay)] px-3.5 py-2 text-xs font-semibold text-white"
              >
                <Phone className="h-3.5 w-3.5" />
                Tutor away · Call {activeRequest.tutor_phone}
              </a>
            )}
          </div>
        </motion.section>
      ) : (
        <EmptyState
          title="No active leave requests"
          description="Need a day off or a few hours of permission? Start a 3-step request anytime."
          action={
            <button
              type="button"
              onClick={() => navigate("/student/new")}
              className="touch-target inline-flex items-center gap-2 rounded-xl bg-[var(--accent-terracotta)] px-4 py-2 text-xs font-semibold text-white"
            >
              <Sparkles className="h-4 w-4" />
              Create first request
            </button>
          }
        />
      )}

      {/* Recent History */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="heading-2">Recent History</h2>
          <span className="text-xs font-medium text-[var(--text-muted)]">
            {historyRequests.length} past request{historyRequests.length === 1 ? "" : "s"}
          </span>
        </div>

        {historyRequests.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">
            Your completed or rejected requests will appear here.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {historyRequests.map((req) => (
              <motion.article
                key={req.id}
                layoutId={`request-card-${req.id}`}
                className="surface-card flex flex-col justify-between p-4 transition hover:-translate-y-0.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[var(--accent-terracotta-ink)]">
                        {req.type}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        · {getDurationLabel(req.from_datetime, req.to_datetime)}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm font-semibold">{req.reason}</p>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      {formatDateRange(req.from_datetime, req.to_datetime, req.type)}
                    </p>
                  </div>
                  <StatusBadge status={req.status} />
                </div>

                {req.status === "Rejected" && (
                  <div className="mt-3 flex items-center justify-between rounded-xl bg-[var(--accent-clay-soft)] px-3 py-2 text-xs">
                    <span className="truncate font-medium text-[var(--accent-clay-ink)]">
                      {req.approvals[req.approvals.length - 1]?.comment || "Rejected"}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setResubmitDraft(req);
                        navigate("/student/new");
                      }}
                      className="ml-2 inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-semibold shadow-xs"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Resubmit
                    </button>
                  </div>
                )}

                <div className="mt-3 flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => navigate(`/requests/${req.id}`)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[var(--text-muted)] hover:bg-[var(--bg-oat)] hover:text-[var(--text-charcoal)]"
                  >
                    <span>Open</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </motion.article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

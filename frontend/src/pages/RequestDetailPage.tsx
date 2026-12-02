import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { ArrowLeft, Download, MapPin, Phone, QrCode, RotateCcw, XCircle } from "lucide-react";
import { api } from "../api/client";
import { useAppStore } from "../store/useAppStore";
import { AnimatedStepper } from "../components/AnimatedStepper";
import { StatusBadge, UrgentBadge, WaitingBadge } from "../components/StatusBadge";
import { formatDateRange } from "../utils/format";
import { downloadSignedPassPdf } from "../utils/pdf";

export function RequestDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, addToast, setResubmitDraft } = useAppStore();

  const { data: req, isLoading } = useQuery({
    queryKey: ["request", id],
    queryFn: () => api.getRequest(Number(id)),
    enabled: !!id,
  });

  if (isLoading || !req) {
    return <div className="surface-card h-64 animate-pulse p-6" />;
  }

  const handleCancel = async () => {
    try {
      await api.cancelRequest(req.id);
      await queryClient.invalidateQueries({ queryKey: ["requests"] });
      await queryClient.invalidateQueries({ queryKey: ["request", id] });
      addToast({ title: "Request cancelled", variant: "default" });
    } catch (e) {
      addToast({ title: "Cancel failed", description: String(e), variant: "error" });
    }
  };

  return (
    <motion.div
      layoutId={`request-card-${req.id}`}
      className="mx-auto max-w-2xl space-y-5"
    >
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-oat)] px-3 py-2 text-xs font-semibold"
      >
        <ArrowLeft className="h-4 w-4" />
        Back
      </button>

      <div className="surface-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent-terracotta)]">
                #{req.id} · {req.type}
              </span>
              {req.urgent && <UrgentBadge />}
              <WaitingBadge createdAt={req.created_at} status={req.status} />
            </div>
            <h1 className="mt-1 font-serif-heading text-2xl font-bold">
              {formatDateRange(req.from_datetime, req.to_datetime, req.type)}
            </h1>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              {req.student_name} ({req.student_roll_no}) · {req.student_department}
            </p>
          </div>
          <StatusBadge status={req.status} />
        </div>

        <div className="surface-oat mt-4 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">Reason</p>
          <p className="mt-1 text-sm">{req.reason}</p>
          {req.voice_note_url && (
            <div className="mt-3">
              <p className="mb-1 text-xs font-semibold text-[var(--text-muted)]">Student voice note</p>
              <audio controls src={req.voice_note_url} className="h-9 w-full" />
            </div>
          )}
        </div>

        <div className="mt-5">
          <h2 className="mb-3 font-serif-heading text-base font-semibold">Live Approval Timeline</h2>
          <AnimatedStepper request={req} />
        </div>

        <div className="mt-5 flex flex-wrap gap-2.5">
          {req.status === "Approved" && (
            <>
              <button
                type="button"
                onClick={() => downloadSignedPassPdf(req)}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-olive)] px-4 py-2.5 text-xs font-semibold text-white"
              >
                <Download className="h-4 w-4" />
                Download Signed PDF
              </button>
              <button
                type="button"
                onClick={() => navigate(`/gate?token=${req.qr_token}`)}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--bg-oat)] px-4 py-2.5 text-xs font-semibold"
              >
                <QrCode className="h-4 w-4 text-[var(--accent-terracotta)]" />
                Verify QR ({req.qr_token})
              </button>
            </>
          )}

          {req.status === "Rejected" && user?.id === req.student_id && (
            <button
              type="button"
              onClick={() => {
                setResubmitDraft(req);
                navigate("/student/new");
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-terracotta)] px-4 py-2.5 text-xs font-semibold text-white"
            >
              <RotateCcw className="h-4 w-4" />
              Edit & Resubmit
            </button>
          )}

          {(req.status === "Pending Tutor" || req.status === "Pending HOD") &&
            user?.id === req.student_id && (
              <button
                type="button"
                onClick={handleCancel}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--bg-oat)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-clay)]"
              >
                <XCircle className="h-4 w-4" />
                Cancel request
              </button>
            )}

          <button
            type="button"
            onClick={() => navigate("/map")}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--bg-oat)] px-4 py-2.5 text-xs font-semibold"
          >
            <MapPin className="h-4 w-4 text-[var(--accent-olive)]" />
            Find approver on campus
          </button>

          {req.tutor_available === false && req.tutor_phone && (
            <a
              href={`tel:${req.tutor_phone}`}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-clay)] px-4 py-2.5 text-xs font-semibold text-white"
            >
              <Phone className="h-4 w-4" />
              Call Tutor ({req.tutor_phone})
            </a>
          )}
        </div>
      </div>
    </motion.div>
  );
}

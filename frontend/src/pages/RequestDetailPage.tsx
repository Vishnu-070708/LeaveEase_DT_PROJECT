import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Award,
  Download,
  Eye,
  FileUp,
  MapPin,
  MessageSquareText,
  Phone,
  QrCode,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { api } from "../api/client";
import { useAppStore } from "../store/useAppStore";
import { AnimatedStepper } from "../components/AnimatedStepper";
import {
  AttendanceChip,
  CertificatePendingBadge,
  EscalatedBadge,
  LowAttendanceBadge,
  ProofDueBadge,
  ProofStatusBadge,
  StatusBadge,
  TypeBadge,
  UrgentBadge,
  WaitingBadge,
} from "../components/StatusBadge";
import { ProofViewer } from "../components/ProofViewer";
import { StudentSummaryModal } from "../components/StudentSummaryModal";
import { NoteModal } from "../components/NoteModal";
import { formatDateRange } from "../utils/format";
import { downloadSignedPassPdf } from "../utils/pdf";

export function RequestDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, addToast, setResubmitDraft } = useAppStore();
  const [viewStudentId, setViewStudentId] = useState<number | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [uploadingCert, setUploadingCert] = useState(false);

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

  const handleOdCertificateUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      addToast({ title: "File too large", description: "Max 5 MB allowed.", variant: "error" });
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      setUploadingCert(true);
      try {
        await api.uploadOdCertificate(req.id, String(reader.result), file.name);
        await queryClient.invalidateQueries({ queryKey: ["requests"] });
        await queryClient.invalidateQueries({ queryKey: ["request", id] });
        addToast({ title: "OD Certificate uploaded!", description: "Status is now Completed.", variant: "success" });
      } catch (err) {
        addToast({ title: "Upload failed", description: String(err), variant: "error" });
      } finally {
        setUploadingCert(false);
      }
    };
    reader.readAsDataURL(file);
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
                #{req.id}
              </span>
              <TypeBadge type={req.type} />
              <AttendanceChip pct={req.attendance_at_submission} />
              {req.low_attendance_flag && <LowAttendanceBadge />}
              {req.od_certificate_late && <CertificatePendingBadge />}
              {req.urgent && <UrgentBadge />}
              <EscalatedBadge escalated={req.escalated_to_delegate} />
              <ProofDueBadge proofDue={req.proof_due} />
              <ProofStatusBadge status={req.proof_status} reason={req.proof_verification_reason} />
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

        {req.type === "OD" && req.od_event_name && (
          <div className="mt-4 rounded-2xl border border-indigo-500/20 bg-indigo-500/10 p-3.5 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-indigo-700 dark:text-indigo-300">
              <Award className="h-4 w-4" />
              <span>On Duty Event Details (Counts as Present)</span>
            </div>
            <p className="mt-1 font-semibold">
              {req.od_event_name} ({req.od_event_type})
            </p>
            <p className="text-[var(--text-muted)]">
              Organiser: {req.od_organiser} · Location: {req.od_location}
            </p>
          </div>
        )}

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

        {/* Proof Preview & Download */}
        <div className="mt-4 space-y-3">
          {(req.type === "Medical" || req.type === "OD") && !req.has_attachment && (
            <p className="text-xs font-bold text-[var(--accent-clay)]">No proof attached</p>
          )}
          {req.has_attachment && (
            <ProofViewer
              requestId={req.id}
              hasAttachment={req.has_attachment}
              attachmentName={req.attachment_name}
              attachmentSize={req.attachment_size}
              attachmentMime={req.attachment_mime}
            />
          )}
          {req.has_od_certificate && (
            <ProofViewer
              requestId={req.id}
              hasAttachment={req.has_od_certificate}
              attachmentName={req.od_certificate_name}
              kind="certificate"
              label="OD Participation Certificate"
            />
          )}
        </div>

        {/* Internal Tutor/HOD Notes (never shown to students) */}
        {user?.role !== "student" && (
          <div className="mt-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--accent-amber-soft)]/55 p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--accent-amber-ink)]">
                Internal Faculty Notes ({req.notes.length})
              </h2>
              <button
                type="button"
                onClick={() => setNoteOpen(true)}
                className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-card)] px-3 py-1.5 text-xs font-semibold shadow-xs"
              >
                <MessageSquareText className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                Add Note
              </button>
            </div>
            {req.notes.length === 0 ? (
              <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                No internal notes yet. Students cannot see notes.
              </p>
            ) : (
              <div className="mt-2 space-y-2">
                {req.notes.map((n) => (
                  <div key={n.id} className="rounded-xl bg-[var(--bg-card)]/80 p-2.5 text-xs">
                    <p className="font-semibold">
                      {n.author_name} ({n.author_role?.toUpperCase()})
                    </p>
                    <p className="mt-0.5">{n.content}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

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

          {(req.status === "Approved" || req.status === "Awaiting certificate") &&
            req.type === "OD" &&
            !req.has_od_certificate &&
            user?.id === req.student_id && (
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--accent-terracotta)] px-4 py-2.5 text-xs font-semibold text-white">
                <FileUp className="h-4 w-4" />
                <span>{uploadingCert ? "Uploading..." : "Upload Participation Certificate"}</span>
                <input
                  type="file"
                  accept=".pdf,image/jpeg,image/png"
                  className="hidden"
                  onChange={handleOdCertificateUpload}
                />
              </label>
            )}

          {req.proof_due && user?.id === req.student_id && (
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--accent-amber)] px-4 py-2.5 text-xs font-bold text-[#1A1917]">
              <FileUp className="h-4 w-4" />
              <span>Upload Delayed Proof (Due)</span>
              <input
                type="file"
                accept=".pdf,image/jpeg,image/png"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = async () => {
                    await api.uploadDelayedProof(req.id, String(reader.result), file.name);
                    await queryClient.invalidateQueries({ queryKey: ["request", id] });
                    await queryClient.invalidateQueries({ queryKey: ["requests"] });
                    addToast({ title: "Proof uploaded!", variant: "success" });
                  };
                  reader.readAsDataURL(file);
                }}
              />
            </label>
          )}

          <button
            type="button"
            onClick={() => setViewStudentId(req.student_id)}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--bg-oat)] px-4 py-2.5 text-xs font-semibold"
          >
            <Eye className="h-4 w-4 text-[var(--accent-terracotta)]" />
            View student
          </button>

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

      <StudentSummaryModal
        studentId={viewStudentId}
        onClose={() => setViewStudentId(null)}
      />

      <NoteModal
        open={noteOpen}
        studentName={req.student_name}
        onClose={() => setNoteOpen(false)}
        onConfirm={async (content) => {
          await api.addNote(req.id, content);
          await queryClient.invalidateQueries({ queryKey: ["request", id] });
          await queryClient.invalidateQueries({ queryKey: ["requests"] });
          addToast({ title: "Note saved", variant: "success" });
          setNoteOpen(false);
        }}
      />
    </motion.div>
  );
}

import { useRef, useState } from "react";
import { motion } from "framer-motion";
import { Mic, Square, X } from "lucide-react";

const REJECT_CHIPS = [
  "Internal assessment scheduled on this date",
  "Attendance below 75% — meet tutor first",
  "Attach medical certificate / prescription",
  "Insufficient reason details",
];

export function RejectModal({
  open,
  studentName,
  onClose,
  onConfirm,
}: {
  open: boolean;
  studentName?: string | null;
  onClose: () => void;
  onConfirm: (comment: string, voiceUrl: string | null) => void;
}) {
  const [comment, setComment] = useState("");
  const [voiceUrl, setVoiceUrl] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);

  if (!open) return null;

  const toggleVoice = async () => {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => {
        const blob = new Blob(chunks, { type: "audio/webm" });
        const reader = new FileReader();
        reader.onloadend = () => setVoiceUrl(String(reader.result));
        reader.readAsDataURL(blob);
        stream.getTracks().forEach((t) => t.stop());
      };
      rec.start();
      recorderRef.current = rec;
      setRecording(true);
    } catch {
      // ignore if mic blocked
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Rejection reason"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, y: 28 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md rounded-t-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:pb-5"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--border-strong)] sm:hidden" />
        <div className="flex items-center justify-between">
          <h3 className="heading-2">
            Reject {studentName ? `${studentName}'s` : ""} request
          </h3>
          <button
            type="button"
            aria-label="Close reject modal"
            onClick={onClose}
            className="touch-target inline-flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-oat)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          A clear reason is mandatory so the student knows what to fix.
        </p>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {REJECT_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => setComment(chip)}
              className={`rounded-full px-3 py-1.5 text-[11px] font-medium transition ${
                comment === chip
                  ? "bg-[var(--accent-clay)] text-white"
                  : "bg-[var(--bg-oat)] hover:opacity-85"
              }`}
            >
              {chip}
            </button>
          ))}
        </div>

        <textarea
          rows={3}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Write reason for rejection..."
          className="mt-3 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-clay)]"
        />

        <div className="mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={toggleVoice}
            className={`touch-target inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
              recording ? "bg-[var(--accent-clay)] text-white" : "bg-[var(--bg-oat)]"
            }`}
          >
            {recording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            {recording ? "Stop voice" : voiceUrl ? "Voice reply ready" : "Voice reply"}
          </button>

          <button
            type="button"
            disabled={!comment.trim()}
            onClick={() => {
              onConfirm(comment.trim(), voiceUrl);
              setComment("");
              setVoiceUrl(null);
            }}
            className="touch-target rounded-xl bg-[var(--accent-clay)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            Confirm Rejection
          </button>
        </div>
      </motion.div>
    </div>
  );
}

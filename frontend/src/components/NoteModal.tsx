import { useState } from "react";
import { MessageSquareText, X } from "lucide-react";

export function NoteModal({
  open,
  studentName,
  onClose,
  onConfirm,
}: {
  open: boolean;
  studentName?: string | null;
  onClose: () => void;
  onConfirm: (content: string) => Promise<void> | void;
}) {
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    setSaving(true);
    try {
      await onConfirm(content.trim());
      setContent("");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-t-3xl bg-[var(--bg-card)] p-5 shadow-2xl sm:rounded-3xl sm:p-6"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageSquareText className="h-5 w-5 text-[var(--accent-amber)]" />
            <h2 className="font-serif-heading text-lg font-bold">
              Internal Note {studentName ? `· ${studentName}` : ""}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="touch-target inline-flex items-center justify-center rounded-xl bg-[var(--bg-oat)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Visible to Tutor and HOD only. Students cannot see this note.
        </p>

        <textarea
          rows={3}
          required
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Write your opinion or recommendation for the HOD..."
          className="mt-3 w-full rounded-2xl bg-[var(--bg-oat)]/60 p-3 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-terracotta)]"
        />

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="touch-target rounded-xl bg-[var(--bg-oat)] px-4 py-2 text-xs font-semibold"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || !content.trim()}
            className="touch-target rounded-xl bg-[var(--accent-terracotta)] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Note"}
          </button>
        </div>
      </form>
    </div>
  );
}

import { useEffect, useState } from "react";
import { Download, FileText, Paperclip } from "lucide-react";
import { api } from "../api/client";

function formatBytes(bytes?: number | null): string {
  if (!bytes) return "Unknown size";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ProofViewer({
  requestId,
  hasAttachment,
  attachmentName,
  attachmentSize,
  attachmentMime,
  kind = "proof",
  label = "Attached Proof",
}: {
  requestId: number;
  hasAttachment: boolean;
  attachmentName?: string | null;
  attachmentSize?: number | null;
  attachmentMime?: string | null;
  kind?: "proof" | "certificate";
  label?: string;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!hasAttachment) {
      setBlobUrl(null);
      return;
    }
    let active = true;
    let objectUrl: string | null = null;
    setLoading(true);
    setError(null);

    api
      .fetchAttachmentBlob(requestId, kind, false)
      .then(({ url }) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        objectUrl = url;
        setBlobUrl(url);
      })
      .catch(() => {
        if (active) setError("Could not load preview.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [requestId, hasAttachment, kind]);

  const handleDownload = async () => {
    try {
      const { url } = await api.fetchAttachmentBlob(requestId, kind, true);
      const a = document.createElement("a");
      a.href = url;
      a.download = attachmentName || `${kind}_${requestId}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("Download failed.");
    }
  };

  if (!hasAttachment) return null;

  const isPdf =
    attachmentMime?.includes("pdf") ||
    attachmentName?.toLowerCase().endsWith(".pdf");

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-oat)]/55 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Paperclip className="h-4 w-4 shrink-0 text-[var(--accent-terracotta)]" />
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              {label}
            </p>
            <p className="truncate text-xs font-semibold">
              {attachmentName || "attachment"}{" "}
              <span className="font-normal text-[var(--text-muted)]">
                ({formatBytes(attachmentSize)})
              </span>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleDownload}
          className="touch-target inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-card)] px-3 py-1.5 text-xs font-semibold shadow-xs ring-1 ring-[var(--border-subtle)] hover:bg-[var(--bg-oat)]"
        >
          <Download className="h-3.5 w-3.5 text-[var(--accent-terracotta)]" />
          Download
        </button>
      </div>

      {loading && (
        <div className="h-32 animate-pulse rounded-xl bg-[var(--bg-card)]" />
      )}
      {error && (
        <p className="text-xs font-medium text-[var(--accent-clay)]">{error}</p>
      )}
      {!loading && !error && blobUrl && (
        isPdf ? (
          <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
            <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-muted)]">
              <FileText className="h-3.5 w-3.5" />
              <span>PDF Document Preview</span>
            </div>
            <iframe
              src={blobUrl}
              title={attachmentName || "PDF Proof"}
              className="h-64 w-full"
            />
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2">
            <img
              src={blobUrl}
              alt={attachmentName || "Proof attachment"}
              className="mx-auto max-h-64 rounded-lg object-contain"
            />
          </div>
        )
      )}
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import SignatureCanvas from "react-signature-canvas";
import { motion } from "framer-motion";
import { Check, Eraser, X } from "lucide-react";

export function SignaturePadModal({
  open,
  title,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  onConfirm: (signatureDataUrl: string | null) => void;
}) {
  const sigRef = useRef<SignatureCanvas | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [canvasWidth, setCanvasWidth] = useState(360);

  useEffect(() => {
    if (!open || !boxRef.current) return;
    const updateWidth = () => {
      if (boxRef.current) setCanvasWidth(Math.max(260, boxRef.current.clientWidth));
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(boxRef.current);
    return () => ro.disconnect();
  }, [open]);

  if (!open) return null;

  const isDark = document.documentElement.classList.contains("dark");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, y: 28 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md rounded-t-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:pb-5"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--border-strong)] sm:hidden" />
        <div className="flex items-center justify-between">
          <h3 className="heading-2">{title}</h3>
          <button
            type="button"
            aria-label="Close signature modal"
            onClick={onClose}
            className="touch-target inline-flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-oat)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Sign below (optional) or approve immediately in one tap.
        </p>

        <div
          ref={boxRef}
          className="mt-3 overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)]"
        >
          <SignatureCanvas
            ref={sigRef}
            penColor={isDark ? "#F3EFE8" : "#2B2926"}
            canvasProps={{
              width: canvasWidth,
              height: 144,
              className: "h-36 w-full touch-none",
            }}
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => sigRef.current?.clear()}
            className="touch-target inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-oat)] px-3.5 py-2 text-xs font-semibold"
          >
            <Eraser className="h-3.5 w-3.5" />
            Clear
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onConfirm(null)}
              className="touch-target rounded-xl bg-[var(--bg-oat)] px-3.5 py-2 text-xs font-semibold"
            >
              Skip & Approve
            </button>
            <button
              type="button"
              onClick={() => {
                const isEmpty = sigRef.current?.isEmpty();
                const data = isEmpty ? null : sigRef.current?.toDataURL("image/png") || null;
                onConfirm(data);
              }}
              className="touch-target inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-olive)] px-4 py-2 text-xs font-semibold text-white"
            >
              <Check className="h-3.5 w-3.5" />
              Sign & Approve
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

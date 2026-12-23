import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import QRCode from "qrcode";
import { AlertTriangle, CheckCircle2, QrCode, Search, ShieldX } from "lucide-react";
import { api } from "../api/client";
import type { GateVerification } from "../types";
import { formatDateTime } from "../utils/format";

export function SecurityGatePage() {
  const [searchParams] = useSearchParams();
  const initialToken = searchParams.get("token") || "";
  const [tokenInput, setTokenInput] = useState(initialToken);
  const [result, setResult] = useState<GateVerification | null>(null);
  const [qrImg, setQrImg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const { data: sampleRequests = [] } = useQuery({
    queryKey: ["gate-samples"],
    queryFn: () => api.listRequests({ scope: "all" }),
    retry: false,
  });

  const sampleTokens = sampleRequests.filter((r) => r.qr_token).slice(0, 4);

  const runVerify = async (tokenToCheck: string) => {
    if (!tokenToCheck.trim()) return;
    setLoading(true);
    try {
      const res = await api.verifyQr(tokenToCheck.trim());
      setResult(res);
      const dataUrl = await QRCode.toDataURL(res.qr_token, {
        width: 160,
        margin: 2,
        color: { dark: "#1A1917", light: "#FFFFFF" },
      });
      setQrImg(dataUrl);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialToken) {
      runVerify(initialToken);
    }
  }, [initialToken]);

  const verdictStyle =
    result?.verdict === "Valid"
      ? "bg-[var(--accent-olive-soft)] text-[var(--accent-olive-ink)] ring-1 ring-[var(--accent-olive)]/30"
      : result?.verdict === "Expired"
      ? "bg-[var(--accent-amber-soft)] text-[var(--accent-amber-ink)] ring-1 ring-[var(--accent-amber)]/30"
      : "bg-[var(--accent-clay-soft)] text-[var(--accent-clay-ink)] ring-1 ring-[var(--accent-clay)]/30";

  return (
    <div className="mx-auto max-w-lg space-y-5 py-2">
      <div className="text-center">
        <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--bg-oat)] text-[var(--accent-terracotta)] ring-1 ring-[var(--border-subtle)]">
          <QrCode className="h-6 w-6" />
        </div>
        <h1 className="heading-1">Security Gate Verify</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Scan or enter a student&apos;s LeaveEase QR pass token.
        </p>
      </div>

      <div className="surface-card p-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runVerify(tokenInput);
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            aria-label="QR Pass Token"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            placeholder="e.g. LE-PSG-ABC123"
            className="touch-target flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm font-mono uppercase outline-none focus:ring-2 focus:ring-[var(--accent-terracotta)]"
          />
          <button
            type="submit"
            disabled={loading}
            className="touch-target inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-terracotta)] px-4 py-2.5 text-sm font-bold text-[var(--text-on-accent)]"
          >
            <Search className="h-4 w-4" />
            Verify
          </button>
        </form>

        {sampleTokens.length > 0 && (
          <div className="mt-3">
            <p className="mb-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
              Quick demo QR tokens:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {sampleTokens.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    if (r.qr_token) {
                      setTokenInput(r.qr_token);
                      runVerify(r.qr_token);
                    }
                  }}
                  className="rounded-lg bg-[var(--bg-oat)] px-2.5 py-1.5 text-[11px] font-mono font-semibold hover:opacity-85"
                >
                  {r.qr_token} ({r.status})
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setTokenInput("LE-PSG-INVALID99");
                  runVerify("LE-PSG-INVALID99");
                }}
                className="rounded-lg bg-[var(--bg-oat)] px-2.5 py-1.5 text-[11px] font-mono font-semibold hover:opacity-85"
              >
                INVALID-TEST
              </button>
            </div>
          </div>
        )}
      </div>

      {result && (
        <div className={`rounded-3xl p-6 text-center shadow-md ${verdictStyle}`}>
          <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--bg-card)]/80">
            {result.verdict === "Valid" ? (
              <CheckCircle2 className="h-8 w-8" />
            ) : result.verdict === "Expired" ? (
              <AlertTriangle className="h-8 w-8" />
            ) : (
              <ShieldX className="h-8 w-8" />
            )}
          </div>
          <h2 className="font-serif-heading text-3xl font-bold">{result.verdict}</h2>
          <p className="mt-1 text-sm font-medium">{result.reason}</p>

          {qrImg && (
            <div className="mx-auto mt-4 inline-block rounded-2xl bg-white p-2.5 shadow-xs">
              <img src={qrImg} alt={`QR code for ${result.qr_token}`} className="h-28 w-28" />
            </div>
          )}

          {result.student_name && (
            <div className="mt-4 flex items-center gap-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 text-left text-xs text-[var(--text-charcoal)]">
              {result.student_profile_photo && (
                <img
                  src={result.student_profile_photo}
                  alt={result.student_name}
                  className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-[var(--border-subtle)]"
                />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">{result.student_name}</p>
                <p className="font-mono text-xs font-semibold text-[var(--accent-terracotta)]">
                  Student ID: {result.roll_no}
                </p>
                <p className="mt-0.5 text-[var(--text-muted)]">
                  {result.type} · {result.department}
                </p>
                {result.from_datetime && result.to_datetime && (
                  <p className="mt-1 font-medium">
                    {result.type === "Permission" ? "Time Window: " : "Dates: "}
                    {formatDateTime(result.from_datetime)} → {formatDateTime(result.to_datetime)}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

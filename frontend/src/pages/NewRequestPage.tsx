import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  Calendar,
  Check,
  Clock,
  FileUp,
  Mic,
  Square,
  Stethoscope,
  Zap,
} from "lucide-react";
import { api, ApiError } from "../api/client";
import { useAppStore } from "../store/useAppStore";
import type { OdEventType, RequestType } from "../types";

const REASON_CHIPS: Record<RequestType, string[]> = {
  Leave: [
    "Family function at hometown",
    "Attending sister's wedding",
    "Urgent family matter",
  ],
  Permission: [
    "Passport / bank documentation",
    "Dental / eye checkup",
    "Department workshop",
    "Hostel / bus pass renewal",
  ],
  Medical: [
    "High fever and doctor advised rest",
    "Viral fever & cold",
    "Follow-up hospital checkup",
    "Food poisoning / rest",
  ],
  OD: [
    "Representing PSG iTech at hackathon",
    "Inter-college technical symposium",
    "University sports tournament",
    "National workshop / competition",
  ],
  Emergency: [
    "Sudden family medical emergency",
    "Urgent personal safety/health issue",
    "Immediate travel home required",
  ],
};

const OD_EVENT_TYPES: OdEventType[] = [
  "Hackathon",
  "Sports",
  "Workshop",
  "Competition",
  "Other",
];

const MAX_PROOF_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
]);

function toLocalDateInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function NewRequestPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, resubmitDraft, setResubmitDraft, isOffline, enqueueRequest, addToast } = useAppStore();

  const tomorrow = new Date(Date.now() + 86400000);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [reqType, setReqType] = useState<RequestType>(resubmitDraft?.type || "Leave");
  const [fromDate, setFromDate] = useState(
    resubmitDraft ? toLocalDateInput(new Date(resubmitDraft.from_datetime)) : toLocalDateInput(tomorrow)
  );
  const [toDate, setToDate] = useState(
    resubmitDraft ? toLocalDateInput(new Date(resubmitDraft.to_datetime)) : toLocalDateInput(tomorrow)
  );
  const [fromTime, setFromTime] = useState("09:00");
  const [toTime, setToTime] = useState(reqType === "Permission" ? "12:00" : "17:00");
  const [reason, setReason] = useState(resubmitDraft?.reason || "");
  const [urgent, setUrgent] = useState(resubmitDraft?.urgent || false);
  const [attachment, setAttachment] = useState<string | null>(null);
  const [attachmentName, setAttachmentName] = useState<string | null>(
    resubmitDraft?.attachment_name || null
  );
  const [fileError, setFileError] = useState<string | null>(null);
  const [odEventName, setOdEventName] = useState(resubmitDraft?.od_event_name || "");
  const [odOrganiser, setOdOrganiser] = useState(resubmitDraft?.od_organiser || "");
  const [odEventType, setOdEventType] = useState<OdEventType>(
    resubmitDraft?.od_event_type || "Hackathon"
  );
  const [odLocation, setOdLocation] = useState(resubmitDraft?.od_location || "");
  const [balanceExceedNote, setBalanceExceedNote] = useState("");
  const [showLowAttModal, setShowLowAttModal] = useState(false);
  const [voiceUrl, setVoiceUrl] = useState<string | null>(resubmitDraft?.voice_note_url || null);
  const [recording, setRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: rules = [] } = useQuery({
    queryKey: ["routing-rules"],
    queryFn: api.getRoutingRules,
  });

  const { data: calendarEvents = [] } = useQuery({
    queryKey: ["calendar-events"],
    queryFn: api.listCalendarEvents,
  });

  const { data: balance } = useQuery({
    queryKey: ["student-balance", user?.id],
    queryFn: () => api.getStudentBalance(user!.id),
    enabled: !!user,
  });

  useEffect(() => {
    if (reqType === "Permission") {
      setToDate(fromDate);
      setFromTime("14:00");
      setToTime("16:00");
    } else if (reqType === "Emergency") {
      const todayStr = toLocalDateInput(new Date());
      setFromDate(todayStr);
      setToDate(todayStr);
      setFromTime("14:00");
      setToTime("18:00");
      setUrgent(true);
    } else {
      setToTime("17:00");
    }
  }, [reqType, fromDate]);

  const parseSafeDate = (dateStr: string, timeStr: string): Date | null => {
    if (!dateStr || !timeStr) return null;
    const d = new Date(`${dateStr}T${timeStr}:00`);
    return Number.isNaN(d.getTime()) ? null : d;
  };

  const fromDateObj = parseSafeDate(fromDate, fromTime);
  const toDateObj = parseSafeDate(toDate, toTime);
  const datesValid = !!fromDateObj && !!toDateObj && toDateObj > fromDateObj;
  const fromIso = fromDateObj ? fromDateObj.toISOString() : new Date().toISOString();
  const toIso = toDateObj ? toDateObj.toISOString() : new Date().toISOString();
  const durationHours =
    fromDateObj && toDateObj
      ? Math.max(1, (toDateObj.getTime() - fromDateObj.getTime()) / 3600000)
      : 1;

  const activeRule = rules.find((r) => r.request_type === reqType);
  const requiresHod = activeRule
    ? activeRule.requires_hod || durationHours > activeRule.hod_threshold_hours
    : reqType !== "Permission" || durationHours > 4;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const extOk = /\.(pdf|jpe?g|png)$/i.test(file.name);
    if (!ALLOWED_MIME_TYPES.has(file.type) && !extOk) {
      setFileError("Only PDF, JPG, or PNG files are allowed.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_PROOF_BYTES) {
      setFileError("File must be 5 MB or smaller.");
      e.target.value = "";
      return;
    }
    setAttachmentName(file.name);
    const reader = new FileReader();
    reader.onload = () => setAttachment(String(reader.result));
    reader.readAsDataURL(file);
  };

  const proofRequired = reqType === "Medical" || reqType === "OD";
  const missingProofMsg =
    reqType === "Medical" && !attachment
      ? "Medical leave needs a medical certificate."
      : reqType === "OD" && !attachment
      ? "OD needs an invitation or permission letter."
      : null;

  const odFieldsMissing =
    reqType === "OD" &&
    (!odEventName.trim() || !odOrganiser.trim() || !odLocation.trim());

  const selectedEvents = calendarEvents.filter(
    (ev) => fromDate && toDate && ev.event_date >= fromDate && ev.event_date <= toDate
  );
  const examConflicts = selectedEvents.filter((ev) => ev.event_type === "exam");
  const holidayMatches = selectedEvents.filter((ev) => ev.event_type === "holiday");
  const examBlocked = examConflicts.length > 0 && reqType !== "Medical";

  const holidayDateSet = new Set(
    calendarEvents.filter((e) => e.event_type === "holiday").map((e) => e.event_date)
  );
  const requestedDays = (() => {
    if (!datesValid || !fromDateObj || !toDateObj) return 0;
    if (reqType === "Permission") return holidayDateSet.has(fromDate) ? 0 : Math.min(1, durationHours / 8);
    let count = 0;
    const cur = new Date(fromDate + "T00:00:00");
    const end = new Date(toDate + "T00:00:00");
    while (cur <= end) {
      if (!holidayDateSet.has(toLocalDateInput(cur))) count += 1;
      cur.setDate(cur.getDate() + 1);
    }
    return count;
  })();

  const exceedsBalance =
    reqType !== "OD" &&
    !!balance &&
    balance.used_days + requestedDays > balance.limit_days;

  const toggleVoiceRecording = async () => {
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => chunks.push(ev.data);
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: "audio/webm" });
        const reader = new FileReader();
        reader.onloadend = () => setVoiceUrl(String(reader.result));
        reader.readAsDataURL(blob);
        stream.getTracks().forEach((t) => t.stop());
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setRecording(true);
    } catch {
      addToast({
        title: "Microphone unavailable",
        description: "You can type your reason or pick a quick chip instead.",
        variant: "warning",
      });
    }
  };

  const executeSubmit = async (lowAttAck: boolean) => {
    setError(null);
    const payload = {
      type: reqType,
      reason: reason.trim(),
      from_datetime: fromIso,
      to_datetime: toIso,
      urgent,
      attachment,
      attachment_name: attachmentName,
      voice_note_url: voiceUrl,
      low_attendance_acknowledged: lowAttAck,
      od_event_name: reqType === "OD" ? odEventName.trim() : null,
      od_organiser: reqType === "OD" ? odOrganiser.trim() : null,
      od_event_type: reqType === "OD" ? odEventType : null,
      od_location: reqType === "OD" ? odLocation.trim() : null,
      balance_exceed_note: exceedsBalance ? balanceExceedNote.trim() : null,
    };

    if (isOffline) {
      enqueueRequest(payload);
      setResubmitDraft(null);
      addToast({
        title: "Saved offline",
        description: "Your request will sync automatically when internet returns.",
        variant: "warning",
      });
      navigate("/student");
      return;
    }

    setSubmitting(true);
    try {
      await api.createRequest(payload);
      setResubmitDraft(null);
      await queryClient.invalidateQueries({ queryKey: ["requests"] });
      addToast({
        title: "Request submitted!",
        description: requiresHod ? "Sent to Tutor · HOD next" : "Sent to Tutor for fast sign-off",
        variant: "success",
      });
      navigate("/student");
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Could not submit request";
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async () => {
    if (missingProofMsg) {
      setError(missingProofMsg);
      return;
    }
    const att = user?.attendance_pct ?? 85;
    if (reqType !== "OD" && att < 75) {
      setShowLowAttModal(true);
      return;
    }
    await executeSubmit(false);
  };

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => (step === 1 ? navigate(-1) : setStep((s) => (s - 1) as 1 | 2))}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-oat)] px-3 py-2 text-xs font-semibold"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
        <div className="flex items-center gap-1.5">
          {[1, 2, 3].map((n) => (
            <span
              key={n}
              className={`h-2 rounded-full transition-all ${
                step === n
                  ? "w-7 bg-[var(--accent-terracotta)]"
                  : step > n
                  ? "w-2 bg-[var(--accent-olive)]"
                  : "w-2 bg-[var(--bg-oat)]"
              }`}
            />
          ))}
        </div>
        <span className="text-xs font-semibold text-[var(--text-muted)]">Step {step} of 3</span>
      </div>

      {resubmitDraft && (
        <div className="rounded-2xl bg-[var(--accent-amber-soft)] px-4 py-2.5 text-xs font-medium text-[var(--accent-amber-ink)] ring-1 ring-inset ring-current/15">
          Prefilled from rejected request #{resubmitDraft.id} — adjust dates or details and submit.
        </div>
      )}

      <div className="surface-card overflow-hidden p-5 sm:p-6">
        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div
              key="step1"
              initial={{ opacity: 0, x: 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -18 }}
              className="space-y-5"
            >
              <div>
                <h1 className="font-serif-heading text-2xl font-bold">What do you need?</h1>
                <p className="text-sm text-[var(--text-muted)]">Pick the pass type and dates.</p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                {(
                  [
                    { type: "Leave" as const, Icon: Calendar, sub: "1+ days" },
                    { type: "Permission" as const, Icon: Clock, sub: "Mid-day" },
                    { type: "Medical" as const, Icon: Stethoscope, sub: "Proof req." },
                    { type: "OD" as const, Icon: Award, sub: "On Duty" },
                    { type: "Emergency" as const, Icon: Zap, sub: "Fast lane" },
                  ]
                ).map(({ type, Icon, sub }) => {
                  const active = reqType === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setReqType(type)}
                      className={`flex flex-col items-center rounded-2xl p-3.5 text-center transition ${
                        active
                          ? "bg-[var(--accent-terracotta)] text-white shadow-md"
                          : "bg-[var(--bg-oat)]/70 hover:bg-[var(--bg-oat)]"
                      }`}
                    >
                      <Icon className="mb-1.5 h-5 w-5" />
                      <span className="text-xs font-bold">{type}</span>
                      <span className={`text-[10px] ${active ? "text-white/85" : "text-[var(--text-muted)]"}`}>
                        {sub}
                      </span>
                    </button>
                  );
                })}
              </div>

              {reqType === "Emergency" && (
                <div className="rounded-2xl bg-[var(--accent-clay-soft)] p-3.5 text-xs font-semibold text-[var(--accent-clay-ink)]">
                  Emergency Fast Lane: Goes directly to HOD with a priority alert. Proof can be uploaded within 24 hours (&ldquo;Proof due&rdquo;).
                </div>
              )}

              {reqType === "OD" && (
                <div className="space-y-3 rounded-2xl border border-indigo-500/20 bg-indigo-500/10 p-3.5">
                  <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                    On Duty counts as present — it will not reduce attendance or leave balance.
                  </p>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="od-event-name" className="mb-1 block text-xs font-semibold">
                        Event Name *
                      </label>
                      <input
                        id="od-event-name"
                        type="text"
                        value={odEventName}
                        onChange={(e) => setOdEventName(e.target.value)}
                        placeholder="e.g. Smart India Hackathon"
                        className="w-full rounded-xl bg-[var(--bg-card)] px-3 py-2 text-sm ring-1 ring-[var(--border-subtle)]"
                      />
                    </div>
                    <div>
                      <label htmlFor="od-organiser" className="mb-1 block text-xs font-semibold">
                        Organiser / College *
                      </label>
                      <input
                        id="od-organiser"
                        type="text"
                        value={odOrganiser}
                        onChange={(e) => setOdOrganiser(e.target.value)}
                        placeholder="e.g. NIT Trichy"
                        className="w-full rounded-xl bg-[var(--bg-card)] px-3 py-2 text-sm ring-1 ring-[var(--border-subtle)]"
                      />
                    </div>
                    <div>
                      <label htmlFor="od-event-type" className="mb-1 block text-xs font-semibold">
                        Event Type *
                      </label>
                      <select
                        id="od-event-type"
                        value={odEventType}
                        onChange={(e) => setOdEventType(e.target.value as OdEventType)}
                        className="w-full rounded-xl bg-[var(--bg-card)] px-3 py-2 text-sm ring-1 ring-[var(--border-subtle)]"
                      >
                        {OD_EVENT_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="od-location" className="mb-1 block text-xs font-semibold">
                        Location *
                      </label>
                      <input
                        id="od-location"
                        type="text"
                        value={odLocation}
                        onChange={(e) => setOdLocation(e.target.value)}
                        placeholder="e.g. Coimbatore"
                        className="w-full rounded-xl bg-[var(--bg-card)] px-3 py-2 text-sm ring-1 ring-[var(--border-subtle)]"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="from-date" className="mb-1 block text-xs font-semibold">
                    From Date
                  </label>
                  <input
                    id="from-date"
                    type="date"
                    value={fromDate}
                    onChange={(e) => {
                      setFromDate(e.target.value);
                      if (e.target.value > toDate) setToDate(e.target.value);
                    }}
                    className="w-full rounded-xl bg-[var(--bg-oat)]/60 px-3 py-2.5 text-sm"
                  />
                </div>
                {reqType !== "Permission" ? (
                  <div>
                    <label htmlFor="to-date" className="mb-1 block text-xs font-semibold">
                      To Date
                    </label>
                    <input
                      id="to-date"
                      type="date"
                      min={fromDate}
                      value={toDate}
                      onChange={(e) => setToDate(e.target.value)}
                      className="w-full rounded-xl bg-[var(--bg-oat)]/60 px-3 py-2.5 text-sm"
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label htmlFor="from-time" className="mb-1 block text-xs font-semibold">
                        From
                      </label>
                      <input
                        id="from-time"
                        type="time"
                        value={fromTime}
                        onChange={(e) => setFromTime(e.target.value)}
                        className="w-full rounded-xl bg-[var(--bg-oat)]/60 px-2.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="to-time" className="mb-1 block text-xs font-semibold">
                        To
                      </label>
                      <input
                        id="to-time"
                        type="time"
                        value={toTime}
                        onChange={(e) => setToTime(e.target.value)}
                        className="w-full rounded-xl bg-[var(--bg-oat)]/60 px-2.5 py-2.5 text-sm"
                      />
                    </div>
                  </div>
                )}
                {reqType === "Emergency" && (
                <div className="rounded-2xl bg-[var(--accent-clay-soft)] p-3.5 text-xs font-semibold text-[var(--accent-clay-ink)]">
                  Emergency Fast Lane: Goes directly to HOD with a priority alert. Proof can be uploaded within 24 hours (&ldquo;Proof due&rdquo;).
                </div>
              )}

              {reqType === "OD" && (
                  <>
                    <div>
                      <label htmlFor="od-from-time" className="mb-1 block text-xs font-semibold">
                        From Time
                      </label>
                      <input
                        id="od-from-time"
                        type="time"
                        value={fromTime}
                        onChange={(e) => setFromTime(e.target.value)}
                        className="w-full rounded-xl bg-[var(--bg-oat)]/60 px-3 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="od-to-time" className="mb-1 block text-xs font-semibold">
                        To Time
                      </label>
                      <input
                        id="od-to-time"
                        type="time"
                        value={toTime}
                        onChange={(e) => setToTime(e.target.value)}
                        className="w-full rounded-xl bg-[var(--bg-oat)]/60 px-3 py-2.5 text-sm"
                      />
                    </div>
                  </>
                )}
              </div>

              {examBlocked && (
                <div className="rounded-2xl bg-[var(--accent-clay-soft)] p-3 text-xs font-semibold text-[var(--accent-clay-ink)]">
                  Exam day ({examConflicts.map((e) => `${e.title} on ${e.event_date}`).join(", ")}): Leave is blocked unless type is Medical with proof.
                </div>
              )}

              {holidayMatches.length > 0 && (
                <div className="rounded-2xl bg-[var(--accent-olive-soft)] p-3 text-xs font-semibold text-[var(--accent-olive-ink)]">
                  Holiday highlighted ({holidayMatches.map((h) => `${h.title} on ${h.event_date}`).join(", ")}) — not counted as leave days.
                </div>
              )}

              {calendarEvents.length > 0 && (
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  {calendarEvents.slice(0, 6).map((ev) => (
                    <span
                      key={ev.id}
                      className={`rounded-full px-2.5 py-0.5 font-medium ${
                        ev.event_type === "exam"
                          ? "bg-[var(--accent-clay-soft)] text-[var(--accent-clay-ink)]"
                          : "bg-[var(--accent-olive-soft)] text-[var(--accent-olive-ink)]"
                      }`}
                    >
                      {ev.event_date}: {ev.title} ({ev.event_type})
                    </span>
                  ))}
                </div>
              )}

              <button
                type="button"
                disabled={odFieldsMissing || !datesValid || examBlocked}
                onClick={() => setStep(2)}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent-terracotta)] py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-[var(--accent-terracotta-hover)] disabled:opacity-50"
              >
                Next: Reason & Proof
                <ArrowRight className="h-4 w-4" />
              </button>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="step2"
              initial={{ opacity: 0, x: 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -18 }}
              className="space-y-4"
            >
              <div>
                <h1 className="font-serif-heading text-2xl font-bold">Why do you need it?</h1>
                <p className="text-sm text-[var(--text-muted)]">Tap a quick chip or write briefly.</p>
              </div>

              <div className="flex flex-wrap gap-2">
                {REASON_CHIPS[reqType].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setReason(chip)}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                      reason === chip
                        ? "bg-[var(--accent-terracotta)] text-white"
                        : "bg-[var(--bg-oat)] hover:opacity-85"
                    }`}
                  >
                    {chip}
                  </button>
                ))}
              </div>

              <div>
                <label htmlFor="reason-box" className="mb-1 block text-xs font-semibold">
                  Reason
                </label>
                <textarea
                  id="reason-box"
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Write a clear, honest reason for your tutor and HOD..."
                  className="w-full rounded-2xl bg-[var(--bg-oat)]/60 p-3.5 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-terracotta)]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <label
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                    proofRequired && !attachment
                      ? "bg-[var(--accent-clay-soft)] text-[var(--accent-clay-ink)] ring-1 ring-current/25"
                      : "bg-[var(--bg-oat)]"
                  }`}
                >
                  <FileUp className="h-4 w-4 text-[var(--accent-terracotta)]" />
                  <span>
                    {attachmentName
                      ? attachmentName
                      : proofRequired
                      ? "Attach proof (PDF/JPG/PNG, max 5 MB) *"
                      : "Attach proof (optional)"}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,image/jpeg,image/png"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                </label>

                <button
                  type="button"
                  onClick={toggleVoiceRecording}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                    recording
                      ? "bg-[var(--accent-clay)] text-white"
                      : "bg-[var(--bg-oat)]"
                  }`}
                >
                  {recording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                  {recording ? "Stop recording" : voiceUrl ? "Voice note attached" : "Record voice note"}
                </button>
              </div>

              {missingProofMsg && (
                <p className="text-xs font-semibold text-[var(--accent-clay)]">
                  {missingProofMsg}
                </p>
              )}
              {fileError && (
                <p className="text-xs font-semibold text-[var(--accent-clay)]">{fileError}</p>
              )}

              {voiceUrl && (
                <audio controls src={voiceUrl} className="w-full h-9" />
              )}

              <button
                type="button"
                onClick={() => setUrgent((u) => !u)}
                className={`touch-target flex w-full items-center justify-between rounded-2xl p-3.5 text-left transition ${
                  urgent
                    ? "bg-[var(--accent-clay-soft)] text-[var(--accent-clay-ink)] ring-1 ring-current/20"
                    : "bg-[var(--bg-oat)]/60"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Zap className="h-4 w-4" />
                  <div>
                    <p className="text-xs font-bold">Mark as Urgent (1–3 days ahead)</p>
                    <p className="text-[11px] opacity-80">Pins your request to the top of faculty inbox</p>
                  </div>
                </div>
                <span className="rounded-full bg-[var(--bg-card)] px-2.5 py-0.5 text-[11px] font-bold">
                  {urgent ? "ON" : "OFF"}
                </span>
              </button>

              <button
                type="button"
                disabled={reason.trim().length < 3 || !!missingProofMsg}
                onClick={() => setStep(3)}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent-terracotta)] py-3.5 text-sm font-semibold text-white shadow-sm disabled:opacity-50"
              >
                Review & Submit
                <ArrowRight className="h-4 w-4" />
              </button>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="step3"
              initial={{ opacity: 0, x: 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -18 }}
              className="space-y-4"
            >
              <div>
                <h1 className="font-serif-heading text-2xl font-bold">Ready to send?</h1>
                <p className="text-sm text-[var(--text-muted)]">Check details and estimated approval path.</p>
              </div>

              <div className="surface-oat space-y-2.5 p-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Type</span>
                  <span className="font-semibold">
                    {reqType} {urgent ? "· Urgent" : ""}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">When</span>
                  <span className="font-semibold">
                    {fromDate === toDate
                      ? `${fromDate} (${fromTime}–${toTime})`
                      : `${fromDate} to ${toDate}`}
                  </span>
                </div>
                <div>
                  <span className="text-[var(--text-muted)]">Reason</span>
                  <p className="mt-0.5 font-medium">{reason}</p>
                </div>
              </div>

              <div className="rounded-2xl bg-[var(--accent-olive-soft)] p-3.5 text-xs ring-1 ring-inset ring-[var(--accent-olive)]/20">
                <p className="font-bold text-[var(--accent-olive-ink)]">Estimated Approval Path</p>
                <p className="mt-1 text-[var(--text-charcoal)]">
                  {reqType === "Emergency"
                    ? "1. HOD Priority Fast Lane → 2. Digital QR Pass (Proof due within 24h)"
                    : requiresHod
                    ? "1. Class Tutor → 2. HOD Sign-off → 3. Digital QR Pass"
                    : "1. Class Tutor only (short permission) → 2. Digital QR Pass"}
                </p>
              </div>

              {missingProofMsg && (
                <div className="rounded-2xl bg-[var(--accent-clay-soft)] p-3.5 text-xs font-semibold text-[var(--accent-clay-ink)]">
                  {missingProofMsg}
                </div>
              )}

              {error && (
                <div className="rounded-2xl bg-[var(--accent-clay-soft)] p-3.5 text-xs font-semibold text-[var(--accent-clay-ink)]">
                  {error}
                </div>
              )}

              {exceedsBalance && (
                <div className="space-y-2 rounded-2xl bg-[var(--accent-amber-soft)] p-3.5 text-xs">
                  <p className="font-bold text-[var(--accent-amber-ink)]">
                    Leave Balance Warning ({balance?.remaining_days} days remaining, requesting {requestedDays}d)
                  </p>
                  <p className="text-[var(--text-charcoal)]">
                    This request exceeds your semester limit of {balance?.limit_days} days. A note is required to proceed:
                  </p>
                  <textarea
                    rows={2}
                    required
                    value={balanceExceedNote}
                    onChange={(e) => setBalanceExceedNote(e.target.value)}
                    placeholder="Explain why you need extra leave..."
                    className="w-full rounded-xl bg-[var(--bg-card)] p-2.5 text-xs outline-none ring-1 ring-[var(--border-subtle)]"
                  />
                </div>
              )}

              <button
                type="button"
                disabled={submitting || !!missingProofMsg || (exceedsBalance && !balanceExceedNote.trim())}
                onClick={handleSubmit}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent-olive)] py-3.5 text-sm font-semibold text-white shadow-md transition active:scale-[0.98] disabled:opacity-60"
              >
                <Check className="h-4 w-4" />
                {submitting ? "Submitting..." : "Submit Request"}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {showLowAttModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-3xl bg-[var(--bg-card)] p-6 shadow-2xl">
            <div className="flex items-center gap-2.5 text-[var(--accent-clay)]">
              <AlertTriangle className="h-6 w-6 shrink-0" />
              <h2 className="font-serif-heading text-lg font-bold">Low Attendance Warning</h2>
            </div>
            <p className="mt-2 text-sm text-[var(--text-charcoal)]">
              Your attendance is below 75%. Do you want to proceed?
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              If you proceed, this request will be flagged &ldquo;Low attendance&rdquo; for your tutor and HOD.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowLowAttModal(false)}
                className="touch-target rounded-xl bg-[var(--bg-oat)] px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setShowLowAttModal(false);
                  executeSubmit(true);
                }}
                className="touch-target rounded-xl bg-[var(--accent-terracotta)] px-4 py-2 text-xs font-bold text-white"
              >
                Proceed
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

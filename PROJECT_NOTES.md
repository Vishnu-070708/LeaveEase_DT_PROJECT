# LeaveEase · Project Notes

> **LeaveEase** is a mobile-first, paperless leave and permission approval web app for **PSG iTech (CSE)** that replaces handwritten letters and campus queues. Students submit requests in 3 steps, tutors and the HOD review/approve/reject with digital signatures, and approved students receive a signed PDF and QR pass verified at the Security Gate.

---

## 1. Folder Structure

```text
LeaveEase_DT_PROJECT-main/
├── README.md
├── DEMO_SCRIPT.md
├── PROJECT_NOTES.md
├── .gitignore
├── backend/
│   ├── main.py              # FastAPI app, lifespan, all REST & SSE endpoints
│   ├── models.py            # SQLAlchemy ORM models (SQLite)
│   ├── schemas.py           # Pydantic request/response schemas
│   ├── auth.py              # JWT creation/validation & role guards
│   ├── database.py          # SQLite engine & SessionLocal
│   ├── events.py            # In-memory SSE EventBroker
│   ├── seed.py              # Demo data seeder (users, requests, rules, notifications)
│   ├── requirements.txt     # Python dependencies
│   └── leaveease.db         # Auto-created SQLite database
└── frontend/
    ├── index.html
    ├── package.json
    ├── vite.config.ts       # Proxies /api -> http://127.0.0.1:8000
    ├── public/
    │   ├── icon.svg
    │   ├── manifest.webmanifest
    │   └── sw.js
    └── src/
        ├── App.tsx          # Routes, theme sync, offline queue sync, SSE listener
        ├── index.css        # Tailwind v4 + warm ivory/terracotta light & dark tokens
        ├── types/index.ts   # TypeScript interfaces
        ├── api/client.ts    # Typed fetch wrapper with Bearer JWT
        ├── store/useAppStore.ts # Zustand persisted store (auth, theme, offline queue, toasts)
        ├── utils/
        │   ├── format.ts    # Date/time formatting, duration & waiting hours helpers
        │   └── pdf.ts       # jsPDF + QRCode signed pass generator
        ├── components/
        │   ├── AppShell.tsx         # Responsive sidebar (md/lg) + mobile top/bottom bars
        │   ├── AnimatedCounter.tsx
        │   ├── AnimatedStepper.tsx  # Live approval timeline
        │   ├── DemoSwitcher.tsx     # Floating role switcher + theme + demo reset
        │   ├── EmptyState.tsx
        │   ├── NoteModal.tsx        # Tutor/HOD internal note modal
        │   ├── ProofViewer.tsx      # Authenticated image/PDF proof preview & download
        │   ├── RejectModal.tsx      # Mandatory rejection reason + voice note
        │   ├── SignaturePadModal.tsx# Optional canvas signature pad
        │   ├── StatusBadge.tsx      # Status, OD, Attendance, Low-att, Cert-pending, Note, Proof chips
        │   ├── StudentSummaryModal.tsx # "View student" panel with attendance & history
        │   ├── ThemeToggle.tsx
        │   └── ToastContainer.tsx
        └── pages/
            ├── LoginPage.tsx         # One-tap demo personas + email login + Gate link
            ├── StudentHomePage.tsx   # Active request hero + history + nudge/resubmit
            ├── NewRequestPage.tsx    # 3-step request wizard (type/dates, reason/proof/voice, review)
            ├── RequestDetailPage.tsx # Full details, timeline, PDF download, cancel, resubmit
            ├── ApproverInboxPage.tsx # Swipeable/button inbox, availability toggle, 5s Undo
            ├── HodDashboardPage.tsx  # KPIs, 7-day calendar, "I am away" delegate switch
            ├── AdminOfficePage.tsx   # Search/filter table, CSV/PDF export, Recharts, routing rules
            ├── SecurityGatePage.tsx  # Public /gate QR token verifier (Valid/Expired/Not approved)
            ├── NotificationsPage.tsx
            └── CampusMapPage.tsx
```

---

## 2. Tech Stack

- **Backend:** Python, FastAPI, Uvicorn, SQLAlchemy 2.0, SQLite (`leaveease.db`), Pydantic v2, PyJWT (`HS256`, 24h expiry).
- **Frontend:** React 18, TypeScript, Vite 6, Tailwind CSS v4, React Router v7, TanStack React Query v5, Zustand v5 (persisted to `localStorage`), Framer Motion, Lucide React, Recharts, `jspdf`, `qrcode`, `react-signature-canvas`, `canvas-confetti`.
- **Real-time & Offline:** Server-Sent Events (`/api/events`), PWA manifest + service worker (`sw.js`), Zustand offline request queue.

---

## 3. Data Model (`backend/models.py`)

- **`users`**: `id`, `name`, `email` (unique), `roll_no` (Student ID / Register No), `role` (`student` | `tutor` | `hod` | `admin`), `department` (default `CSE`), `year` (1–4), `tutor_id` (FK -> `users.id`), `parent_phone`, `phone`, `office_room`, `is_available`, `avatar_color`, `attendance_pct` (float), `password_hash`, `profile_photo`.
- **`leave_requests`**: `id`, `student_id`, `type` (`Leave` | `Permission` | `Medical` | `OD` | `Emergency`), `reason`, `voice_note_url`, `from_datetime`, `to_datetime`, `urgent`, `attachment` (base64 data URI), `attachment_name`, `attachment_size`, `attachment_mime`, `attendance_at_submission`, `low_attendance_flag`, `balance_exceed_note`, `leave_days`, `proof_status` (`Pending` | `Verified` | `Doubtful`), `proof_verification_reason`, `proof_verified_by`, `proof_verified_at`, `proof_due`, `proof_due_at`, OD fields (`od_event_name`, `od_organiser`, `od_event_type`, `od_location`, `od_certificate`, `od_certificate_name`, `od_certificate_due_at`, `od_certificate_late`), `status` (`Draft`, `Pending Tutor`, `Pending HOD`, `Approved`, `Rejected`, `Cancelled`, `Expired`, `Awaiting certificate`, `Completed`), `current_stage`, `requires_hod`, `qr_token` (unique), `escalated_to_delegate`, `created_at`, `updated_at`.
- **`calendar_events`**: `id`, `title`, `event_date` (`YYYY-MM-DD`), `event_type` (`holiday` | `exam`), `created_at`.
- **`request_notes`**: `id`, `request_id`, `author_id`, `content`, `created_at` (internal Tutor/HOD notes, never exposed to students).
- **`admin_settings`**: `id`, `key` (unique, e.g. `od_certificate_days`), `value`, `updated_at`.
- **`approvals`**: `id`, `request_id`, `stage` (`tutor` | `hod`), `approver_id`, `decision` (`Approved` | `Rejected`), `comment`, `signature_image`, `voice_note_url`, `decided_at`.
- **`notifications`**: `id`, `user_id`, `title`, `message`, `channel` (`in_app` | `push` | `whatsapp` | `sms`), `read`, `request_id`, `created_at`.
- **`delegates`**: `id`, `hod_id`, `delegate_id`, `from_date`, `to_date`, `active`.
- **`audit_log`**: `id`, `actor_id`, `action`, `request_id`, `details`, `timestamp`.
- **`routing_rules`**: `id`, `request_type` (unique), `requires_hod`, `hod_threshold_hours`, `auto_escalate_hours`, `updated_at`.

---

## 4. API Routes (`backend/main.py`)

- **Health & Events:** `GET /api/health`, `GET /api/events` (SSE stream)
- **Auth & Users:** `POST /api/auth/login` (Student ID + password or email), `POST /api/auth/demo-switch`, `GET /api/auth/me`, `GET /api/users`, `POST /api/users/me/availability`, `POST /api/users/me/photo`
- **Requests:** `GET /api/requests` (`scope=auto|mine|inbox|all`, `status`, `type`, `urgent_only`, `low_attendance_only`, `from_date`, `to_date`, `search`), `GET /api/requests/{id}`, `POST /api/requests`, `POST /api/requests/{id}/decision`, `POST /api/requests/bulk-approve`, `POST /api/requests/{id}/undo`, `POST /api/requests/{id}/cancel`, `POST /api/requests/{id}/nudge`, `GET /api/requests/{id}/attachment` (`kind=proof|certificate`, `download=true|false`), `POST /api/requests/{id}/proof`, `POST /api/requests/{id}/od-certificate`, `POST /api/requests/{id}/notes`, `POST /api/requests/{id}/verify-proof`
- **Students:** `GET /api/students/{id}/summary`, `GET /api/students/{id}/balance`
- **Security Gate (Public):** `GET /api/verify/{qr_token}`
- **Notifications:** `GET /api/notifications`, `POST /api/notifications/{id}/read`, `POST /api/notifications/read-all`
- **Delegates:** `GET /api/delegates`, `POST /api/delegates`, `DELETE /api/delegates/{id}`
- **Admin & Analytics:** `GET /api/routing-rules`, `PUT /api/routing-rules/{request_type}`, `GET /api/settings`, `PUT /api/settings/{key}`, `GET /api/calendar-events`, `POST /api/calendar-events`, `DELETE /api/calendar-events/{id}`, `GET /api/analytics`, `GET /api/audit-log` (filtered, immutable), `POST /api/demo/reset`

---

## 5. Roles & Business Rules

- **Roles:**
  - `student`: Submits requests, views own requests, nudges, cancels pending requests, downloads signed PDF & QR.
  - `tutor`: Reviews `Pending Tutor` requests for assigned students (`tutor_id`), toggles availability, acts as HOD delegate if active.
  - `hod`: Reviews `Pending HOD` requests, views 7-day calendar & KPIs, sets "I am away" delegate.
  - `admin`: Views all requests, analytics, exports CSV/PDF, configures routing rules.
  - Public `/gate`: Anyone can verify a `qr_token` without login.
- **Key Business Rules:**
  1. `to_datetime` must be after `from_datetime`.
  2. Overlapping `Pending Tutor`, `Pending HOD`, or `Approved` requests for the same student return `409 Conflict`.
  3. Routing: `Leave` and `Medical` require HOD; `Permission` <= `hod_threshold_hours` (default 4h) is Tutor-only unless `requires_hod` is enabled.
  4. Students cannot approve/reject their own requests; rejection requires a non-empty `comment`.
  5. Final approval generates `qr_token` (`LE-PSG-...`) and triggers simulated WhatsApp parent notification.
  6. Approvers can undo their last decision (`POST /api/requests/{id}/undo`).
  7. **Mandatory Proof (Phase 1):** `Medical` and `OD` require PDF/JPG/PNG proof <= 5 MB; Approve is disabled and blocked on backend if proof is missing.
  8. **OD (Phase 1):** Counts as present (no attendance/balance deduction, no low-attendance warning). Transitions to `Awaiting certificate` after event end date, `Completed` on certificate upload, or flags `Certificate pending` if past the Admin-configured window (default 5 days).
  9. **Attendance & Notes (Phase 1):** Non-OD requests by students <75% attendance require confirmation and are flagged `Low attendance`. Tutor/HOD internal notes are hidden from students.
  10. **Student ID, Balance & Calendar (Phase 2):** Students can sign in with Student ID + password (`pass123` demo) and upload a profile photo. Semester leave limit (default 12 days) warns when exceeded and requires a note; OD is not counted. Duplicate applications and non-Medical leaves on exam days are blocked; holidays are excluded from leave days. Requests pending beyond `escalation_hours` (default 24h) auto-escalate. Proof can be marked `Verified` or `Doubtful` with reason; Audit Trail is immutable.
  11. **Bulk Approve, Emergency Fast Lane, Parent Simulation & Gate Time Window (Phase 3):** HOD can bulk-approve eligible requests (>=75% attendance, verified proof, no flags). `Emergency` same-day requests route directly to HOD with a 24h `Proof due` window. Simulated parent WhatsApp/SMS alerts are toggled via `parent_notifications_enabled`. Mid-day permissions display explicit time windows on PDFs and Gate Verify, expiring automatically after `to_datetime`.

---

## 6. How to Run

1. **Backend:**
   ```powershell
   cd backend
   # Using existing venv or uv/pip:
   uvicorn main:app --reload --port 8000
   ```
2. **Frontend:**
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```
3. Open `http://localhost:5173`. Demo Switcher (bottom-right) switches between Student, Tutor, HOD, Admin, and Security Gate.

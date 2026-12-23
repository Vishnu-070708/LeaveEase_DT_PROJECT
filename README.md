<<<<<<< HEAD
# LeaveEase · PSG iTech

Paperless, mobile-first leave and permission approval app replacing handwritten letters and 20–30 minute campus queues at **PSG iTech**.

## Quick Setup (3 Commands)

1. **Start the FastAPI backend** (auto-creates SQLite DB & seeds 1 HOD, 3 tutors, 1 admin, 25 students, ~40 requests):
   ```bash
   cd backend && uv venv .venv && .venv/Scripts/python -m pip install -r requirements.txt && .venv/Scripts/python -m uvicorn main:app --reload
   ```
   *(On macOS/Linux use `.venv/bin/python` instead of `.venv/Scripts/python`.)*

2. **Install & start the React + Vite frontend** (in a second terminal):
   ```bash
   cd frontend && npm install && npm run dev
   ```

3. **Open the app**: Visit `http://localhost:5173` and use the **Demo Mode Switcher** (bottom-right pill) to switch between Student, Tutor, HOD, Admin, and Security Gate on one device.

## Key Features
- **3-Step Student Request (< 2 min)**: Type + dates/times, quick-pick reason chips + voice note + Urgent toggle, review with estimated approval path.
- **Live Status Tracker**: Server-Sent Events (SSE) push status updates without refreshing.
- **Mobile-First Approver Inbox (< 10 sec)**: Urgent-first queue, swipe right to approve / swipe left to reject, optional signature pad, mandatory rejection reason, 5-second Undo, confetti on final approval.
- **HOD Dashboard**: Pending/Urgent/Approved Today counters, 7-day leave calendar with long-weekend flags, and "I am away" delegate switch.
- **Signed PDF & Security Gate**: Download PDF with digital signatures & QR code; public `/gate` page returns **Valid**, **Expired**, or **Not approved**.
- **Admin / Office**: Searchable table, CSV & PDF exports, Recharts analytics, configurable routing rules.
- **Offline / Weak Internet**: Installable PWA with cached shell and queued request auto-sync.
=======
# LeaveEase_DT_PROJECT
Leave ease project
>>>>>>> 064102b9b9ff62ba302106957f2132743af42d6f

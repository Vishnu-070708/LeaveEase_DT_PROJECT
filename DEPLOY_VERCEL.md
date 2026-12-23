# Deploying LeaveEase on Vercel (FastAPI + React + Neon + Vercel Blob)

LeaveEase is structured as two Vercel projects from the same GitHub repository:
1. **Backend (`backend/`)** — FastAPI Python Serverless Function + Vercel Cron + Neon PostgreSQL + Vercel Blob.
2. **Frontend (`frontend/`)** — React + Vite SPA + PWA (`manifest.webmanifest` & `sw.js`).

---

## 1. Create the Neon PostgreSQL Database

1. Go to [Neon Console](https://console.neon.tech) and create a new project (e.g. `leaveease`).
2. In **Connection Details**, select **Pooled connection** (`-pooler` hostname) and copy the connection string:
   ```text
   postgresql://USER:PASSWORD@ep-xxxx-pooler.REGION.aws.neon.tech/neondb?sslmode=require
   ```
3. Keep this `DATABASE_URL` ready for the backend project and migration step.

---

## 2. Create Vercel Blob Storage

1. In the **Vercel Dashboard**, open **Storage → Create Database → Blob**.
2. Name it `leaveease-proofs` and link it to your backend Vercel project.
3. Copy the generated `BLOB_READ_WRITE_TOKEN` (Vercel adds it automatically if linked).

---

## 3. Deploy the Backend Project (`backend/`)

1. In Vercel, click **Add New → Project** and import your GitHub repository.
2. Set **Root Directory** to `backend`.
3. Vercel auto-detects `main.py` (`app = FastAPI(...)`) and `requirements.txt`, and applies `backend/vercel.json` (`maxDuration: 30` and hourly cron `/api/cron/process`).
4. Add **Environment Variables** (see `backend/.env.example`):
   - `DATABASE_URL`: your Neon pooled connection string
   - `JWT_SECRET`: a strong random string (`openssl rand -hex 32`)
   - `BLOB_READ_WRITE_TOKEN`: your Vercel Blob token
   - `ALLOWED_ORIGINS`: your frontend Vercel URL (e.g. `https://leaveease-web.vercel.app`)
   - `CRON_SECRET`: a strong random string for Vercel Cron
   - `ENV`: `production`
5. Click **Deploy** and note the backend URL (e.g. `https://leaveease-api.vercel.app`).

---

## 4. Run Migrations and Seed Demo Data

From your local machine (with `backend/` dependencies installed):

```bash
cd backend
# PowerShell:
$env:DATABASE_URL="postgresql://USER:PASSWORD@ep-xxxx-pooler.../neondb?sslmode=require"
python migrate.py
python seed_cli.py
```

*(macOS/Linux: `DATABASE_URL="..." python migrate.py && DATABASE_URL="..." python seed_cli.py`)*

---

## 5. Deploy the Frontend Project (`frontend/`)

1. In Vercel, click **Add New → Project** and import the same GitHub repository again.
2. Set **Root Directory** to `frontend`.
3. Framework Preset: **Vite** (`npm run build`, output `dist`). `frontend/vercel.json` handles SPA client-side route rewrites while preserving `/manifest.webmanifest`, `/sw.js`, and `/icon.svg`.
4. Add **Environment Variable** (see `frontend/.env.example`):
   - `VITE_API_URL`: your deployed backend URL without trailing slash (e.g. `https://leaveease-api.vercel.app`)
5. Click **Deploy**.
6. Go back to the **Backend** project → **Settings → Environment Variables** and ensure `ALLOWED_ORIGINS` matches the exact deployed frontend URL, then redeploy the backend if updated.

---

## 6. Post-Deploy Verification

1. **Health check:** Visit `https://<your-backend>.vercel.app/health` → expect `{"status":"ok","service":"LeaveEase","dialect":"postgresql"}`.
2. **Login:** Open `https://<your-frontend>.vercel.app/login`, sign in with Student ID `24CSE001` / `pass123` (or One-Tap Demo Access).
3. **Submit with Proof:** Submit a `Medical` or `OD` request with a PNG/PDF proof → verify it uploads to Vercel Blob.
4. **Approve & View Proof:** Sign in as Tutor (`Prof. Arun Prakash`) and HOD (`Dr. Kavitha Sundaram`), click **View proof** to verify the authenticated `/api/requests/{id}/attachment` endpoint, and approve.
5. **Signed PDF & Gate Pass:** Download the signed PDF on `/requests/{id}` and verify the QR token on `/gate` (`Valid`, Student ID, photo, dates/time window).
6. **Cron:** In Vercel Backend → **Logs / Cron**, verify `GET /api/cron/process` returns `{"ok": true, ...}`.

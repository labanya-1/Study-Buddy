# 🚀 Deployment Guide

Deploy the app for free: **backend on Render**, **frontend on Vercel**.
Both deploy from a GitHub repo, so step 1 is pushing the code to GitHub.

> Heads-up on the free tier (expected, not bugs):
> - The Render backend **sleeps when idle** — the first request after a while
>   takes ~30–60s to wake up. Subsequent requests are fast.
> - Uploaded documents are stored in SQLite on the server's disk, which is
>   **ephemeral on the free plan** — a redeploy/restart clears them. Fine for a
>   demo; re-upload after a deploy.
> - Your `GEMINI_API_KEY` lives only on the backend host as a secret env var.

---

## Step 1 — Push to GitHub

From the project root:

```powershell
git init
git add .
git commit -m "Smart Research Assistant"
# create an empty repo on github.com first, then:
git remote add origin https://github.com/<you>/<repo>.git
git branch -M main
git push -u origin main
```

`.gitignore` already excludes `venv/`, `node_modules/`, `.env`, and
`assistant.db`, so secrets and bulky folders won't be committed.

---

## Step 2 — Backend on Render

1. Go to <https://render.com> → **New** → **Web Service** → connect your repo.
2. Render auto-detects [render.yaml](render.yaml). Confirm:
   - Build: `pip install -r requirements-backend.txt`
   - Start: `uvicorn backend.main:app --host 0.0.0.0 --port $PORT`
3. Add the environment variable:
   - `GEMINI_API_KEY` = your key
4. Deploy. When it's live you'll get a URL like
   `https://research-assistant-api.onrender.com`.
5. Test it: open `<that-url>/api/health` — you should see
   `{"ok":true,...}`.

---

## Step 3 — Frontend on Vercel

1. Go to <https://vercel.com> → **Add New** → **Project** → import the repo.
2. Set **Root Directory** to `frontend`.
3. Vercel auto-detects Vite (build `npm run build`, output `dist`).
   [frontend/vercel.json](frontend/vercel.json) handles SPA routing.
4. Add the environment variable:
   - `VITE_API_BASE` = your Render URL from Step 2
     (e.g. `https://research-assistant-api.onrender.com`)
5. Deploy. You'll get a public URL like `https://your-app.vercel.app`.

---

## Step 4 — Verify

Open the Vercel URL, upload a PDF, and try Chat. If requests fail:
- Check `VITE_API_BASE` is set on Vercel (no trailing slash) and you
  **redeployed** after setting it (env vars apply on the next build).
- Confirm the Render backend is awake (`/api/health`).
- CORS is already open (`allow_origins=["*"]`) so cross-domain calls work.

---

## Updating after changes

Push to GitHub → both Render and Vercel auto-redeploy from `main`.

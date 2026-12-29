# HerSpace — Production Deployment Guide

This guide covers deploying **HerSpace** with:

- **Frontend:** Vercel (`apps/web`, static Vite SPA)
- **Backend:** Render (`apps/api`, Node.js HTTP API)
- **Database & Auth:** Supabase Mumbai project (PostgreSQL + RLS + Supabase Auth)

> **Security notice:** Never paste real API keys, secret keys, or service-role keys into source code, documentation, or `VITE_*` frontend variables. Keep real `.env` files local only (already gitignored).

---

## 1. Runtime & Monorepo Requirements

- **Node.js:** `>= 20.12.0` (recommended: **Node 22 LTS**). Required by `apps/api`'s `start` script (`node --env-file-if-exists=.env dist/server.js`) and `AbortSignal.timeout`.
- **Workspaces:** `packages/shared` (`@period-tracker/shared`), `apps/api` (`@period-tracker/api`), `apps/web` (`web`).
- **Build order:** Both `apps/web` and `apps/api` import compiled output from `packages/shared/dist`, so **`@period-tracker/shared` must always be built before either app**.

### Verified Commands (from repository root)

| Task | Command |
| --- | --- |
| Build shared package | `npm --workspace=@period-tracker/shared run build` |
| Build frontend (with shared) | `npm --workspace=@period-tracker/shared run build && npm --workspace=web run build` |
| Build backend (with shared) | `npm --workspace=@period-tracker/shared run build && npm --workspace=@period-tracker/api run build` |
| Start backend in production | `npm --workspace=@period-tracker/api run start` |

*(Local development stays unchanged: `apps/web/vite.config.ts` still proxies `/api` to `http://localhost:3001` during `vite` dev mode.)*

---

## 2. Frontend Setup — Vercel

The repository includes a root [vercel.json](./vercel.json) configured for this monorepo and SPA deep links (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/dashboard`, `/history`, `/insights`, `/profile`, `/settings`, `/faqs`, `/ask-ai`, `/onboarding`).

### Vercel Project Settings

| Setting | Value |
| --- | --- |
| **Root Directory** | `.` *(repository root — do NOT set to `apps/web`, because npm workspaces & `packages/shared` are at the root)* |
| **Framework Preset** | `Vite` (or `Other`; `vercel.json` sets exact commands) |
| **Install Command** | `npm install` |
| **Build Command** | `npm --workspace=@period-tracker/shared run build && npm --workspace=web run build` |
| **Output Directory** | `apps/web/dist` |
| **Node.js Version** | `22.x` (or `20.x >= 20.12`) |

Static assets (`apps/web/dist/assets/*`, `favicon.svg`, etc.) are served directly before the `/(.*) -> /index.html` SPA rewrite runs, so client routes, refreshes, email verification links, and password reset links all return HTTP `200`.

### Vercel Environment Variables (Frontend — build-time)

Set these in **Vercel → Project Settings → Environment Variables** (then redeploy whenever any `VITE_*` value changes, because Vite bakes them into the bundle at build time):

| Variable | Value Format | Notes |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | `https://<project-ref>.supabase.co` | **Base project URL only** — no `/rest/v1/` path and no trailing slash. |
| `VITE_SUPABASE_ANON_KEY` | `sb_publishable_...` or legacy `anon` JWT | Safe for browsers because PostgreSQL RLS protects every row. |
| `VITE_API_BASE_URL` | `https://<your-render-service>.onrender.com` | **No trailing slash** and **no `/api` suffix**. Replaces the Vite dev proxy in production. |

**Never add to Vercel:** `SUPABASE_SERVICE_ROLE_KEY`, `sb_secret_...`, `AI_API_KEY`, or any backend secret.

---

## 3. Backend Setup — Render

Create a **Web Service** on Render connected to the repository.

### Render Service Settings

| Setting | Value |
| --- | --- |
| **Environment / Runtime** | `Node` (`>= 20.12.0`, recommend `22`) |
| **Root Directory** | `.` *(repository root — required so npm installs & builds `@period-tracker/shared`)* |
| **Build Command** | `npm install && npm --workspace=@period-tracker/shared run build && npm --workspace=@period-tracker/api run build` |
| **Start Command** | `npm --workspace=@period-tracker/api run start` |
| **Health Check Path** | `/api/health` |

The API server explicitly binds to `0.0.0.0` (overridable via optional `HOST`) and listens on Render's assigned `PORT` environment variable.

### Render Environment Variables (Backend — server-side only)

Set these in **Render → Service → Environment**:

| Variable | Value Format / Example | Notes |
| --- | --- | --- |
| `PORT` | *(assigned automatically by Render)* | Do **not** hardcode a fixed port on Render. Defaults to `3001` only in local dev. |
| `ALLOWED_ORIGINS` | `https://your-app.vercel.app` | Comma-separated exact frontend origins. Whitespace and trailing slashes are normalized; wildcard `*` is rejected. Include `https://www.yourdomain.com` if used. |
| `SUPABASE_URL` | `https://<project-ref>.supabase.co` | **Base project URL only** — no `/rest/v1/` path and no trailing slash. Must match `VITE_SUPABASE_URL`. |
| `SUPABASE_ANON_KEY` | `sb_publishable_...` or legacy `anon` JWT | Must match `VITE_SUPABASE_ANON_KEY`. Sent only in the `apikey` header during JWT checks. |
| `SUPABASE_SERVICE_ROLE_KEY` | `sb_secret_...` or legacy `service_role` JWT | **Strictly server-side.** Required for `DELETE /api/account`. `sb_secret_...` keys are sent in `apikey` only; legacy JWTs also include `Authorization: Bearer`. |
| `AI_PROVIDER` | `gemini` *(or `openai-compatible` / `none`)* | Select `gemini` for Gemini API. |
| `AI_API_KEY` | `<your-gemini-or-provider-key>` | **Strictly server-side.** Never expose in frontend env vars. |
| `AI_MODEL` | `gemini-3.5-flash-lite` *(optional)* | Defaults to `gemini-2.5-flash` for `gemini` or `gpt-4o-mini` for `openai-compatible` if omitted. |
| `AI_TIMEOUT_MS` | `20000` *(optional)* | Provider request timeout in milliseconds. |
| `RATE_LIMIT_MAX_REQUESTS` | `20` *(optional)* | Max requests per IP per window on chat & account-deletion routes. |
| `RATE_LIMIT_WINDOW_MS` | `60000` *(optional)* | Rate-limit window length in milliseconds. |

---

## 4. Supabase Configuration (Mumbai Project)

Before testing live auth on your deployed Vercel URL, update **Supabase Dashboard → Authentication → URL Configuration**:

1. **Site URL:** `https://your-app.vercel.app`
2. **Redirect URLs:** add:
   - `https://your-app.vercel.app/**`
   - `http://localhost:5173/**` *(if you still test locally)*
   - Optional Vercel preview pattern if you want auth links to work on preview deploys.

Ensure the schema migration (`supabase/migrations/001_initial_herspace_schema.sql`) is already applied (all four tables: `profiles`, `period_records`, `daily_logs`, `ai_permissions`, with RLS enabled). Do **not** re-run destructive changes.

---

## 5. Post-Deploy Verification Checklist

1. **Backend health:** Open `https://<your-render-service>.onrender.com/api/health` → `{ "status": "ok", "service": "herspace-api" }`.
2. **Backend auth config:** Open `/api/auth/status` → `{ "configured": true, "canDeleteAccounts": true }`.
3. **Backend AI config:** Open `/api/companion/status` → `{ "configured": true, "provider": "gemini", ... }`.
4. **Frontend entry gate:** Open `https://your-app.vercel.app/` → redirects to `/login` with no **Setup required** banner.
5. **SPA deep links:** Directly open & refresh `/register`, `/forgot-password`, `/login` → HTTP `200` (no 404).
6. **Auth flow:** Sign up → confirm email link redirects back to your Vercel domain → sign in → verify optional 4-step onboarding appears → refresh `/dashboard` and `/insights`.
7. **CORS & Ask AI:** Send a message in **Ask AI** from the Vercel domain → confirms authenticated backend call succeeds with no CORS error.
8. **Data isolation:** Log a period and daily check-in → confirm rows appear under your `user_id` in Supabase Table Editor (`period_records`, `daily_logs`).
9. **Logout:** Sign out → redirects cleanly to `/login`.

---

## 6. Known Local Notes

- **URL format reminder:** Make sure local `apps/web/.env` and `apps/api/.env` also use the base Supabase project URL (`https://<project-ref>.supabase.co`) **without** `/rest/v1/` before testing locally.
- **Browser-local features:** Personal journal notes (`herspace-journal-v1`) and onboarding step status (`herspace-onboarding-v1`) remain stored per browser by design and are not pushed to cloud tables.

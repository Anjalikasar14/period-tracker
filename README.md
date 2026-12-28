# HerSpace

*Your cycle, your space, your pace.* — *A little space to understand yourself.*

A privacy-first, full-stack women's wellness & cycle-tracking platform featuring a **Pink Pinterest × Soft Botanical** design system, a timezone-safe shared cycle calculation engine, optional **Supabase Auth + PostgreSQL (RLS)** cloud sync, safe local-to-cloud migration, user-friendly backups, and a consent-gated **Ask AI** assistant.

> **Disclaimer:** Cycle forecasts, ovulation windows, and **Ask AI** responses are informational estimates for education and personal wellness only. They are **not** medical advice, diagnosis, treatment, or contraception guidance.

*(The GitHub repository retains the name `period-tracker` for continuity.)*

---

## Key Features

- **Unified Period Logging (`Log Period`):** Single inline tick/untick calendar selection flow with pre-ticked saved dates, diff preview, and explicit confirmation before changing or removing saved periods.
- **Interactive Monthly Calendar & Daily Check-Ins:** Month navigation, `Today` jump, arrow-key roving focus, start/end/ongoing highlights, daily flow indicators (explicit `No bleeding` vs unlogged), mood & symptom markers, and optional estimated ovulation/fertile windows.
- **Cycle History & Insights:** Reverse-chronological period history and honest data-driven charts (`Recorded cycle length` when 1 completed cycle exists; `Avg Cycle Length` across up to 6 cycles when multiple exist; untouched `Low confidence` badge for early estimates).
- **Optional Skippable Welcome Tour:** 6-step onboarding modal introducing HerSpace, period logging, honest estimates, daily check-ins, **Ask AI**, and privacy — never forcing sensitive health data upfront.
- **Real Cloud Accounts & Multi-Device Sync (Supabase):**
  - Login, Registration (with privacy consent & password confirmation), Forgot Password, and Recovery Reset screens.
  - Database-enforced **Row-Level Security (`auth.uid() = user_id`)** across every table.
  - **Safe Local → Cloud Migration:** Detects existing browser records, validates them, uploads idempotently (`UNIQUE` constraints + upserts), never duplicates on retry, and **never** deletes local data if migration fails.
  - **Device-Only Mode:** When Supabase env vars aren't configured, HerSpace runs honestly in private local-first mode — no fake login or simulated sync.
- **Account Deletion (`DELETE /api/account`):** Two-step typed `DELETE` confirmation; backend verifies the caller's Supabase JWT server-side (never trusting a client-supplied `userId`) and deletes the user via Admin API with cascading table cleanup.
- **Download my backup / Restore my backup:** Friendly non-technical UI wrapping portable JSON backup files with schema `v1` → `v4` migration, validation preview, and full-replacement confirmation.
- **Collapsible Sidebar + Floating Ask AI:** Fixed `220px ↔ 68px` sticky-flex desktop rail, centered mobile header, pill-shaped bottom-right **Ask AI** button with dismissible first-time tooltip, first-time consent modal (`0/3` default), **New chat** multi-conversation support, personal-context transparency captions, and dedicated **Clear chat history**.
- **Personal Journal Notes:** Optional date-associated private notes stored under isolated key `herspace-journal-v1` (never automatically sent to Ask AI).
- **Searchable FAQs:** 4 categories (22 questions) with real-time keyword search, category pills, and keyboard-accessible accordions.

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`) |
| **Backend API** | Node.js built-in `node:http` + TypeScript (zero runtime dependencies) |
| **Shared Engine** | TypeScript package (`@period-tracker/shared`) — timezone-safe `YYYY-MM-DD` date & cycle math |
| **Auth & Cloud DB** | Supabase Auth + PostgreSQL with Row-Level Security (optional; graceful local-first fallback) |
| **Testing** | Node.js built-in test runner (`node:test` + `node:assert/strict`) across all 3 workspaces |
| **Monorepo** | npm workspaces (`apps/web`, `apps/api`, `packages/shared`) |

---

## Architecture Diagram

```mermaid
flowchart LR
  subgraph Web["apps/web (React + Vite + Tailwind v4)"]
    UI["Dashboard · History · Insights · Profile · Settings"]
    AuthUI["AuthView · WelcomeTourModal"]
    AskAI["Floating Ask AI Pill & Drawer"]
    Local["localStorage\n(schema v4 + isolated chat key)"]
    CloudClient["supabaseClient.ts · cloudSync.ts · cloudMigration.ts"]
  end

  subgraph Shared["packages/shared"]
    Engine["dateUtils.ts · cycleEngine.ts"]
  end

  subgraph API["apps/api (Node HTTP + TS)"]
    Server["app.ts (CORS · RateLimit · Security Headers)"]
    AuthVerify["supabaseAuth.ts\n(JWT verification + Admin delete)"]
    Filter["contextFilter.ts · safety.ts"]
    Providers["providers/ (Gemini · OpenAI-compatible · Unconfigured)"]
  end

  subgraph Supa["Supabase (PostgreSQL + Auth)"]
    SupaAuth["Supabase Auth\n(passwords · JWT · reset emails)"]
    RLS["RLS-protected tables:\nprofiles · period_records · daily_logs · ai_permissions"]
  end

  AI["External AI Provider\n(server-side key only)"]

  UI --> Engine
  UI --> Local
  AuthUI --> CloudClient --> SupaAuth
  CloudClient -->|"JWT Bearer"| RLS
  AskAI -->|"POST /api/companion/chat"| Server
  UI -->|"DELETE /api/account (JWT)"| Server
  Server --> AuthVerify --> SupaAuth
  Server --> Filter --> Providers --> AI
```

---

## Database Schema (Supabase PostgreSQL)

Migration SQL: [`supabase/migrations/001_initial_herspace_schema.sql`](supabase/migrations/001_initial_herspace_schema.sql)

| Table | Primary / Unique Keys | Purpose |
| --- | --- | --- |
| `public.profiles` | PK `user_id` → `auth.users` | Display name, optional height/weight (never used in cycle math), cycle defaults, regularity, ovulation visibility |
| `public.period_records` | PK `id`, `UNIQUE (user_id, start_date)` | Period start/end dates & read-only `legacy_overall_flow` (prevents duplicates on retry) |
| `public.daily_logs` | PK `(user_id, log_date)` | Explicit daily flow (`'none'` vs SQL `NULL`), mood & symptoms array |
| `public.ai_permissions` | PK `user_id` | 3 independent opt-in **Ask AI** flags (all default `false`) |

Every table has `ENABLE ROW LEVEL SECURITY` with `SELECT`/`INSERT`/`UPDATE`/`DELETE` policies enforcing `auth.uid() = user_id`, plus `ON DELETE CASCADE` linked to `auth.users(id)`.

---

## Local Setup Guide

### Prerequisites

- **Node.js 22+** (tested on Node 24)
- **npm 10+**

### 1. Install & build shared engine

```bash
npm install
npm --workspace=@period-tracker/shared run build
```

### 2. Configure environment variables (optional for core local-first tracking)

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

#### `apps/api/.env` (server-side ONLY — never commit)
- `AI_PROVIDER=gemini` (recommended free tier; default `gemini-2.5-flash`) or `openai-compatible` (or `none`).
- `AI_API_KEY=` — provider API key (never exposed to browser).
- `SUPABASE_URL=`, `SUPABASE_ANON_KEY=`, `SUPABASE_SERVICE_ROLE_KEY=` — required only for server-side JWT verification & `DELETE /api/account`.

#### `apps/web/.env` (public browser config — never put secrets here!)
- `VITE_SUPABASE_URL=` — your Supabase project URL (`https://...supabase.co`).
- `VITE_SUPABASE_ANON_KEY=` — your Supabase anon/publishable key (safe with RLS enabled).
- `VITE_API_BASE_URL=` — leave empty in dev (Vite proxies `/api` → `http://localhost:3001`).

### 3. Set up Supabase (when enabling cloud accounts)

1. Create a free project at https://supabase.com.
2. Open **SQL Editor** and run `supabase/migrations/001_initial_herspace_schema.sql`.
3. Under **Authentication → URL Configuration**, add your local dev URL (`http://localhost:5173`) and production URL to Redirect URLs (needed for email confirmation & password reset links).
4. Copy **Project URL** + **anon key** into `apps/web/.env` and `apps/api/.env`, and **service_role key** strictly into `apps/api/.env` only.

### 4. Run both servers

```bash
# Terminal 1 — Backend API (http://localhost:3001)
npm --workspace=@period-tracker/api run dev

# Terminal 2 — Frontend Vite dev server (http://localhost:5173)
npm --workspace=web run dev
```

---

## Testing & Verification

```bash
npm --workspace=@period-tracker/shared test
npm --workspace=@period-tracker/api test
npm --workspace=web test
npm --workspace=web run build
npm --workspace=web run lint
```

---

## Deployment Checklist

- **Frontend (`apps/web`):** Deploy to Vercel / Netlify / Cloudflare Pages (`npm --workspace=web run build`, output `apps/web/dist`). Set `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY`.
- **Backend (`apps/api`):** Deploy to Render / Railway / Fly.io (`npm --workspace=@period-tracker/shared run build && npm --workspace=@period-tracker/api run build`, start `npm --workspace=@period-tracker/api start`). Set `ALLOWED_ORIGINS` to your deployed frontend URL, `AI_PROVIDER`, `AI_API_KEY`, and Supabase server env vars.
- **Database:** Hosted Supabase PostgreSQL with `001_initial_herspace_schema.sql` applied.

---

## Privacy & Security Notes

- **Dual-layer Ask AI consent:** All 3 permissions start `false`; disallowed data is stripped on both client (`companionContext.ts`) and server (`contextFilter.ts`).
- **Database-level isolation:** Supabase RLS enforces `auth.uid() = user_id` on every query.
- **Honest encryption disclosure:** Browser `localStorage` and downloaded backup files are **unencrypted plain text**.
- **No frontend secrets:** `AI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` stay strictly on `apps/api`.
- **External font requests:** `Fraunces` and `Plus Jakarta Sans` load from Google Fonts (`fonts.googleapis.com` / `fonts.gstatic.com`).

---

## Screenshots

> Add captured desktop & mobile screenshots in `docs/screenshots/`:
> - HerSpace Dashboard, Welcome Tour & Calendar
> - Login, Registration & Password Reset screens
> - Ask AI pill button, tooltip & slide-over drawer
> - My Profile (Account & Sync), Insights & Download/Restore Backup

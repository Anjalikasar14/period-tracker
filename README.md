# HerSpace

*Your cycle, your space, your pace.*

![React 19](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-Monorepo-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Vite 8](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Node.js >=20.12](https://img.shields.io/badge/Node.js-%E2%89%A520.12-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Auth_%26_PostgreSQL_RLS-3FCF8E?style=flat-square&logo=supabase&logoColor=white)

A privacy-first, full-stack menstrual health and cycle-tracking web application built as an npm workspaces monorepo (`apps/web`, `apps/api`, `packages/shared`).

- **Live Demo:** [herspace-deployment.vercel.app](https://herspace-deployment.vercel.app)
- **Repository:** [github.com/Anjalikasar14/period-tracker](https://github.com/Anjalikasar14/period-tracker)
- **Documentation:** [Architecture Guide](./docs/architecture.md) · [Deployment Guide](./DEPLOYMENT.md)

> **Medical & Privacy Disclaimer:** Cycle forecasts, estimated ovulation/fertile windows, and **Ask AI** responses are informational estimates for education and personal wellness only. They are **not** medical advice, diagnosis, treatment, or contraception guidance.

*(The GitHub repository retains the name `period-tracker` for continuity.)*

---

## Project Overview

Many period trackers either treat user health data as opaque black-box predictions or bundle sensitive logs into third-party analytics and AI prompts without explicit consent. **HerSpace** takes an honest, user-controlled approach:

- **Honest cycle math:** A pure, independently unit-tested TypeScript calculation engine (`@period-tracker/shared`) separates actual historical records from user-entered preferences and surfaces explicit confidence labels when history is limited.
- **Explicit data consent:** All three **Ask AI** context permissions (period history, daily logs, profile preferences) default to **OFF** and are enforced on both the browser and the backend server before any data reaches an AI provider.
- **Strict account isolation:** Mandatory **Supabase Auth** gates every protected route and API action, backed by PostgreSQL **Row-Level Security (`auth.uid() = user_id`)** and server-side JWT verification.
- **Portability & deletion control:** Users can download portable JSON backups (with schema `v1` → `v4` migration), restore with preview, clear cycle records separately from profile/AI history, clear all data, or permanently delete their cloud account (`DELETE /api/account`).

---

## Key Implemented Features

### Authentication & Onboarding
- **Mandatory auth gate & protected routes:** Unauthenticated visitors on `/`, `/dashboard`, `/calendar`, `/history`, `/insights`, `/profile`, `/settings`, `/faqs`, `/ask-ai`, or `/onboarding` redirect to `/login`; no protected UI mounts before authentication.
- **Supabase email authentication:** Sign in, registration (with privacy consent checkbox & live password strength meter), forgot password, email verification flow, password reset recovery links (`#type=recovery` scrubbed from URL immediately), session refresh on startup, global sign-out (`Sign out everywhere`), and graceful `401` expiry handling.
- **Honest unconfigured state:** If Supabase env vars are missing, the login screen displays a `Setup required` guide and keeps sign-in disabled — never simulating authentication or falling back to an unprotected dashboard.
- **Optional 4-step personalized onboarding:** One question per screen (goals, optional last period start date, optional usual cycle length, optional daily check-in reminders) with `Skip for now` on every step, `Skip onboarding`, zero invented defaults, no automatic browser notification prompt, and an `Edit setup answers` button in My Profile.

### Cycle Tracking & Wellness
- **Unified `Log Period` selection flow:** Tick or untick period dates directly on the calendar with pre-ticked saved records, explicit diff preview, and confirmation before modifying or deleting periods.
- **Interactive monthly calendar & daily check-ins:** Month navigation, `Today` jump, arrow-key roving focus, start/end/ongoing highlights, distinct dot-count daily flow indicators (explicit `No bleeding` vs unlogged), moods, symptoms, and optional estimated ovulation/fertile windows.
- **Cycle History:** Reverse-chronological logged periods with duration, calculated cycle intervals, overlap warnings, and non-destructive review suggestions for closely spaced start dates.
- **Insights:** Historical cycle-length and period-duration bar charts (with accessible `sr-only` data tables), daily flow distribution (never treating missing days as `No bleeding`), mood distribution, symptom counts, and optional ovulation estimate summary.
- **Personal Journal Notes:** Private, date-associated notes (`herspace-journal-v1`) stored separately from cycle data and **never** automatically sent to Ask AI.
- **Welcome Tour & Searchable FAQs:** Skippable 6-step modal tour and 22 searchable FAQs across 4 categories.

### Ask AI & Privacy Controls
- **Floating Ask AI drawer:** Persistent bottom-right launcher pill opening a slide-over chat panel with dismissible first-time tooltip.
- **First-time data-sharing consent modal:** `"A little privacy check ♡"` with three individually selectable permissions (all OFF by default) and live `0/3 → 3/3` counter before the first message is sent.
- **Multi-conversation threads (`New chat`):** Start fresh conversations without erasing previous threads; dedicated `Clear chat history` wipes all saved threads.
- **Transparency captions & safety checks:** Each AI reply states whether it used personal context or was a general educational answer; backend safety detection flags urgent medical/crisis terms and attaches a safety notice.
- **Granular deletion controls:** Separate `Clear cycle data`, `Clear chat history`, `Clear all my data`, and `Delete my account` (two-step typed `DELETE` confirmation).
- **Backup & Restore:** Download/restore JSON backups with runtime sanitization, `v1`–`v4` migration support, validation warnings, and full-replacement confirmation preview.

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), Fraunces & Plus Jakarta Sans (Google Fonts) |
| **Backend API** | Node.js built-in `node:http` + TypeScript (`>= 20.12.0`, **zero external runtime dependencies**) |
| **Shared Engine** | `@period-tracker/shared` (pure TypeScript — timezone-safe `YYYY-MM-DD` date utilities & cycle calculations) |
| **Auth & Database** | Supabase Auth + PostgreSQL with Row-Level Security (RLS) |
| **AI Integration** | Provider-independent server-side adapter (`gemini` via REST, `openai-compatible`, or `none`) |
| **Testing** | Node.js built-in test runner (`node:test` + `node:assert/strict`) across all 3 workspaces |
| **Monorepo** | npm workspaces (`apps/web`, `apps/api`, `packages/shared`) |
| **Hosting** | Vercel (frontend SPA), Render (backend API), Supabase Mumbai (PostgreSQL & Auth) |

---

## Architecture Overview

```mermaid
flowchart LR
  User["Browser User"] --> Vercel["Vercel\napps/web (React 19 + Vite SPA)"]
  Vercel --> Shared["packages/shared\n(Date & Cycle Engine)"]
  Vercel --> Local["Browser localStorage\n(schema v4 + journal + chat threads)"]
  Vercel -->|"Supabase Auth & PostgREST (JWT)"| Supabase["Supabase Mumbai\nAuth + PostgreSQL (RLS)"]
  Vercel -->|"POST /api/companion/chat\nDELETE /api/account (Bearer JWT)"| Render["Render\napps/api (Node HTTP + TS)"]
  Render -->|"Verify JWT / Admin Delete"| Supabase
  Render -->|"Server-side API Key"| AI["AI Provider\n(Gemini / OpenAI-Compatible)"]
```

For full module breakdowns, request lifecycles, sequence diagrams, and security boundaries, see **[docs/architecture.md](./docs/architecture.md)**.

---

## Repository Structure

```text
period-tracker/
├── apps/
│   ├── api/                 # Zero-dependency Node.js HTTP API + TypeScript
│   │   ├── src/
│   │   │   ├── app.ts       # HTTP routing, CORS, security headers, auth checks
│   │   │   ├── config.ts    # Environment parsing & validation (0.0.0.0, PORT, CORS)
│   │   │   ├── contextFilter.ts
│   │   │   ├── rateLimit.ts
│   │   │   ├── safety.ts
│   │   │   ├── server.ts
│   │   │   ├── supabaseAuth.ts
│   │   │   ├── validation.ts
│   │   │   ├── providers/   # geminiProvider, openaiCompatibleProvider, unconfiguredProvider
│   │   │   └── __tests__/
│   │   └── .env.example
│   └── web/                 # React 19 + Vite 8 + Tailwind CSS v4 SPA
│       ├── src/
│       │   ├── App.tsx      # Auth gate, route guard, state orchestration
│       │   ├── components/  # auth, calendar, companion, dashboard, faq, history, insights, layout, onboarding, settings, ui
│       │   ├── data/        # Navigation, symptom/mood options, FAQs
│       │   ├── hooks/       # Focus trapping & Escape handling (useDialogFocus)
│       │   ├── lib/         # storage, cloudSync, cloudMigration, companion*, journalStorage, onboardingStorage, routing, supabaseClient
│       │   └── types/
│       ├── vite.config.ts   # Local /api dev proxy to localhost:3001
│       └── .env.example
├── packages/
│   └── shared/              # @period-tracker/shared (dateUtils, cycleEngine, types, tests)
├── supabase/
│   └── migrations/
│       └── 001_initial_herspace_schema.sql
├── docs/
│   └── architecture.md      # Detailed architecture & data-flow documentation
├── DEPLOYMENT.md            # Vercel, Render & Supabase deployment guide
├── vercel.json              # Monorepo build & SPA rewrite config
└── package.json             # npm workspaces root (Node >=20.12.0)
```

---

## Screenshots

> Screenshots are not yet committed to this repository. To add them:
> 1. Capture images of the screens below and save them under `docs/screenshots/`.
> 2. Replace each placeholder block with standard Markdown image syntax, e.g. `![HerSpace Dashboard](docs/screenshots/dashboard.png)`.

| Screen | Placeholder Path | Description |
| --- | --- | --- |
| **Login & Registration** | `docs/screenshots/auth-login.png` | Editorial auth gate with password strength meter and botanical accents |
| **Optional Onboarding** | `docs/screenshots/onboarding.png` | 4-step optional questionnaire with Skip controls |
| **Dashboard & Calendar** | `docs/screenshots/dashboard.png` | Cycle overview card, interactive calendar, Daily Check-in, and Personal Journal |
| **Insights** | `docs/screenshots/insights.png` | Historical cycle/duration charts, flow & mood distributions, symptom counts |
| **Ask AI & Consent Modal** | `docs/screenshots/ask-ai.png` | Slide-over Ask AI drawer and first-time `0/3` privacy check modal |
| **My Profile & Settings** | `docs/screenshots/profile-settings.png` | Account & Sync, Privacy & Data, Backup/Restore, and deletion controls |

---

## Local Installation & Setup

### Prerequisites
- **Node.js `>= 20.12.0`** (Node 22 LTS recommended)
- **npm 10+**
- A **Supabase** project (required for sign-in, registration, cloud sync, and authenticated Ask AI calls)

### 1. Install dependencies & build `@period-tracker/shared`
Both `apps/web` and `apps/api` consume compiled output from `packages/shared/dist`, so build it first:

```bash
git clone https://github.com/Anjalikasar14/period-tracker.git
cd period-tracker
npm install
npm --workspace=@period-tracker/shared run build
```

### 2. Configure environment variables
Copy the example files (real `.env` files are gitignored):

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

Fill in your values using the reference tables below.

### 3. Apply the Supabase database migration
In your Supabase project's **SQL Editor**, run:

```text
supabase/migrations/001_initial_herspace_schema.sql
```

Under **Authentication → URL Configuration**, set:
- **Site URL:** `http://localhost:5173`
- **Redirect URLs:** `http://localhost:5173/**`

### 4. Start both dev servers

```bash
# Terminal 1 — Backend API (http://localhost:3001)
npm --workspace=@period-tracker/api run dev

# Terminal 2 — Frontend Vite dev server (http://localhost:5173)
npm --workspace=web run dev
```

*(In local dev, `apps/web/vite.config.ts` proxies `/api/*` requests to `http://localhost:3001`.)*

---

## Environment Variables (Placeholders Only)

### Frontend — `apps/web/.env` *(browser-exposed at build time — never add secrets)*

| Variable | Example / Placeholder | Required | Description |
| --- | --- | --- | --- |
| `VITE_SUPABASE_URL` | `https://<project-ref>.supabase.co` | Yes | Base Supabase project URL (no `/rest/v1/` path or trailing slash) |
| `VITE_SUPABASE_ANON_KEY` | `<your-supabase-publishable-or-anon-key>` | Yes | Publishable (`sb_publishable_...`) or legacy `anon` JWT key |
| `VITE_API_BASE_URL` | *(blank in dev)* / `https://<api-host>.onrender.com` | Prod only | Backend base URL without trailing slash or `/api` |

### Backend — `apps/api/.env` *(server-side only — never expose to `apps/web`)*

| Variable | Example / Placeholder | Required | Description |
| --- | --- | --- | --- |
| `PORT` | `3001` *(auto-assigned on Render)* | Optional | HTTP listening port |
| `HOST` | `0.0.0.0` | Optional | Listening interface (defaults to `0.0.0.0`) |
| `ALLOWED_ORIGINS` | `http://localhost:5173,https://<app>.vercel.app` | Prod | Comma-separated exact CORS origins (wildcard `*` rejected) |
| `SUPABASE_URL` | `https://<project-ref>.supabase.co` | Yes | Base Supabase project URL (matches `VITE_SUPABASE_URL`) |
| `SUPABASE_ANON_KEY` | `<your-supabase-publishable-or-anon-key>` | Yes | Used in `apikey` header during server-side JWT verification |
| `SUPABASE_SERVICE_ROLE_KEY` | `<your-sb_secret-or-legacy-service_role-key>` | For account delete | Strictly server-side. Supports both `sb_secret_...` (`apikey`-only) and legacy `service_role` JWTs |
| `AI_PROVIDER` | `gemini` *(or `openai-compatible` / `none`)* | Optional | Selects AI provider adapter |
| `AI_API_KEY` | `<your-provider-api-key>` | When AI enabled | Strictly server-side API key |
| `AI_MODEL` | `gemini-2.5-flash` *(or `gpt-4o-mini`)* | Optional | Model override for selected provider |
| `AI_BASE_URL` | `https://api.openai.com/v1` | Optional | Custom endpoint for `openai-compatible` (`https://` required except localhost) |
| `AI_TIMEOUT_MS` | `20000` | Optional | Upstream AI request timeout (ms) |
| `RATE_LIMIT_MAX_REQUESTS` | `20` | Optional | Max requests per IP per window on chat & account deletion |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Optional | Rate-limit window duration (ms) |

---

## Backend API Endpoints

Implemented in [`apps/api/src/app.ts`](./apps/api/src/app.ts):

| Method & Path | Auth | Purpose |
| --- | --- | --- |
| `GET /api/health` | Public | Liveness check (`{ status: "ok", service: "herspace-api" }`) |
| `GET /api/auth/status` | Public | Reports whether server-side Supabase JWT verification and account deletion are configured |
| `GET /api/companion/status` | Public | Reports whether an AI provider is configured (provider id, model, status message — no keys) |
| `POST /api/companion/chat` | **Bearer JWT** | Rate-limited, schema-validated chat endpoint; verifies token server-side, strips non-consented context (`contextFilter.ts`), detects urgent safety phrases (`safety.ts`), calls configured AI provider |
| `DELETE /api/account` | **Bearer JWT** | Rate-limited; verifies caller identity server-side (never trusts body `userId`) and deletes the authenticated user via Supabase Admin API with cascading table cleanup |

All responses include `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Cross-Origin-Resource-Policy: same-origin`, `Referrer-Policy: no-referrer`, and `Cache-Control: no-store`.

---

## Authentication & Database

Schema migration: [`supabase/migrations/001_initial_herspace_schema.sql`](./supabase/migrations/001_initial_herspace_schema.sql)

- **`public.profiles`** — User profile preferences (display name, optional height/weight excluded from cycle calculations, usual cycle length/duration, regularity, ovulation visibility).
- **`public.period_records`** — Period start/end dates & read-only `legacy_overall_flow` with `UNIQUE (user_id, start_date)` to prevent duplicate rows on sync retries.
- **`public.daily_logs`** — Composite PK `(user_id, log_date)` with explicit daily `flow` (`'none'` vs SQL `NULL`), `mood`, and `symptoms text[]`.
- **`public.ai_permissions`** — Three independent boolean opt-in flags (all default to `false`).

All four tables enable **Row-Level Security (RLS)** with `SELECT`, `INSERT`, `UPDATE`, and `DELETE` policies enforcing `auth.uid() = user_id`, and cascade delete when a user is removed from `auth.users`. A database trigger (`on_auth_user_created`) automatically initializes an empty profile and opt-out `ai_permissions` row for each new user.

---

## AI Integration

**Ask AI** uses a provider-independent adapter pattern under `apps/api/src/providers/`:
- `geminiProvider.ts` — Direct REST integration with Google Gemini `generateContent` using the `x-goog-api-key` header (key never logged or embedded in URLs).
- `openaiCompatibleProvider.ts` — Supports OpenAI-compatible HTTPS endpoints (or localhost HTTP for local models).
- `unconfiguredProvider.ts` — Returns honest HTTP `503 PROVIDER_NOT_CONFIGURED` responses when no provider key is set (never fabricating replies).

**Dual-layer consent enforcement:** Personal context is filtered **first** on the client (`apps/web/src/lib/companionContext.ts`) and **independently again** on the server (`apps/api/src/contextFilter.ts`) using the explicit boolean flags sent with each request.

---

## Testing & Verification

All three workspaces use the Node.js built-in test runner (`node:test` + `node:assert/strict`) with zero external test frameworks:

```bash
# 1. Shared cycle calculation engine & timezone-safe date utilities
npm --workspace=@period-tracker/shared test

# 2. Backend API, auth checks, sb_secret_/legacy key handling, CORS, validation, context filter, safety & rate limiting
npm --workspace=@period-tracker/api test

# 3. Frontend storage/migrations, backup/import, companion consent/threads, journal, routing & onboarding storage
npm --workspace=web test

# 4. Frontend production build (TypeScript check + Vite bundle) & ESLint
npm --workspace=web run build
npm --workspace=web run lint
```

Last verified run on **Node `v24.16.0`**: **100/100 tests passing** (`37` shared, `23` API, `40` web), clean production build, and zero ESLint errors/warnings.

---

## Deployment Architecture

- **Frontend (`Vercel`):** Root `vercel.json` builds `@period-tracker/shared` then `apps/web`, publishes `apps/web/dist`, and rewrites client routes to `/index.html`.
- **Backend (`Render`):** Node web service binding `0.0.0.0` on Render's assigned `PORT` with `/api/health` health check, normalized `ALLOWED_ORIGINS`, and server-side Supabase/AI secrets.
- **Database & Auth (`Supabase Mumbai`):** Managed PostgreSQL with RLS + Supabase Auth email flows.

See **[DEPLOYMENT.md](./DEPLOYMENT.md)** for exact build/start commands, environment variables, Supabase URL configuration, and post-deploy verification steps.

---

## Known Limitations

- **Mobile responsiveness polish pending:** Dedicated layout fixes for narrow phones (`320px–375px` calendar cell width, Insights KPI/chart label spacing, iOS `<16px` input auto-zoom, sub-`44px` touch targets, `WelcomeTourModal` short-screen scrolling, and safe-area bottom insets) have been audited and queued as a future milestone.
- **Unencrypted browser storage & backups:** `localStorage` data (including Ask AI chat transcripts and personal journal notes) and downloaded backup JSON files are stored in plain text.
- **Browser-local-only features:** Personal journal notes (`herspace-journal-v1`), Ask AI conversation transcripts (`period-tracker-companion-v1`), and onboarding completion status (`herspace-onboarding-v1`) are currently stored per browser and do not sync across devices.
- **Single-instance rate limiter:** `apps/api/src/rateLimit.ts` uses an in-memory fixed-window limiter (resets on restart; suitable for single-instance deployment, not horizontally scaled clusters).
- **Render free-tier cold starts:** Free Render web services may spin down after inactivity, causing a brief delay on the first API call.
- **No CI workflow committed yet:** Automated tests and linting run locally; GitHub Actions CI is not yet configured.
- **Unused legacy file:** `apps/web/src/components/dashboard/LogPeriodModal.tsx` remains unmounted on disk from an earlier period-logging design.

---

## Future Improvements

- Complete mobile responsiveness fixes (`320px–430px` and `768px` tablet layout polish).
- Add GitHub Actions CI running shared, API, and web tests, builds, and ESLint on pull requests.
- Add end-to-end tests (e.g., Playwright) covering live auth, onboarding, period logging, and Ask AI flows.
- Migrate `apps/api` rate limiting to shared storage (e.g., Redis) for multi-instance deployments and respect `X-Forwarded-For` behind trusted reverse proxies.
- Sync personal journal notes and onboarding state to Supabase with RLS (optional user opt-in).
- Add code splitting in Vite to reduce the main JS bundle chunk below `500 kB`.
- Remove unused legacy `LogPeriodModal.tsx` and introduce root-level convenience scripts / `.nvmrc`.

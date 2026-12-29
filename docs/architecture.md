# HerSpace — Architecture Documentation

This document describes the actual implemented architecture of **HerSpace** across the npm workspaces monorepo (`apps/web`, `apps/api`, `packages/shared`) and its integrations with **Supabase** and external AI providers.

---

## 1. High-Level System Architecture

```mermaid
flowchart TB
  subgraph Client["Frontend — apps/web (React 19 + Vite 8 + Tailwind v4)"]
    Router["routing.ts\n(History API route parser & guard)"]
    AuthGate["App.tsx Auth Gate\n(startup session check & popstate)"]
    AuthUI["AuthView.tsx\n(login · register · forgot · reset)"]
    Onboard["OnboardingFlow.tsx\n(optional 4-step setup)"]
    Views["Protected Views\n(Dashboard · Calendar · History · Insights · Profile · Settings · FAQs)"]
    AskAI["FloatingAICompanion.tsx\nAICompanionView.tsx · AskAIConsentModal.tsx"]
    WebLibs["lib/\nstorage.ts · journalStorage.ts · onboardingStorage.ts\ncompanionStorage.ts · companionContext.ts\nsupabaseClient.ts · cloudSync.ts · cloudMigration.ts · companionApi.ts"]
  end

  subgraph Shared["Shared Package — packages/shared"]
    DateUtils["dateUtils.ts\n(timezone-safe YYYY-MM-DD)"]
    CycleEngine["cycleEngine.ts\n(intervals · predictions · ovulation estimates)"]
    SharedTypes["types.ts"]
  end

  subgraph Backend["Backend — apps/api (Node.js node:http + TypeScript)"]
    Server["server.ts\n(binds 0.0.0.0:PORT, graceful shutdown)"]
    App["app.ts\n(routing · CORS · security headers)"]
    RateLimit["rateLimit.ts\n(in-memory fixed window)"]
    Validate["validation.ts\n(strict runtime payload checks)"]
    SupaAuth["supabaseAuth.ts\n(JWT verification + Admin delete)"]
    Filter["contextFilter.ts\n(defense-in-depth consent stripping)"]
    Safety["safety.ts\n(red-flag detection + system prompt)"]
    Providers["providers/\ngeminiProvider · openaiCompatibleProvider · unconfiguredProvider"]
  end

  subgraph Supabase["Supabase Mumbai (Managed PostgreSQL + Auth)"]
    GoTrue["Supabase Auth\n(/auth/v1/*)"]
    PostgREST["PostgREST API\n(/rest/v1/*)"]
    DB["PostgreSQL + RLS\nprofiles · period_records · daily_logs · ai_permissions"]
  end

  ExtAI["External AI Provider\n(Google Gemini / OpenAI-compatible)"]

  AuthGate --> Router
  AuthGate --> AuthUI
  AuthGate --> Onboard
  AuthGate --> Views
  AuthGate --> AskAI
  Views --> Shared
  AskAI --> Shared
  AuthGate --> WebLibs
  WebLibs -->|"direct HTTPS (anon key + user JWT)"| GoTrue
  WebLibs -->|"direct HTTPS (anon key + user JWT)"| PostgREST
  PostgREST --> DB
  WebLibs -->|"POST /api/companion/chat (Bearer JWT)\nDELETE /api/account (Bearer JWT)"| App
  Server --> App
  App --> RateLimit
  App --> SupaAuth --> GoTrue
  App --> Validate --> Filter --> Safety --> Providers --> ExtAI
```

---

## 2. Frontend Architecture (`apps/web`)

### Technology & Build
- **React 19 + TypeScript + Vite 8 + Tailwind CSS v4** (`@tailwindcss/vite`).
- Typography: **Fraunces** (serif display headings) and **Plus Jakarta Sans** (body/UI), loaded via Google Fonts in `apps/web/index.html`.
- Styling tokens live centrally in `apps/web/src/index.css` (`@theme` block).
- Local development uses `apps/web/vite.config.ts` to proxy `/api/*` to `http://localhost:3001`. Production builds resolve the backend URL via `VITE_API_BASE_URL` (in `companionApi.ts` and `cloudSync.ts`).

### Application Shell & Routing (`App.tsx` + `lib/routing.ts`)
- **No external router dependency:** Lightweight History API helpers parse and synchronize routes (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/onboarding`, `/dashboard`, `/history`, `/insights`, `/profile`, `/settings`, `/faqs`, `/ask-ai`, plus `/calendar` mapping to `/dashboard`).
- **Mandatory auth gate:** On startup, `App.tsx` checks `getSupabaseConfig()`:
  - If unconfigured → renders `AuthView` with a `Setup required` notice (no fake login, no dashboard fallback).
  - If configured with a stored session → enters `authBootstrapping` state and validates/refreshes the session against Supabase before mounting any protected component.
  - If signed out → redirects every protected route to `/login` (and handles `popstate` events continuously).
- **View organization (`src/components/`):**
  - `auth/` — `AuthView.tsx`
  - `onboarding/` — `OnboardingFlow.tsx` (4-step post-signup setup), `CycleSetupModal.tsx`, `WelcomeTourModal.tsx`
  - `layout/` — `Sidebar.tsx` (collapsible desktop rail + mobile drawer), `DashboardHeader.tsx`
  - `dashboard/` — `CycleOverviewCard.tsx`, `PeriodCalendar.tsx`, `SymptomLogger.tsx`, `PersonalJournalCard.tsx` *(plus unused legacy `LogPeriodModal.tsx`)*
  - `calendar/` — `CalendarView.tsx` (combines `PeriodCalendar`, selected-date summary, and `SymptomLogger`)
  - `history/` — `CycleHistoryView.tsx`
  - `insights/` — `InsightsView.tsx` (consumes `lib/insights.ts`)
  - `companion/` — `FloatingAICompanion.tsx`, `AICompanionView.tsx`, `AskAIConsentModal.tsx`
  - `faq/` — `FaqView.tsx` (consumes `data/faqData.ts`)
  - `settings/` — `MyProfileCard.tsx`, `AccountPrivacyCard.tsx`, `DataBackupCard.tsx`, `PrivacySettingsCard.tsx`
  - `ui/` — `Badge.tsx`, `Botanicals.tsx`, `Card.tsx`, `Icons.tsx`

### Client-Side Storage Isolation
All browser storage keys are intentionally separated so narrower deletion actions never wipe unrelated data:

| Key | Module | Contents | Synced to Cloud? |
| --- | --- | --- | --- |
| `period-tracker-data` | `lib/storage.ts` | Schema `v4` (`periodRecords`, `logsByDate`, `cyclePreferences`) | Yes (via `cloudSync.ts`) |
| `period-tracker-companion-v1` | `lib/companionStorage.ts` | Ask AI permissions, `consentCompleted`, threads/messages | Permissions only (`ai_permissions`) |
| `herspace-journal-v1` | `lib/journalStorage.ts` | Private date-associated personal journal notes | No (device-local; never sent to Ask AI) |
| `herspace-onboarding-v1` | `lib/onboardingStorage.ts` | Per-user onboarding completion/skip status & optional goal choices | No (device-local) |
| `herspace-auth-session` | `lib/supabaseClient.ts` | Active Supabase session tokens & user metadata | Managed by Supabase Auth |
| `herspace-cloud-migrated-users` | `lib/cloudMigration.ts` | Tracks which `user_id`s completed or declined local migration | No (device-local) |

`lib/storage.ts` also protects corrupted or future-schema data from accidental overwrites, performs `v1` → `v4` migrations on load/import without fabricating daily flow or end dates, and supports deep-cloned JSON export/import previews.

---

## 3. Shared Package (`packages/shared`)

Package name: **`@period-tracker/shared`** (compiled to `packages/shared/dist`, built **before** `apps/web` and `apps/api`).

- **`dateUtils.ts`:** Timezone-safe `YYYY-MM-DD` validation, UTC-midnight parsing/formatting, signed whole-day diffs, day addition, chronological comparison, and local today formatting (prevents off-by-one DST/timezone bugs).
- **`cycleEngine.ts`:** Pure, side-effect-free calculation functions:
  - Normalizes unsorted/duplicate period records and flags overlapping/invalid dates.
  - Calculates cycle intervals strictly between distinct period start dates (never intra-period days).
  - Computes inclusive period durations only when `endDate` is present.
  - Detects closely spaced start dates as non-destructive review suggestions (`findCloseStartGroups`).
  - Estimates next period window (`± variability` buffer) and optional ovulation/fertile window with explicit confidence labels (`insufficient`, `low`, `medium`, `high` — documented as historical consistency only, never medical proof).
- **`types.ts`:** Shared TypeScript contracts used identically by frontend, backend validation, and tests.

---

## 4. Backend Architecture (`apps/api`)

Package name: **`@period-tracker/api`** — built with Node's native `node:http` and `fetch` (**zero external runtime dependencies**).

- **`server.ts`:** Boots the server on `config.host` (`0.0.0.0` default for Render/container compatibility) and `config.port` (`process.env.PORT` or `3001`), handles `SIGINT`/`SIGTERM` graceful shutdown, and logs only non-sensitive startup metadata.
- **`config.ts`:** Parses and validates environment variables:
  - Normalizes `ALLOWED_ORIGINS` (trims whitespace, strips trailing slashes, rejects wildcard `*`).
  - Requires `https://` for remote `SUPABASE_URL` and `AI_BASE_URL` (allows plain `http://` only for `localhost`, `127.0.0.1`, `[::1]`).
  - Sets default models (`gemini-2.5-flash` for `gemini`, `gpt-4o-mini` for `openai-compatible`), request timeouts, rate-limit settings, and a strict `32 KB` request body limit.
- **`app.ts`:** Request router applying security headers on every response (`nosniff`, `DENY`, `same-origin`, `no-referrer`, `no-store`), exact-origin CORS allowlisting, `415`/`413`/`400`/`401`/`429`/`503` handling, and Bearer token verification before protected routes.
- **`rateLimit.ts`:** Dependency-free in-memory per-IP fixed-window rate limiter with lazy expired-bucket sweeping (`sweepThreshold = 1000`).
- **`validation.ts`:** Runtime validator for `POST /api/companion/chat` enforcing message length (`<= 2000`), history turns (`<= 12`, assistant turn `<= 4000`), valid `YYYY-MM-DD` dates via `@period-tracker/shared`, control-character stripping, explicit boolean permission flags, and array caps.
- **`supabaseAuth.ts`:**
  - `verifyAccessToken()` calls `GET ${SUPABASE_URL}/auth/v1/user` with `apikey: SUPABASE_ANON_KEY` and `Authorization: Bearer <user-jwt>`.
  - `deleteUser()` calls `DELETE ${SUPABASE_URL}/auth/v1/admin/users/:id` using `SUPABASE_SERVICE_ROLE_KEY`: sends `apikey` **only** for new `sb_secret_...` keys, and sends both `apikey` + `Authorization: Bearer` for legacy `service_role` JWTs.
- **`contextFilter.ts`:** Independent server-side defense-in-depth filter stripping any personal data category whose permission flag is not explicitly `true`, returning `usedContextSummary` flags for UI transparency.
- **`safety.ts`:** Regex-based detector for urgent physical red-flags and crisis language, plus system prompt builder instructing the model to stay educational, warm, non-diagnostic, and explicit when no user context is attached.
- **`providers/`:** Factory (`index.ts`) selecting `geminiProvider.ts`, `openaiCompatibleProvider.ts`, or `unconfiguredProvider.ts`.

---

## 5. Supabase Integration & Database Design

Migration: [`supabase/migrations/001_initial_herspace_schema.sql`](../supabase/migrations/001_initial_herspace_schema.sql)

- **Tables:**
  1. `public.profiles` (`user_id` PK → `auth.users` `ON DELETE CASCADE`)
  2. `public.period_records` (`id` UUID PK, `UNIQUE (user_id, start_date)`)
  3. `public.daily_logs` (composite PK `(user_id, log_date)`)
  4. `public.ai_permissions` (`user_id` PK, all 3 flags default `false`)
- **Triggers:**
  - `set_updated_at()` on `BEFORE UPDATE` across all 4 tables.
  - `handle_new_user()` (`SECURITY DEFINER`, `set search_path = public`) on `AFTER INSERT` of `auth.users` — creates default empty `profiles` row and opt-out `ai_permissions` row.
- **Row-Level Security (RLS):** Enabled on all 4 tables with 16 policies (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) enforcing `auth.uid() = user_id`.
- **Safe local → cloud migration (`cloudMigration.ts`):** When a newly signed-in user has an empty cloud account and valid local browser records exist, HerSpace displays an opt-in migration prompt. Uploads use idempotent upserts (`on_conflict`) and mark migration complete only after verified success — local data is never deleted on failure.

---

## 6. Gemini AI Integration & Ask AI Sequence

```mermaid
sequenceDiagram
  actor User
  participant UI as Ask AI Drawer (apps/web)
  participant Modal as AskAIConsentModal
  participant API as apps/api (/api/companion/chat)
  participant Supa as Supabase Auth
  participant Gemini as Gemini REST API

  User->>UI: Sends first message
  UI->>Modal: Opens privacy check (0/3 selected by default)
  User->>Modal: Chooses 0–3 permissions & clicks Continue
  Modal->>UI: Persists consentCompleted + selected flags
  UI->>UI: Filters context client-side (companionContext.ts)
  UI->>API: POST /api/companion/chat (Bearer JWT, message, history, permissions, context)
  API->>API: Rate limit + Content-Type + size check
  API->>Supa: GET /auth/v1/user (verify JWT)
  Supa-->>API: 200 OK (verified user)
  API->>API: Validate payload (validation.ts)
  API->>API: Re-filter context by permissions (contextFilter.ts)
  API->>API: Detect safety flags & build system prompt (safety.ts)
  API->>Gemini: POST generateContent (x-goog-api-key header, timeout)
  Gemini-->>API: Model reply
  API-->>UI: { reply, safetyNotice, usedContextSummary, disclaimer }
  UI-->>User: Renders reply + transparency caption
```

---

## 7. Authentication & Account Deletion Flow

```mermaid
sequenceDiagram
  actor User
  participant Web as apps/web (AuthView / App)
  participant Supa as Supabase Auth
  participant API as apps/api (DELETE /api/account)

  User->>Web: Opens /dashboard while signed out
  Web->>Web: resolveEffectiveRoute() -> /login (no protected UI mounted)
  User->>Web: Registers or signs in
  Web->>Supa: POST /auth/v1/signup or /token?grant_type=password
  Supa-->>Web: Email verification required OR Session (access + refresh JWT)
  Note over Web: Post-verification signup email remembered for optional OnboardingFlow
  Web->>Web: Stores session; hydrates cloud snapshot; unlocks routes

  User->>Web: Requests Delete Account & types "DELETE"
  Web->>API: DELETE /api/account (Authorization: Bearer <jwt>)
  API->>Supa: GET /auth/v1/user (verify caller identity)
  Supa-->>API: Verified user.id
  API->>Supa: DELETE /auth/v1/admin/users/:id (apikey or Bearer per key format)
  Supa-->>API: 200 OK (ON DELETE CASCADE removes all 4 tables)
  API-->>Web: { deleted: true }
  Web->>Web: Clears local storage keys & redirects to /login
```

---

## 8. Key Engineering Trade-offs

| Decision | Benefit | Trade-off |
| --- | --- | --- |
| Zero-dependency `node:http` backend | Minimal supply-chain surface, fast cold builds, easy to audit | Manual routing, CORS, and body parsing instead of Express/Fastify middleware |
| Direct `fetch` REST clients for Supabase & Gemini | Smaller bundle, transparent headers (`sb_secret_` handling), no SDK lock-in | Manual token refresh and PostgREST error mapping |
| History API routing (`lib/routing.ts`) | Zero router dependency, straightforward auth-guard logic | Manual SPA rewrite config required (`vercel.json`) |
| Separate `localStorage` keys | Narrower deletions never wipe unrelated data; clean schema isolation | Personal journal and AI chat history remain browser-local until synced |
| In-memory fixed-window rate limiter | Zero infrastructure cost for single-instance Render MVP | Resets on restart and does not share state across multiple replicas |

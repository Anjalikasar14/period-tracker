# HerSpace

*Your cycle, your space, your pace.*

A privacy-first, full-stack women's wellness & cycle tracking web application built with a soft botanical journal aesthetic, a timezone-safe shared cycle calculation engine, local-first browser storage, and a consent-gated **Ask AI** assistant.

> **Disclaimer:** Cycle forecasts, ovulation windows, and **Ask AI** responses are informational estimates for education and personal wellness only. They are **not** medical advice, diagnosis, treatment, or contraception guidance.

*(Note: The GitHub repository remains named `period-tracker` for continuity.)*

---

## Features

- **Unified Period Logging (`Log Period`):** Single inline tick/untick calendar selection flow with pre-ticked saved dates, diff preview, and explicit confirmation before modifying or removing existing periods.
- **Interactive Monthly Calendar:** Month navigation, `Today` jump, arrow-key roving focus, period start/end/ongoing highlighting, daily flow indicators (distinguishing explicit `No bleeding` from unlogged days), mood & symptom markers, and optional estimated ovulation/fertile windows.
- **Daily Check-In:** Per-date (`YYYY-MM-DD`) flow, mood, and symptom logging kept completely independent from period boundaries.
- **Cycle History:** Reverse-chronological read-only overview of logged periods, cycle intervals, and explicitly logged daily flow counts.
- **Insights:** Data-driven cycle statistics (average cycle length using up to 6 completed cycles, duration trends, flow distribution, symptom & mood frequency) with honest sample sizes and insufficient-history states.
- **My Profile & Preferences:** Optional display name, height/weight (strictly excluded from cycle/ovulation math), usual cycle/period defaults, regularity, and a toggle to show/hide estimated ovulation windows.
- **Local-First Persistence & Hardened Backups (Schema `v4`):**
  - Safe `v1` → `v4` runtime migrations without fabricating historical flow or period end dates.
  - Write-lock protection over corrupted/unsupported localStorage payloads with raw recovery copy download.
  - **Download my backup / Restore my backup:** Friendly non-technical UI wrapping portable JSON backup files with schema verification, skipped-record preview, and explicit full-replacement confirmation.
- **Collapsible Sidebar + Floating Ask AI:**
  - Desktop fixed left vertical rail (`220px` expanded / `68px` collapsed with tooltips) and mobile hamburger drawer.
  - Persistent bottom-right pill-shaped **Ask AI** button (with dismissible first-time tooltip) opening a right-side slide-over chat panel (`100dvh` on mobile, `420px` on desktop) that preserves draft, scroll, status, history, and permissions across navigation.
  - **Consent-gated context sharing:** Three independent opt-in permissions (Period history, Daily logs, Profile & preferences), all **OFF by default**, enforced on both client and server.
  - **Provider-independent backend:** Supports Google Gemini, OpenAI-compatible APIs (OpenAI, Groq, OpenRouter, Together, local Ollama/vLLM), or an honest unconfigured mode (`503 PROVIDER_NOT_CONFIGURED`).

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`) |
| **Backend API** | Node.js built-in `node:http` + TypeScript (zero runtime dependencies) |
| **Shared Engine** | TypeScript package (`@period-tracker/shared`) — timezone-safe `YYYY-MM-DD` utilities & cycle math |
| **Persistence** | Browser `localStorage` (schema `v4` tracker data; isolated `period-tracker-companion-v1` chat key) |
| **Testing** | Node.js built-in test runner (`node:test` + `node:assert/strict`) across all three workspaces |
| **Monorepo** | npm workspaces (`apps/web`, `apps/api`, `packages/shared`) |

---

## Architecture Overview

```mermaid
flowchart LR
  subgraph Browser["apps/web (React + Vite)"]
    UI["Dashboard · History · Insights · Profile · Settings"]
    Float["FloatingAICompanion\n(slide-over drawer)"]
    Ctx["companionContext.ts\n(client consent filter)"]
    Store["storage.ts (schema v4)\ncompanionStorage.ts"]
  end

  subgraph Shared["packages/shared"]
    Engine["dateUtils.ts · cycleEngine.ts"]
  end

  subgraph API["apps/api (Node.js + TS)"]
    HTTP["app.ts\nCORS · RateLimit · Validation · Security Headers"]
    Filter["contextFilter.ts\n(defense-in-depth)"]
    Safety["safety.ts\nred-flag detection + prompt"]
    Prov["providers/\nGemini · OpenAI-compatible · Unconfigured"]
  end

  External["External AI Provider\n(optional, server-side key only)"]

  UI --> Engine
  UI --> Store
  Float --> Ctx
  Float --> Store
  Ctx -->|"POST /api/companion/chat\n(Vite /api proxy in dev)"| HTTP
  HTTP --> Filter --> Safety --> Prov --> External
  HTTP --> Shared
```

### Repository Structure

```text
period-tracker/
├── apps/
│   ├── api/                         # Zero-dependency Node HTTP + TS API
│   │   ├── .env.example             # Server environment template
│   │   └── src/
│   │       ├── app.ts               # Routing, CORS, security headers, 413/415/429
│   │       ├── config.ts            # Env parsing & HTTPS base-URL validation
│   │       ├── contextFilter.ts     # Defense-in-depth server consent filter
│   │       ├── rateLimit.ts         # Fixed-window IP limiter with bucket sweep
│   │       ├── safety.ts            # Red-flag/crisis detector & system prompt
│   │       ├── server.ts            # Startup, error hook & graceful shutdown
│   │       ├── validation.ts        # Strict runtime payload validation
│   │       ├── providers/           # Gemini, OpenAI-compatible, Unconfigured
│   │       └── __tests__/           # Unit + HTTP integration tests
│   └── web/                         # React 19 + Vite + Tailwind v4 frontend
│       └── src/
│           ├── components/
│           │   ├── calendar/        # Expanded Dashboard CalendarView
│           │   ├── companion/       # FloatingAICompanion + AICompanionView
│           │   ├── dashboard/       # CycleOverviewCard, PeriodCalendar, SymptomLogger
│           │   ├── history/         # Read-only CycleHistoryView
│           │   ├── insights/        # Accessible charts & stats
│           │   ├── layout/          # Collapsible Sidebar + DashboardHeader
│           │   ├── onboarding/      # Optional CycleSetupModal
│           │   ├── settings/        # DataBackupCard, MyProfileCard, PrivacySettingsCard
│           │   └── ui/              # Card, Badge, Icons, hand-drawn Botanicals
│           ├── hooks/               # useDialogFocus, useInlineConfirmFocus
│           └── lib/                 # storage, periodSelection, insights, companion*
└── packages/
    └── shared/                      # @period-tracker/shared (date utils & cycle math)
        └── src/
            ├── dateUtils.ts
            ├── cycleEngine.ts
            ├── types.ts
            └── __tests__/
```

---

## Getting Started

### Prerequisites

- **Node.js 22+** (tested on Node 24 — uses native `node:test` and `--env-file-if-exists`)
- **npm 10+**

### 1. Install dependencies

```bash
npm install
```

### 2. Build the shared package (first time)

```bash
npm --workspace=@period-tracker/shared run build
```

### 3. Configure the backend (optional for core tracking; required for live AI replies)

```bash
cp apps/api/.env.example apps/api/.env
```

Edit `apps/api/.env` locally (never commit it):

```env
PORT=3001
ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
AI_PROVIDER=gemini          # none | gemini | openai-compatible
AI_API_KEY=your_api_key_here
AI_MODEL=                   # optional (defaults: gemini-2.5-flash | gpt-4o-mini)
AI_BASE_URL=                # optional, OpenAI-compatible only (https:// required; http:// only for localhost)
AI_TIMEOUT_MS=20000
RATE_LIMIT_MAX_REQUESTS=20
RATE_LIMIT_WINDOW_MS=60000
```

> **Provider recommendation:** For a student/solo portfolio project, **Google Gemini** (`AI_PROVIDER=gemini`, default `gemini-2.5-flash`) is the easiest starting point because of its simple API key setup and generous free tier. For zero external data egress during development, point `AI_PROVIDER=openai-compatible` at a local **Ollama** endpoint (`AI_BASE_URL=http://localhost:11434/v1`).

### 4. Run both servers

In **Terminal 1** (Backend API on `http://localhost:3001`):

```bash
npm --workspace=@period-tracker/api run dev
```

In **Terminal 2** (Frontend Vite dev server on `http://localhost:5173`, proxying `/api` → `:3001`):

```bash
npm --workspace=web run dev
```

The tracker works fully offline/local-first without an AI key; **Ask AI** honestly shows **Not configured** (`503 PROVIDER_NOT_CONFIGURED`) until a provider key is set in `apps/api/.env`.

---

## Testing & Quality Checks

```bash
# Shared cycle engine & date utilities
npm --workspace=@period-tracker/shared test

# API validation, consent filter, safety, provider adapters & HTTP integration
npm --workspace=@period-tracker/api test

# Frontend storage/migration, backup safety, context filtering & nav tests
npm --workspace=web test

# Production build & linting
npm --workspace=web run build
npm --workspace=web run lint
```

---

## Privacy & Security Model

- **Local-first, no silent cloud sync:** Period records, daily check-ins, and profile preferences live strictly in your browser (`localStorage`, key `period-tracker-data`, schema `v4`). Data is **not** encrypted at rest in `localStorage` — users are informed clearly in Settings and can export/erase data anytime.
- **Isolated AI chat storage:** Companion history and permission toggles live under a separate key (`period-tracker-companion-v1`, capped at 60 messages) so clearing chat never touches period records.
- **Dual-layer opt-in consent:** All three context permissions default to `false`. Disallowed categories are omitted by `companionContext.ts` on the client **and** stripped again by `contextFilter.ts` on the server before reaching the system prompt.
- **Zero frontend secrets:** API keys live strictly in `apps/api/.env`, are sent via headers (`x-goog-api-key` or `Authorization: Bearer`), and are never logged or returned in error responses.
- **Transport & HTTP hardening:** `ALLOWED_ORIGINS` exact allowlist (wildcard `*` ignored), `Content-Type: application/json` enforcement (`415`), `32 KB` body limit (`413`), per-IP rate limiting with expired-bucket sweep (`429`), provider request timeouts (`504`), HTTPS enforcement for remote `AI_BASE_URL` values, and security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Cross-Origin-Resource-Policy`, `Referrer-Policy`, `Cache-Control: no-store`).
- **Medical safety guardrails:** Keyword detection flags urgent bleeding, crisis, or emergency language with an immediate care notice — even when the AI provider is unconfigured (`503`).
- **External requests disclosure:** Typography uses Google Fonts (`Lora` and `DM Sans`) loaded by the browser.

---

## Screenshots

> Add desktop and mobile screenshots here once captured from your local browser (`docs/screenshots/`):
>
> - Dashboard & unified `Log Period` calendar selection mode
> - Collapsed vs expanded left sidebar
> - Floating **Ask AI** pill button, first-time tooltip & slide-over chat drawer (desktop & mobile)
> - Cycle History, Insights, My Profile & Settings (Backup/Restore)

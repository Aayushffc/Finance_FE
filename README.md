# FinSight web application

`Finance_FE` is the browser application for FinSight. It is built with Next.js App Router, React, and TypeScript and connects to the FastAPI service in [`../Financial/`](../Financial/README.md). The browser presents financial data and workflows; the backend remains responsible for authentication, authorization, ledger calculations, integrations, imports, and persistence.

This README is the frontend developer start page. For user instructions see the [user guide](docs/USER_GUIDE.md). For implementation and data-flow details see the [frontend architecture guide](docs/FRONTEND_ARCHITECTURE.md).

## Product areas

| Route | What users do there |
|---|---|
| `/` | Review balances, spending/income trends, categories, recent activity, and available financial signals. |
| `/assistant` | Ask questions, manage conversations, review sources and tool evidence, and request supported transaction recording. |
| `/transactions` | Search and manage the ledger, merchant identities, categories, and transaction classification. |
| `/accounts` | Review bank/cash/wallet accounts, credit cards and cycle details, transfers, and settlements. |
| `/statements` | Upload bank/card CSV or PDF statements, preview rows, import approved rows, inspect history, and reconcile. |
| `/connections` | Connect Gmail read-only, configure and monitor sync/backfill jobs, and inspect job diagnostics. |
| `/review-queue` | Review extracted financial candidates and uncertain transaction matches. |
| `/recurring` | Manage recurring rules, detection, and expected upcoming activity. |
| `/documents` | Add supported documents, inspect indexing, search text, and review citations. |
| `/settings` | Edit profile defaults and review API/database health and AI process metrics. |
| `/login`, `/auth/callback` | Sign in, register, and finish the supported Google sign-in flow. |

Navigation and labels may change as product workflows evolve. The [user guide](docs/USER_GUIDE.md) describes the current behavior and important data rules in more detail.

## Requirements

- Node.js and npm compatible with the Next.js version in [`package.json`](package.json).
- A running FinSight backend and PostgreSQL database for authenticated product workflows.
- The backend and worker environment when using imports, Gmail synchronization, or other queued jobs.

## Local development

### Configure the API URL

Copy `.env.example` to `.env.local` and set the public API address:

```dotenv
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000
NEXT_PUBLIC_API_V1_PREFIX=/api/v1
NEXT_PUBLIC_APP_NAME="FinSight AI"
```

Only use `NEXT_PUBLIC_*` values for settings safe to expose in browser code. Never put API secrets, database credentials, OAuth client secrets, or model-provider keys in this file.

### Start the backend services

In a terminal from `Financial/`, prepare the backend and start the API:

```powershell
uv sync
Copy-Item .env.example .env
# Configure Financial/.env, then:
uv run alembic upgrade head
uv run dev
```

For statement preview/import and Gmail backfill, start the worker in a second backend terminal:

```powershell
uv run finance worker
```

The API is typically at `http://127.0.0.1:8000`. Its generated API reference is at `/docs`. The worker is a separate process and must share the API's database and compatible backend configuration.

### Install and run the web application

From `Finance_FE/`:

```powershell
npm install
npm run dev
```

Open `http://127.0.0.1:3000`. Stop the development server with `Ctrl+C`.

## Available scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Run Next.js locally at `127.0.0.1:3000`. |
| `npm run typecheck` | Run TypeScript validation without emitting files. |
| `npm run build` | Create a production build. |
| `npm start` | Serve the previously built application locally. |

## Frontend structure

| Location | Responsibility |
|---|---|
| `src/app/` | Route pages and layouts for dashboard, assistant, ledger, accounts, statements, and related areas. |
| `src/components/layout/` | Authenticated application shell, navigation, page headings, and shared layout. |
| `src/components/providers/` | Authentication context and React Query provider/configuration. |
| `src/components/ui/` | Shared buttons, cards, inputs, dropdowns, tables, alerts, and loading/empty states. |
| `src/components/<feature>/` | Components scoped to statements, accounts, assistant, documents, transactions, connections, and other features. |
| `src/lib/api.ts` | Authenticated API client and typed wrappers for most endpoints. |
| `src/lib/statementImportApi.ts` | Statement job API helpers. |
| `src/lib/statementDraftStore.ts` | User-keyed statement draft metadata and IndexedDB file-byte storage. |
| `src/types/api.ts` | TypeScript contracts corresponding to backend request and response schemas. |
| `docs/` | User workflows and frontend implementation documentation. |

See [Frontend architecture](docs/FRONTEND_ARCHITECTURE.md) for the route map, authentication lifecycle, cache behavior, job polling, and conventions for adding features.

## Data flow and UI expectations

The API is the source of truth. The frontend sends authenticated requests, renders API responses, and invalidates React Query caches after successful writes. Do not calculate authoritative balances or spending totals only in the browser; use backend responses so account, currency, transfer, and card rules remain consistent.

An accepted background job is not a completed import. Statement and Gmail workflows save a job ID, show its state, and wait for the worker's terminal result. Statement draft metadata lets a user return to an active job after changing routes or refreshing. Uploaded file bytes may be held in browser IndexedDB while the draft is active; reset or completion clears the draft. The exact behavior is documented in the [user guide](docs/USER_GUIDE.md#statements) and [frontend architecture](docs/FRONTEND_ARCHITECTURE.md#background-statement-import-in-the-browser).

When adding or changing a feature:

1. Confirm the backend route, validation rules, and response schema.
2. Update or reuse the API wrapper and TypeScript contract.
3. Keep server-owned data in React Query and temporary form interaction in component state.
4. Provide loading, empty, success, and recoverable error states.
5. Invalidate affected query keys only after a write or queued job completes successfully.
6. If work is asynchronous, persist/resume its job ID and explain pending versus completed state.
7. Update this README's route map or the user guide when user-facing behavior changes, and update the architecture guide when data flow changes.

## Authentication and browser data

The app restores the signed-in session from the `finsight_access_token` browser localStorage key, validates the session with the backend, and sends the token as a bearer credential. Sign-out clears the token. The frontend does not own account-level authorization; every backend request must independently enforce user scope.

Statement drafts are intentionally user-scoped so a user can resume a queued job. On shared devices, sign out and clear browser storage after use. Avoid logging tokens, file contents, passwords, transaction details, or other sensitive values in components or browser console output.

## Deployment

For self-hosted Docker deployment alongside the backend, worker, and PostgreSQL (`pgvector`), see the root [Docker & `.env` Setup Guide](../DOCKER_AND_ENV_SETUP.md) and [`Dockerfile`](Dockerfile).

When building or deploying the frontend standalone, configure these build-time public variables:

| Variable | Example | Notes |
|---|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | `http://localhost:8000` | Browser-reachable origin for the FastAPI service (embedded at build time). |
| `NEXT_PUBLIC_API_V1_PREFIX` | `/api/v1` | Versioned API prefix. |
| `NEXT_PUBLIC_APP_NAME` | `FinSight AI` | Browser-visible app name. |

After changing `NEXT_PUBLIC_*` environment values, rebuild the frontend image/bundle. Configure backend `CORS_ORIGINS` and `FRONTEND_URL` for the actual frontend origin. Google OAuth callback URLs belong to the backend domain. Run and monitor the backend worker separately; deploying the web app does not run queued imports.

## Troubleshooting

| Symptom | Check |
|---|---|
| API requests fail | Confirm the API is running and `NEXT_PUBLIC_API_BASE_URL` plus the version prefix are correct. Inspect browser network errors and backend logs. |
| Browser reports CORS | Add the exact frontend origin to backend `CORS_ORIGINS` and restart/redeploy the backend. |
| Login returns to the login page | Check token/session expiry, backend health, and the browser's stored session. |
| Statement remains queued | Confirm the backend worker is running and can connect to the same database as the API. |
| Data appears stale after a write | Wait for any job to finish, confirm its terminal status, and verify the mutation invalidates the relevant query keys. |
| Typecheck or build fails | Run `npm run typecheck` or `npm run build` from this directory and inspect the first TypeScript/build error. |

## Related documentation

- [Frontend documentation hub](docs/README.md)
- [User guide](docs/USER_GUIDE.md)
- [Frontend architecture](docs/FRONTEND_ARCHITECTURE.md)
- [Backend project overview](../Financial/docs/PROJECT_OVERVIEW.md)
- [Backend docs and architecture hub](../Financial/docs/README.md)
- [Nontechnical project overview](../README.md)

# Frontend architecture

The frontend is a Next.js App Router application in `Finance_FE/src`. It is a browser client for the FastAPI API; business rules, access control, balances, categorization, and persistence live on the backend.

## Layers and key files

| Layer | Location | Responsibility |
|---|---|---|
| App routes/layout | `src/app/` | Pages for dashboard, assistant, accounts, transactions, statements, recurring, connections, review queue, documents, settings, and auth |
| Shared shell | `src/components/layout/AppShell.tsx` | Authenticated route frame, left navigation, user profile, sign-out, page title |
| Auth and server state | `src/components/providers/AppProviders.tsx` | Auth context and React Query client/defaults |
| API client | `src/lib/api.ts` | API root, bearer token, JSON/error handling, typed endpoint wrappers |
| Statement client/state | `src/lib/statementImportApi.ts`, `statementDraftStore.ts` | Durable statement job endpoints, user-keyed draft metadata, browser IndexedDB file draft |
| API contracts | `src/types/api.ts` | TypeScript request/response shapes aligned with backend schemas |
| Reusable UI | `src/components/ui/` | Buttons, forms, cards, badges, dropdowns, drawers, loading/error states |
| Feature components | `src/components/{accounts,assistant,documents,statements,transactions,...}/` | Reusable workflows within route pages |

## Authentication and requests

`AuthProvider` restores the `finsight_access_token` from browser localStorage, calls `/auth/me`, and exposes the user/session to client routes. Login/register/Google callback stores the JWT; logout clears it. `AppShell` redirects unauthenticated users to `/login` after session loading.

`requestJson` constructs `${NEXT_PUBLIC_API_BASE_URL}${NEXT_PUBLIC_API_V1_PREFIX}`, adds the bearer token, disables browser HTTP cache, parses the API's structured error shape, and throws `ApiClientError` with status/code/details/request ID. Do not add secrets to `NEXT_PUBLIC_*` variables: they are embedded in the browser bundle.

## Server state and refresh

React Query is initialized in `AppProviders` with a 30-second stale time, one retry, and no automatic refetch on window focus. Page queries use stable keys; mutations invalidate related prefixes. After a statement commit job completes, the wizard waits for invalidation of statements, accounts, transactions, merchants, dashboard, categories, documents, and attachment queries before reporting completion/navigation.

If a feature adds or changes persisted data, document which query keys it invalidates. Prefer invalidation after the backend commit result, not when the job is merely accepted. A queued job's `202` response is not the final data result.

## Background statement import in the browser

`StatementImportWizard` always uses the background-job API for CSV/PDF preview, Gmail attachment password retries, and commit. It polls `GET /statements/import/jobs/{job_id}` every two seconds while pending/running, stops at a terminal state, applies a completed preview, or invalidates caches and reports the commit result.

The wizard persists draft metadata and active job IDs under a key containing the current user's ID. File bytes are kept in IndexedDB rather than localStorage because of size. This lets the wizard reconstruct itself after navigation/reload. Reset/import clears the draft. The job itself is durable in PostgreSQL, so the browser can resume polling after remount; the backend worker must still be running to process it.

## Main route ownership

| Route | Page |
|---|---|
| `/` | Dashboard charts, balances, categories, recent transactions |
| `/assistant` | Conversation list, chat, answers and evidence display |
| `/transactions` | Ledger, merchant catalog, category tooling |
| `/accounts` | Accounts, card cycle summaries, transfers/settlements |
| `/statements` | Statement upload, Gmail attachments, statement history/reconciliation |
| `/connections` | Gmail OAuth connection, sync jobs, progress |
| `/review-queue` | Extracted email candidates and match decisions |
| `/recurring` | Rules, detection, upcoming forecast |
| `/documents` | Document ingest, attachment actions, RAG search/query, citations |
| `/settings` | Profile preferences and health/AI observability |
| `/login`, `/auth/callback` | Local auth and Google sign-in callback |

## UI behavior conventions

- Pages compose `AppShell`, feature components, and shared loading/error/empty views.
- Buttons that write should explain the resulting domain action. Preview operations should make it clear when they do not persist ledger data.
- Category/rule previews should distinguish test input from saved rule/category writes.
- Use `src/types/api.ts` types rather than duplicating endpoint contracts in components.
- Keep filenames, password values, credentials, and transaction form data in state only as long as needed. Statement drafts are an intentional exception for resumability and are cleared on cancel/import.
- Use local formatting helpers in `src/lib/utils.ts` for currency/date output; do not hand-roll inconsistent conversions in individual page components.

## Changing a page or endpoint

1. Confirm the backend API response and schema first.
2. Add/update the TypeScript type and API wrapper.
3. Keep page state local unless multiple routes need it; use React Query for server-owned data.
4. Define success/error/empty/loading states and invalidate queries after persisted changes.
5. If work is queued, persist the job ID and poll its terminal status; do not treat queue acceptance as completion.
6. Update [user guide](USER_GUIDE.md) for changed user-facing behavior and the backend docs for domain changes.

TypeScript validation command: `npm run typecheck`. Build command: `npm run build`.

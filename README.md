# FinSight AI frontend

`Finance_FE` is the Next.js App Router and TypeScript web application for the FinSight API in `Financial/`.

## Local development

Requirements: Node.js/npm and a running backend/PostgreSQL database. Configure the API base URL in `.env.local` (copy from `.env.example`):

```dotenv
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000
NEXT_PUBLIC_API_V1_PREFIX=/api/v1
NEXT_PUBLIC_APP_NAME="FinSight AI"
```

Start the backend from `Financial/` in separate terminals:

```powershell
uv sync
uv run alembic upgrade head
uv run dev
```

Start its durable worker too; statement previews/imports and queued Gmail backfills depend on it:

```powershell
uv run finance worker
```

Then, from `Finance_FE/`:

```powershell
npm install
npm run dev
```

Open `http://127.0.0.1:3000`. The API is `http://127.0.0.1:8000`; OpenAPI/Swagger is at `/docs`. The root [`README.md`](../README.md) gives a combined startup sequence.

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start Next.js on `127.0.0.1:3000` |
| `npm run typecheck` | Run TypeScript without emitting files |
| `npm run build` | Create a production Next.js build |
| `npm start` | Serve the production build locally |

## Frontend documentation

- [User guide](docs/USER_GUIDE.md) — dashboard, assistant, transactions, accounts, statements, connections, review queue, recurring, and documents.
- [Frontend architecture](docs/FRONTEND_ARCHITECTURE.md) — auth, API client, React Query, background jobs, route map, and implementation conventions.
- [Documentation index](docs/README.md).
- [Backend documentation](../Financial/docs/README.md) — API, data model, AI, RAG, ingestion, and statement import details.

## Deploy on Vercel

Deploy this frontend separately from the FastAPI backend. Select `Finance_FE` as the Vercel project root directory. Set these public environment variables for each Vercel environment:

| Name | Example |
|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | `https://<your-api-domain>` |
| `NEXT_PUBLIC_API_V1_PREFIX` | `/api/v1` |
| `NEXT_PUBLIC_APP_NAME` | `FinSight AI` |

The `NEXT_PUBLIC_` prefix means a value is included in browser code; never put secrets there. Redeploy after changing them. Configure the backend's `CORS_ORIGINS` with the exact frontend origin and set `FRONTEND_URL` for OAuth redirects. Google OAuth callback URLs belong to the backend domain, not Vercel. The worker is a separate backend process/service and must be deployed separately from the frontend.

## Data and browser storage

The API is the source of truth. The browser stores the JWT in localStorage and uses it as a bearer token. Statement drafts are scoped by signed-in user; draft metadata is kept in localStorage and selected upload bytes in IndexedDB to resume background jobs. Cancel/import clears the draft. On shared devices, sign out and clear browser data.

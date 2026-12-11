# FinSight AI — Frontend (`Finance_FE`)

Next.js App Router + TypeScript test console for the FinSight FastAPI backend (`d:\FDE_Training\Financial`).

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Ensure `.env.local` points to your FastAPI backend (already prefilled):

   ```env
   NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000
   NEXT_PUBLIC_API_V1_PREFIX=/api/v1
   NEXT_PUBLIC_APP_NAME="FinSight AI"
   ```

3. Start the backend (`d:\FDE_Training\Financial`):

   ```powershell
   uv run dev
   ```

4. Start the frontend (`d:\FDE_Training\Finance_FE`):

   ```powershell
   npm run dev
   ```

5. Open `http://127.0.0.1:3000`.

## Deploy on Vercel

1. Push this repository to GitHub and import it into Vercel. Vercel detects the
   Next.js app automatically; keep the root directory at the repository root
   and use the default install, build, and output settings.
2. In the Vercel project's **Settings → Environment Variables**, add:

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_API_BASE_URL` | `https://financial-5s1h.onrender.com` |
   | `NEXT_PUBLIC_API_V1_PREFIX` | `/api/v1` |

   These `NEXT_PUBLIC_` values are included in the browser bundle, so do not put
   secrets in them. Set them for each Vercel environment you use and redeploy
   after changing them.
3. Configure the backend API's `CORS_ORIGINS` as
   `["https://finance-fe-seven.vercel.app"]` and `FRONTEND_URL` as
   `https://finance-fe-seven.vercel.app` for OAuth redirects back to the UI. Do not
   use the API or worker URL for either setting. The frontend deployment does not
   deploy the FastAPI backend; the backend must be hosted and reachable separately.

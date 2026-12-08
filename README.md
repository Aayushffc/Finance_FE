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

"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Database,
  ExternalLink,
  Mail,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";

import {
  ApiClientError,
  BACKEND_ORIGIN,
  disconnectConnection,
  fetchDbHealth,
  fetchHealth,
  listConnections,
  startGmailConnect,
  verifyGmailConnection,
} from "@/lib/api";
import type {
  ConnectionStatus,
  DbHealthResponse,
  FinancialConnection,
  GmailProfileVerifyResponse,
  HealthResponse,
} from "@/types/integration";

const STATUS_BADGE: Record<ConnectionStatus, string> = {
  active: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  pending: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  expired: "bg-orange-500/15 text-orange-300 border-orange-500/30",
  revoked: "bg-slate-700/40 text-slate-300 border-slate-600",
  error: "bg-rose-500/15 text-rose-300 border-rose-500/30",
};

function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function IntegrationsDashboard() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [dbHealth, setDbHealth] = useState<DbHealthResponse | null>(null);
  const [dbError, setDbError] = useState<string | null>(null);

  const [connections, setConnections] = useState<FinancialConnection[]>([]);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [busyConnectionId, setBusyConnectionId] = useState<string | null>(null);

  const [loginHint, setLoginHint] = useState("");
  const [banner, setBanner] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [verifyResult, setVerifyResult] = useState<GmailProfileVerifyResponse | null>(null);
  const [lastPayload, setLastPayload] = useState<unknown>(null);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setHealthError(null);
    setDbError(null);

    const [healthRes, dbRes, connRes] = await Promise.allSettled([
      fetchHealth(),
      fetchDbHealth(),
      listConnections(),
    ]);

    if (healthRes.status === "fulfilled") {
      setHealth(healthRes.value);
    } else {
      setHealth(null);
      setHealthError(
        healthRes.reason instanceof Error ? healthRes.reason.message : "Health check failed",
      );
    }

    if (dbRes.status === "fulfilled") {
      setDbHealth(dbRes.value);
    } else {
      setDbHealth(null);
      setDbError(dbRes.reason instanceof Error ? dbRes.reason.message : "DB check failed");
    }

    if (connRes.status === "fulfilled") {
      setConnections(connRes.value.items);
      setLastPayload(connRes.value);
    } else {
      const errMsg =
        connRes.reason instanceof Error ? connRes.reason.message : "Failed to load connections";
      setBanner((prev) => prev ?? { kind: "error", text: errMsg });
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const connected = params.get("gmail_connected");
    const email = params.get("email");
    const gmailError = params.get("gmail_error");

    if (connected === "1") {
      setBanner({
        kind: "success",
        text: `Connected Gmail account${email ? `: ${email}` : ""}. Tokens are encrypted in PostgreSQL.`,
      });
      window.history.replaceState({}, "", window.location.pathname);
    } else if (gmailError) {
      setBanner({ kind: "error", text: gmailError });
      window.history.replaceState({}, "", window.location.pathname);
    }

    void refreshAll();
  }, [refreshAll]);

  async function handleConnectGmail() {
    setConnecting(true);
    setBanner(null);
    try {
      const nextUrl = `${window.location.origin}${window.location.pathname}`;
      const res = await startGmailConnect({ loginHint, nextUrl });
      setLastPayload(res);
      window.location.assign(res.authorization_url);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "gmail_oauth_not_configured") {
        setBanner({
          kind: "error",
          text: "Google OAuth is not configured on the backend yet. Add GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET in Financial/.env and restart uv run dev.",
        });
      } else {
        setBanner({
          kind: "error",
          text: err instanceof Error ? err.message : "Failed to start Gmail OAuth flow.",
        });
      }
      setConnecting(false);
    }
  }

  async function handleVerify(connectionId: string) {
    setBusyConnectionId(connectionId);
    setBanner(null);
    try {
      const result = await verifyGmailConnection(connectionId);
      setVerifyResult(result);
      setLastPayload(result);
      setBanner({
        kind: "success",
        text: `Verified ${result.account_email} (${result.messages_total} messages, token_refreshed=${String(result.token_refreshed)}).`,
      });
      await refreshAll();
    } catch (err) {
      setBanner({
        kind: "error",
        text: err instanceof Error ? err.message : "Verification failed.",
      });
      await refreshAll();
    } finally {
      setBusyConnectionId(null);
    }
  }

  async function handleDisconnect(connectionId: string) {
    setBusyConnectionId(connectionId);
    setBanner(null);
    try {
      const result = await disconnectConnection(connectionId);
      setLastPayload(result);
      setVerifyResult((prev) => (prev?.connection_id === connectionId ? null : prev));
      setBanner({
        kind: "success",
        text: `${result.message} (remote_revoked=${String(result.remote_revoked)})`,
      });
      await refreshAll();
    } catch (err) {
      setBanner({
        kind: "error",
        text: err instanceof Error ? err.message : "Disconnect failed.",
      });
    } finally {
      setBusyConnectionId(null);
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <header className="mb-8 flex flex-col gap-4 border-b border-slate-800 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
            FinSight AI · Dev Test Console
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Backend Health &amp; Gmail OAuth
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Connected to <code className="text-slate-200">{BACKEND_ORIGIN}</code>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <a
            href={`${BACKEND_ORIGIN}/docs`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-800"
          >
            Swagger Docs <ExternalLink className="h-4 w-4" />
          </a>
          <button
            type="button"
            onClick={() => void refreshAll()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-2 text-sm font-medium text-slate-100 transition hover:bg-slate-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </header>

      {banner && (
        <div
          className={`mb-6 flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            banner.kind === "success"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
              : "border-rose-500/30 bg-rose-500/10 text-rose-200"
          }`}
        >
          <div className="flex items-start gap-2.5">
            {banner.kind === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs opacity-70 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Status Cards */}
      <section className="mb-8 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-sm font-medium text-slate-300">
              <Activity className="h-4 w-4 text-sky-400" />
              FastAPI Service
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                health
                  ? "bg-emerald-500/15 text-emerald-300"
                  : "bg-rose-500/15 text-rose-300"
              }`}
            >
              {health ? `OK · v${health.version}` : "Unavailable"}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            {health ? health.service : (healthError ?? "Checking /api/v1/health...")}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-sm font-medium text-slate-300">
              <Database className="h-4 w-4 text-violet-400" />
              Neon PostgreSQL
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                dbHealth
                  ? "bg-emerald-500/15 text-emerald-300"
                  : "bg-rose-500/15 text-rose-300"
              }`}
            >
              {dbHealth ? dbHealth.database : "Disconnected"}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            {dbHealth
              ? "SELECT 1 succeeded against Neon finance database."
              : (dbError ?? "Checking /api/v1/health/db...")}
          </p>
        </div>
      </section>

      {/* Connect Gmail Card */}
      <section className="mb-8 rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="inline-flex items-center gap-2 text-lg font-semibold text-white">
              <Mail className="h-5 w-5 text-emerald-400" />
              Connect Gmail via Google OAuth
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Authorizes read-only Gmail access (`gmail.readonly`), encrypts access &amp; refresh
              tokens with Fernet, and redirects back here.
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <input
            type="email"
            value={loginHint}
            onChange={(e) => setLoginHint(e.target.value)}
            placeholder="Optional Gmail login hint (e.g. you@gmail.com)"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void handleConnectGmail()}
            disabled={connecting}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            <Mail className="h-4 w-4" />
            {connecting ? "Redirecting to Google..." : "Connect Gmail"}
          </button>
        </div>
      </section>

      {/* Connected Accounts */}
      <section className="mb-8">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">
            Connected Accounts ({connections.length})
          </h2>
        </div>

        {connections.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/30 p-8 text-center text-sm text-slate-400">
            {loading
              ? "Loading connections..."
              : "No Gmail accounts connected yet. Click Connect Gmail above to test the OAuth flow."}
          </div>
        ) : (
          <div className="space-y-4">
            {connections.map((conn) => {
              const isBusy = busyConnectionId === conn.id;
              return (
                <div
                  key={conn.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/70 p-5"
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="text-base font-semibold text-white">
                          {conn.account_email ?? conn.display_name ?? conn.id}
                        </span>
                        <span className="rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 text-xs uppercase text-slate-300">
                          {conn.provider}
                        </span>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-xs font-medium capitalize ${
                            STATUS_BADGE[conn.status]
                          }`}
                        >
                          {conn.status}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-xs text-slate-500">{conn.id}</p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void handleVerify(conn.id)}
                        disabled={isBusy || conn.status === "revoked"}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-200 transition hover:bg-sky-500/20 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Verify Live Profile
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDisconnect(conn.id)}
                        disabled={isBusy || conn.status === "revoked"}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-200 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Disconnect
                      </button>
                    </div>
                  </div>

                  <dl className="mt-4 grid gap-3 border-t border-slate-800 pt-4 text-xs sm:grid-cols-4">
                    <div>
                      <dt className="text-slate-500">Refresh Token</dt>
                      <dd className="mt-0.5 text-slate-200">
                        {conn.has_refresh_token ? "Stored (encrypted)" : "None"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Token Expires</dt>
                      <dd className="mt-0.5 text-slate-200">{formatDate(conn.token_expires_at)}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Gmail History Cursor</dt>
                      <dd className="mt-0.5 font-mono text-slate-200">
                        {conn.sync_cursor ?? "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Last Synced</dt>
                      <dd className="mt-0.5 text-slate-200">{formatDate(conn.last_synced_at)}</dd>
                    </div>
                  </dl>

                  {conn.last_error && (
                    <p className="mt-3 rounded-lg bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                      Last error: {conn.last_error}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Live Verification Output & Raw API Inspector */}
      {verifyResult && (
        <section className="mb-8 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-5">
          <h3 className="text-sm font-semibold text-emerald-300">
            Live Gmail Profile Verification
          </h3>
          <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-4">
            <div>
              <dt className="text-slate-400">Account</dt>
              <dd className="mt-0.5 font-medium text-white">{verifyResult.account_email}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Total Messages</dt>
              <dd className="mt-0.5 font-medium text-white">{verifyResult.messages_total}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Total Threads</dt>
              <dd className="mt-0.5 font-medium text-white">{verifyResult.threads_total}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Token Auto-Refreshed</dt>
              <dd className="mt-0.5 font-medium text-white">
                {verifyResult.token_refreshed ? "Yes" : "No"}
              </dd>
            </div>
          </dl>
        </section>
      )}

      <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Latest Backend Response
        </h3>
        <pre className="mt-3 max-h-64 overflow-auto rounded-lg bg-slate-950 p-3 text-xs text-slate-300">
          {JSON.stringify(lastPayload, null, 2)}
        </pre>
      </section>
    </main>
  );
}

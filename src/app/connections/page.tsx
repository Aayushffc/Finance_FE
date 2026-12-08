"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  CheckCircle2,
  DatabaseZap,
  ExternalLink,
  Landmark,
  Layers,
  Mail,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";

import { BackfillProgressBanner } from "@/components/connections/BackfillProgressBanner";
import { SyncJobsTable, jobStatusTone } from "@/components/connections/SyncJobsTable";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/providers/AppProviders";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dropdown, type DropdownOption } from "@/components/ui/dropdown";
import { Input, Label } from "@/components/ui/input";
import { EmptyState, ErrorAlert, LoadingSkeleton } from "@/components/ui/state-views";
import {
  ApiClientError,
  disconnectConnection,
  enqueueGmailBackfill,
  getSyncState,
  listConnections,
  listIngestionJobs,
  retryIngestionJob,
  startGmailConnect,
  syncGmailMessages,
  verifyGmailConnection,
} from "@/lib/api";
import { formatDateTime, formatRelativeTime } from "@/lib/utils";
import type {
  GmailProfileVerifyResponse,
  GmailSyncSummaryResponse,
} from "@/types/api";

const LOOKBACK_OPTIONS: DropdownOption<string>[] = [
  { value: "30", label: "Last 30 days (1 month)", description: "Fast recent alerts" },
  { value: "90", label: "Last 90 days (3 months)", description: "Recommended starter backfill" },
  { value: "180", label: "Last 180 days (6 months)", description: "Half-year history" },
  { value: "365", label: "Last 365 days (1 year)", description: "Full annual backfill" },
];

function ConnectionsContent() {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const { user } = useAuth();

  const [loginHint, setLoginHint] = useState("");
  const [lookbackDays, setLookbackDays] = useState("90");
  const [maxMessages, setMaxMessages] = useState(50);
  const [autoProcess, setAutoProcess] = useState(true);
  const [useLlmFallback, setUseLlmFallback] = useState(false);
  const [fullSync, setFullSync] = useState(false);
  const [banner, setBanner] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [verifyInfo, setVerifyInfo] = useState<GmailProfileVerifyResponse | null>(null);
  const [lastSyncResult, setLastSyncResult] = useState<GmailSyncSummaryResponse | null>(null);
  const hadActiveJobRef = useRef(false);

  useEffect(() => {
    const gmailConnected = searchParams.get("gmail_connected");
    const email = searchParams.get("email");
    const err = searchParams.get("gmail_error");
    if (err) {
      setBanner({ tone: "err", text: `Gmail connection error: ${err}` });
    } else if (gmailConnected === "1") {
      setBanner({
        tone: "ok",
        text: `Connected Gmail account ${email || "successfully"}. Ready to verify and sync.`,
      });
    }
  }, [searchParams]);

  const connectionsQuery = useQuery({
    queryKey: ["connections", user?.id],
    queryFn: () => listConnections("gmail"),
  });

  const activeConnection = connectionsQuery.data?.items.find((c) => c.status === "active");
  const primaryConnection = activeConnection ?? connectionsQuery.data?.items[0] ?? null;

  const syncStateQuery = useQuery({
    queryKey: ["sync-state", primaryConnection?.id],
    queryFn: () => getSyncState(primaryConnection!.id),
    enabled: Boolean(primaryConnection?.id && primaryConnection.status === "active"),
  });

  const jobsQuery = useQuery({
    queryKey: ["ingestion-jobs", user?.id],
    queryFn: () => listIngestionJobs({ limit: 15 }),
    refetchInterval: (query) => {
      const items = query.state.data?.items ?? [];
      const hasActive = items.some((j) => j.status === "pending" || j.status === "running");
      return hasActive ? 3000 : false;
    },
  });

  const jobs = jobsQuery.data?.items ?? [];
  const hasActiveJob = jobs.some((j) => j.status === "pending" || j.status === "running");

  // Refresh dependent queries once an active background job settles.
  useEffect(() => {
    if (hadActiveJobRef.current && !hasActiveJob) {
      void queryClient.invalidateQueries({ queryKey: ["sync-state"] });
      void queryClient.invalidateQueries({ queryKey: ["connections"] });
      void queryClient.invalidateQueries({ queryKey: ["discovered-account-hints"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
    }
    hadActiveJobRef.current = hasActiveJob;
  }, [hasActiveJob, queryClient]);

  const connectMutation = useMutation({
    mutationFn: () =>
      startGmailConnect({
        loginHint: loginHint.trim() || undefined,
        nextUrl: `${window.location.origin}/connections`,
      }),
    onSuccess: (res) => {
      window.location.assign(res.authorization_url);
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Failed to start Gmail OAuth.",
      });
    },
  });

  const verifyMutation = useMutation({
    mutationFn: (connectionId: string) => verifyGmailConnection(connectionId),
    onSuccess: (res) => {
      setVerifyInfo(res);
      setBanner({
        tone: "ok",
        text: `Verified ${res.account_email} (${res.messages_total} messages, historyId ${res.history_id ?? "n/a"}).`,
      });
      void queryClient.invalidateQueries({ queryKey: ["connections"] });
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Gmail verification failed.",
      });
    },
  });

  const backfillMutation = useMutation({
    mutationFn: () =>
      enqueueGmailBackfill({
        connection_id: primaryConnection!.id,
        lookback_days: Number(lookbackDays) || 90,
        use_default_query: true,
        auto_process: autoProcess,
        use_llm_fallback: useLlmFallback,
      }),
    onSuccess: (job) => {
      setBanner({
        tone: "ok",
        text: `Background backfill queued (${lookbackDays} days). Live status will update automatically as your worker processes pages.`,
      });
      void queryClient.invalidateQueries({ queryKey: ["ingestion-jobs"] });
      if (job.status === "completed") {
        void queryClient.invalidateQueries({ queryKey: ["sync-state"] });
      }
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text:
          err instanceof ApiClientError ? err.message : "Could not queue background backfill.",
      });
    },
  });

  const syncMutation = useMutation({
    mutationFn: () =>
      syncGmailMessages({
        connection_id: primaryConnection!.id,
        lookback_days: Number(lookbackDays) || 90,
        max_messages: maxMessages,
        auto_process: autoProcess,
        use_llm_fallback: useLlmFallback,
        full_sync: fullSync,
      }),
    onSuccess: (res) => {
      setLastSyncResult(res);
      setBanner({
        tone: "ok",
        text: `Quick sync ${res.job_status}: fetched ${res.fetched_count}, extracted ${res.extracted_count}, skipped ${res.skipped_existing_count}.`,
      });
      void queryClient.invalidateQueries({ queryKey: ["connections"] });
      void queryClient.invalidateQueries({ queryKey: ["sync-state"] });
      void queryClient.invalidateQueries({ queryKey: ["ingestion-jobs"] });
      void queryClient.invalidateQueries({ queryKey: ["discovered-account-hints"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Gmail sync failed.",
      });
    },
  });

  const retryJobMutation = useMutation({
    mutationFn: (jobId: string) => retryIngestionJob(jobId),
    onSuccess: (res) => {
      setLastSyncResult(res);
      setBanner({
        tone: "ok",
        text: `Retried job -> ${res.job_status} (fetched ${res.fetched_count}, extracted ${res.extracted_count}).`,
      });
      void queryClient.invalidateQueries({ queryKey: ["ingestion-jobs"] });
      void queryClient.invalidateQueries({ queryKey: ["sync-state"] });
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Job retry failed.",
      });
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: (connectionId: string) => disconnectConnection(connectionId),
    onSuccess: (res) => {
      setVerifyInfo(null);
      setLastSyncResult(null);
      setBanner({ tone: "ok", text: res.message });
      void queryClient.invalidateQueries({ queryKey: ["connections"] });
      void queryClient.invalidateQueries({ queryKey: ["sync-state"] });
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Disconnect failed.",
      });
    },
  });

  const featuredBackfillJob =
    jobs.find((j) => j.status === "pending" || j.status === "running") ??
    jobs.find((j) => j.job_type === "full_backfill") ??
    (jobs[0]?.status === "failed" || jobs[0]?.status === "partial_success" ? jobs[0] : null);

  const step1Done = Boolean(user);
  const step2Done = Boolean(activeConnection);
  const step3Done = Boolean(verifyInfo || syncStateQuery.data?.last_history_id);
  const step4Done = Boolean(
    lastSyncResult || syncStateQuery.data?.last_synced_at || (jobsQuery.data?.total ?? 0) > 0,
  );

  return (
    <AppShell
      title="Connections & Sync"
      subtitle="Connect Gmail read-only via OAuth, queue background backfills, and monitor ingestion jobs."
      actions={
        <div className="flex flex-wrap gap-2">
          <Link href="/accounts">
            <Button variant="outline" size="sm">
              <Landmark className="h-4 w-4" />
              Accounts
            </Button>
          </Link>
          <Link href="/review-queue">
            <Button size="sm">
              <Layers className="h-4 w-4" />
              Review Queue
            </Button>
          </Link>
        </div>
      }
    >
      <div className="space-y-6">
        {banner ? (
          banner.tone === "err" ? (
            <ErrorAlert message={banner.text} />
          ) : (
            <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{banner.text}</span>
            </div>
          )
        ) : null}

        {featuredBackfillJob ? (
          <BackfillProgressBanner
            job={featuredBackfillJob}
            onRetry={(jobId) => retryJobMutation.mutate(jobId)}
            retrying={retryJobMutation.isPending}
          />
        ) : null}

        {/* Onboarding Flow Progress */}
        <Card>
          <CardHeader>
            <CardTitle>Onboarding &amp; Synchronization Checklist</CardTitle>
            <CardDescription>
              Follow these steps to bring real financial emails and attachments into FinSight AI.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { step: 1, title: "Signed In", done: step1Done, detail: user?.email ?? "" },
                {
                  step: 2,
                  title: "Connect Gmail",
                  done: step2Done,
                  detail: activeConnection?.account_email ?? "Google OAuth consent",
                },
                {
                  step: 3,
                  title: "Verify Profile",
                  done: step3Done,
                  detail: verifyInfo
                    ? `${verifyInfo.messages_total} messages`
                    : "Check live token & cursor",
                },
                {
                  step: 4,
                  title: "Import History",
                  done: step4Done,
                  detail: syncStateQuery.data?.last_synced_at
                    ? `Updated ${formatRelativeTime(syncStateQuery.data.last_synced_at)}`
                    : "Queue 3-month backfill",
                },
              ].map((s) => (
                <div
                  key={s.step}
                  className={`rounded-xl border p-3.5 ${
                    s.done
                      ? "border-emerald-200 bg-emerald-50/50"
                      : "border-slate-200 bg-slate-50/60"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-500">STEP {s.step}</span>
                    {s.done ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                    )}
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-slate-900">{s.title}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">{s.detail}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Connect / Active Connection Grid */}
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Left: Gmail Connection Management */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Gmail OAuth Connection</CardTitle>
                  <CardDescription>
                    Read-only access (`gmail.readonly`), tokens encrypted with Fernet at rest.
                  </CardDescription>
                </div>
                {primaryConnection ? (
                  <Badge tone={jobStatusTone(primaryConnection.status)}>
                    {primaryConnection.status}
                  </Badge>
                ) : (
                  <Badge tone="neutral">not connected</Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {connectionsQuery.isLoading ? (
                <LoadingSkeleton className="h-24 w-full" />
              ) : activeConnection ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
                    <div className="flex items-center gap-2 font-semibold text-slate-900">
                      <Mail className="h-4 w-4 text-emerald-600" />
                      {activeConnection.account_email}
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-2 text-slate-600">
                      <div>
                        <dt className="text-[11px] text-slate-400">Last Synced</dt>
                        <dd className="font-medium text-slate-800">
                          {formatDateTime(
                            syncStateQuery.data?.last_synced_at ?? activeConnection.last_synced_at,
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-slate-400">History Cursor</dt>
                        <dd className="font-mono text-slate-800">
                          {syncStateQuery.data?.last_history_id ??
                            activeConnection.sync_cursor ??
                            "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-slate-400">Refresh Token</dt>
                        <dd className="font-medium text-slate-800">
                          {activeConnection.has_refresh_token ? "Stored & encrypted" : "Missing"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-slate-400">Scope</dt>
                        <dd className="truncate font-mono text-slate-800">gmail.readonly</dd>
                      </div>
                      <div className="col-span-2 flex items-center justify-between border-t border-slate-200 pt-2">
                        <dt className="text-[11px] text-slate-400">Initial Lookback</dt>
                        <dd>
                          {syncStateQuery.data?.initial_sync_completed_at ? (
                            <Badge tone="emerald">Completed</Badge>
                          ) : (
                            <Badge tone="amber">Not run yet</Badge>
                          )}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    <Button
                      variant="outline"
                      size="sm"
                      loading={verifyMutation.isPending}
                      onClick={() => verifyMutation.mutate(activeConnection.id)}
                    >
                      <ShieldCheck className="h-4 w-4 text-emerald-600" />
                      Verify Connection
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      loading={connectMutation.isPending}
                      onClick={() => connectMutation.mutate()}
                    >
                      <ExternalLink className="h-4 w-4" />
                      Reconnect Gmail
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      loading={disconnectMutation.isPending}
                      onClick={() => disconnectMutation.mutate(activeConnection.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                      Disconnect
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="login-hint">Gmail Hint (Optional)</Label>
                    <Input
                      id="login-hint"
                      type="email"
                      placeholder="your.email@gmail.com"
                      value={loginHint}
                      onChange={(e) => setLoginHint(e.target.value)}
                    />
                  </div>
                  <Button
                    loading={connectMutation.isPending}
                    onClick={() => connectMutation.mutate()}
                  >
                    <Mail className="h-4 w-4" />
                    Connect Gmail Account
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Right: Run Financial Sync & Background Backfill */}
          <Card>
            <CardHeader>
              <CardTitle>Import &amp; Sync Financial Emails</CardTitle>
              <CardDescription>
                Use the background worker for multi-month history (1,000+ emails) or quick sync for
                recent alerts.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {!activeConnection ? (
                <EmptyState
                  title="Connect Gmail first"
                  description="Once your Gmail account is connected, you can queue a background backfill or run a quick sync here."
                />
              ) : (
                <>
                  {/* Mode 1: Background Worker Backfill */}
                  <div className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          Background Historical Backfill
                        </p>
                        <p className="text-xs text-slate-600">
                          Processes all financial pages safely with checkpointing and Gmail rate-limit
                          pacing.
                        </p>
                      </div>
                      <Badge tone="indigo">Recommended</Badge>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="lookback-dropdown">Lookback Window</Label>
                      <Dropdown
                        id="lookback-dropdown"
                        value={lookbackDays}
                        onChange={setLookbackDays}
                        options={LOOKBACK_OPTIONS}
                      />
                    </div>

                    <Button
                      className="w-full"
                      loading={backfillMutation.isPending}
                      onClick={() => backfillMutation.mutate()}
                    >
                      <DatabaseZap className="h-4 w-4" />
                      Queue {lookbackDays}-Day Background Backfill
                    </Button>
                  </div>

                  {/* Mode 2: Quick Synchronous Check */}
                  <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                          Quick Incremental Sync
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Fetches the latest batch immediately (capped up to 500 emails per request).
                        </p>
                      </div>
                      <div className="w-24 shrink-0">
                        <Input
                          id="max-messages"
                          type="number"
                          min={1}
                          max={500}
                          value={maxMessages}
                          onChange={(e) => setMaxMessages(Number(e.target.value) || 50)}
                          aria-label="Max messages"
                        />
                      </div>
                    </div>

                    <div className="space-y-2 text-xs">
                      <label className="flex cursor-pointer items-center gap-2 text-slate-700">
                        <input
                          type="checkbox"
                          checked={autoProcess}
                          onChange={(e) => setAutoProcess(e.target.checked)}
                          className="rounded border-slate-300 text-emerald-600"
                        />
                        Auto-classify &amp; extract transaction candidates immediately
                      </label>
                      <label className="flex cursor-pointer items-center gap-2 text-slate-700">
                        <input
                          type="checkbox"
                          checked={useLlmFallback}
                          onChange={(e) => setUseLlmFallback(e.target.checked)}
                          className="rounded border-slate-300 text-indigo-600"
                        />
                        Enable Groq LLM fallback when regex misses fields (recommended only for small
                        batches)
                      </label>
                      <label className="flex cursor-pointer items-center gap-2 text-slate-700">
                        <input
                          type="checkbox"
                          checked={fullSync}
                          onChange={(e) => setFullSync(e.target.checked)}
                          className="rounded border-slate-300 text-slate-600"
                        />
                        Force full query search on quick sync (ignore historyId cursor)
                      </label>
                    </div>

                    <Button
                      variant="outline"
                      loading={syncMutation.isPending}
                      onClick={() => syncMutation.mutate()}
                      className="w-full"
                    >
                      <RefreshCw className="h-4 w-4" />
                      Sync Latest Emails Now
                    </Button>
                  </div>

                  {lastSyncResult ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-3 gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-center text-xs">
                        <div>
                          <p className="text-[11px] text-indigo-600">Fetched</p>
                          <p className="font-bold tabular-nums text-slate-900">
                            {lastSyncResult.fetched_count}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-indigo-600">Extracted</p>
                          <p className="font-bold tabular-nums text-slate-900">
                            {lastSyncResult.extracted_count}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-indigo-600">Ignored/Skip</p>
                          <p className="font-bold tabular-nums text-slate-900">
                            {lastSyncResult.ignored_count + lastSyncResult.skipped_existing_count}
                          </p>
                        </div>
                      </div>

                      {lastSyncResult.fetched_count === 0 &&
                      lastSyncResult.sync_mode === "incremental_history" ? (
                        <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-900">
                          No new emails arrived after cursor{" "}
                          <span className="font-mono">{lastSyncResult.sync_cursor ?? "n/a"}</span>.
                          Use <span className="font-semibold">Queue Background Backfill</span> above
                          to scan the last {lookbackDays} days.
                        </div>
                      ) : null}

                      {lastSyncResult.records.length > 0 ? (
                        <div className="max-h-48 space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                          <p className="text-[11px] font-semibold uppercase text-slate-500">
                            Latest Fetched Emails ({lastSyncResult.records.length})
                          </p>
                          <ul className="divide-y divide-slate-200 text-xs">
                            {lastSyncResult.records.map((rec) => (
                              <li key={rec.id} className="py-2 first:pt-0 last:pb-0">
                                <div className="flex items-start justify-between gap-2">
                                  <p className="line-clamp-1 font-medium text-slate-900">
                                    {rec.subject || "(No subject)"}
                                  </p>
                                  <Badge tone={jobStatusTone(rec.processing_status)}>
                                    {rec.processing_status}
                                  </Badge>
                                </div>
                                <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                                  <span className="truncate">{rec.sender || "Unknown sender"}</span>
                                  {rec.classification ? (
                                    <span className="shrink-0 font-mono text-slate-600">
                                      {rec.classification}
                                    </span>
                                  ) : null}
                                </div>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Guided Next Steps */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-2.5 text-xs">
                    <span className="font-medium text-emerald-950">
                      After emails sync, review detected accounts or promote alerts to your ledger:
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <Link
                        href="/accounts"
                        className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-800"
                      >
                        Accounts <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                      <span className="text-emerald-300">|</span>
                      <Link
                        href="/review-queue"
                        className="inline-flex items-center gap-1 font-semibold text-indigo-700 hover:text-indigo-800"
                      >
                        Review Queue <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Sync History & Retries */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Ingestion Jobs &amp; Sync History</CardTitle>
              <CardDescription>
                Checkpointed sync &amp; worker backfill jobs. Active jobs poll every 3 seconds.
              </CardDescription>
            </div>
            {hasActiveJob ? <Badge tone="indigo">Live Polling</Badge> : null}
          </CardHeader>
          <CardContent>
            {jobsQuery.isLoading ? (
              <LoadingSkeleton className="h-32 w-full" />
            ) : !jobs.length ? (
              <EmptyState
                title="No ingestion jobs yet"
                description="Queue a background backfill or run a quick sync above to inspect job status and counters."
              />
            ) : (
              <SyncJobsTable
                jobs={jobs}
                onRetry={(jobId) => retryJobMutation.mutate(jobId)}
                retrying={retryJobMutation.isPending}
              />
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}

export default function ConnectionsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          Loading connections...
        </div>
      }
    >
      <ConnectionsContent />
    </Suspense>
  );
}

"use client";

import { AlertTriangle, CheckCircle2, Clock, Loader2, RefreshCw, Terminal, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime, formatRelativeTime } from "@/lib/utils";
import type { IngestionJob } from "@/types/api";

interface BackfillProgressBannerProps {
  job: IngestionJob;
  onRetry: (jobId: string) => void;
  onDismiss?: (jobId: string) => void;
  retrying?: boolean;
}

function readDetailString(details: Record<string, unknown> | null, key: string): string | null {
  if (!details) return null;
  const val = details[key];
  return typeof val === "string" && val.trim() ? val.trim() : null;
}

function readDetailNumber(details: Record<string, unknown> | null, key: string): number | null {
  if (!details) return null;
  const val = details[key];
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

export function BackfillProgressBanner({
  job,
  onRetry,
  onDismiss,
  retrying = false,
}: BackfillProgressBannerProps) {
  const isRunning = job.status === "running";
  const isPending = job.status === "pending";
  const isFailed = job.status === "failed" || job.status === "partial_success";
  const isDone = job.status === "completed";

  const gmailReason = readDetailString(job.error_details, "gmail_error_reason");
  const statusCode = readDetailNumber(job.error_details, "status_code");
  const isRateLimited =
    statusCode === 429 ||
    gmailReason === "rateLimitExceeded" ||
    gmailReason === "userRateLimitExceeded";

  const progressPct =
    job.messages_discovered > 0
      ? Math.min(
          100,
          Math.round(
            ((job.messages_processed + job.messages_skipped + job.messages_failed) /
              job.messages_discovered) *
              100,
          ),
        )
      : 0;

  return (
    <div
      className={`rounded-2xl border p-4 text-xs shadow-sm ${
        isFailed
          ? "border-amber-200 bg-amber-50/70"
          : isDone
            ? "border-emerald-200 bg-emerald-50/60"
            : "border-indigo-200 bg-indigo-50/60"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          {isRunning ? (
            <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-indigo-600" />
          ) : isPending ? (
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
          ) : isFailed ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          )}

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-slate-900">
                {isPending
                  ? "Queued for Background Worker"
                  : isRunning
                    ? "Background Sync in Progress"
                    : isFailed
                      ? isRateLimited
                        ? "Paused on Gmail Rate Limit"
                        : "Sync Job Interrupted"
                      : "Latest Backfill Completed"}
              </p>
              <Badge
                tone={
                  isDone ? "emerald" : isFailed ? "amber" : "indigo"
                }
              >
                {job.status}
              </Badge>
              <Badge tone="neutral">{job.job_type}</Badge>
            </div>
            <p className="mt-0.5 text-slate-600">
              {job.page_token_checkpoint
                ? "Page checkpoint saved — if paused or interrupted, resume continues from the saved Gmail page."
                : `Created ${formatRelativeTime(job.created_at)} (${formatDateTime(job.created_at)})`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {isFailed && job.retry_count >= job.max_retries ? (
            <span className="text-[11px] text-slate-500">Automatic retries exhausted</span>
          ) : null}
          {isFailed ? (
            <Button
              size="sm"
              variant="outline"
              loading={retrying}
              onClick={() => onRetry(job.id)}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry Now
            </Button>
          ) : null}
          {onDismiss ? (
            <button
              type="button"
              onClick={() => onDismiss(job.id)}
              aria-label="Dismiss sync diagnostic"
              className="rounded-md p-1.5 text-slate-500 hover:bg-white/80 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Live counters */}
      <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-white/80 bg-white/90 p-2.5 text-center sm:grid-cols-4">
        <div>
          <p className="text-[11px] text-slate-500">Discovered</p>
          <p className="font-bold tabular-nums text-slate-900">{job.messages_discovered}</p>
        </div>
        <div>
          <p className="text-[11px] text-emerald-600">Processed</p>
          <p className="font-bold tabular-nums text-emerald-700">{job.messages_processed}</p>
        </div>
        <div>
          <p className="text-[11px] text-slate-500">Skipped</p>
          <p className="font-bold tabular-nums text-slate-700">{job.messages_skipped}</p>
        </div>
        <div>
          <p className="text-[11px] text-rose-600">Failed</p>
          <p className="font-bold tabular-nums text-rose-700">{job.messages_failed}</p>
        </div>
      </div>

      {job.messages_discovered > 0 ? (
        <div className="mt-2.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/80">
            <div
              className={`h-full transition-all duration-300 ${
                isFailed ? "bg-amber-500" : isDone ? "bg-emerald-500" : "bg-indigo-600"
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      ) : null}

      {isPending ? (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-indigo-200 bg-white/90 px-3 py-2 text-[11px] text-slate-700">
          <Terminal className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
          <span>
            Waiting for worker pickup. Keep{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-900">
              uv run finance worker
            </code>{" "}
            running in your backend terminal — this page updates automatically every 3 seconds.
          </span>
        </div>
      ) : null}

      {job.next_retry_at && isFailed ? (
        <p className="mt-2.5 text-[11px] font-medium text-amber-900">
          Automatic worker retry scheduled around {formatDateTime(job.next_retry_at)} (attempt{" "}
          {job.retry_count} of {job.max_retries}).
        </p>
      ) : null}

      {job.error_message && isFailed ? (
        <div className="mt-2.5 rounded-xl border border-amber-200 bg-white/90 px-3 py-2 text-[11px] text-slate-700">
          <p className="font-semibold text-amber-900">
            {statusCode ? `HTTP ${statusCode}` : "Sync Diagnostic"}
            {gmailReason ? ` · ${gmailReason}` : ""}
          </p>
          <p className="mt-0.5 break-words text-slate-600">{job.error_message}</p>
        </div>
      ) : null}
    </div>
  );
}

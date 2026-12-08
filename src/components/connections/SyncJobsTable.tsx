"use client";

import { RotateCcw } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/utils";
import type { IngestionJob, IngestionJobStatus } from "@/types/api";

interface SyncJobsTableProps {
  jobs: IngestionJob[];
  onRetry: (jobId: string) => void;
  retrying?: boolean;
}

export function jobStatusTone(
  status: string,
): "emerald" | "amber" | "rose" | "indigo" | "neutral" {
  switch (status) {
    case "active":
    case "completed":
    case "extracted":
    case "promoted":
      return "emerald";
    case "running":
    case "pending":
      return "indigo";
    case "partial_success":
    case "expired":
      return "amber";
    case "failed":
    case "revoked":
    case "error":
      return "rose";
    default:
      return "neutral";
  }
}

function summarizeError(job: IngestionJob): string | null {
  const details = job.error_details;
  const reason =
    details && typeof details.gmail_error_reason === "string"
      ? details.gmail_error_reason
      : null;
  const code =
    details && typeof details.status_code === "number" ? details.status_code : null;

  if (!job.error_message && !reason) return null;
  const prefix = code || reason ? `[${[code, reason].filter(Boolean).join(" · ")}] ` : "";
  return `${prefix}${job.error_message ?? ""}`.trim();
}

export function SyncJobsTable({ jobs, onRetry, retrying = false }: SyncJobsTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
          <tr>
            <th className="py-2.5 pr-4">Job Type</th>
            <th className="py-2.5 pr-4">Status</th>
            <th className="py-2.5 pr-4">Discovered</th>
            <th className="py-2.5 pr-4">Processed</th>
            <th className="py-2.5 pr-4">Skipped / Failed</th>
            <th className="py-2.5 pr-4">Retries</th>
            <th className="py-2.5 pr-4">Started</th>
            <th className="py-2.5 text-right">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {jobs.map((job) => {
            const canRetry = (["failed", "partial_success"] as IngestionJobStatus[]).includes(
              job.status,
            );
            const errorSummary = summarizeError(job);
            return (
              <tr key={job.id} className="align-top hover:bg-slate-50/70">
                <td className="py-2.5 pr-4 font-medium text-slate-900">
                  <div>{job.job_type}</div>
                  {errorSummary ? (
                    <p
                      className="mt-1 max-w-xs truncate text-[11px] font-normal text-rose-700"
                      title={errorSummary}
                    >
                      {errorSummary}
                    </p>
                  ) : null}
                </td>
                <td className="py-2.5 pr-4">
                  <Badge tone={jobStatusTone(job.status)}>{job.status}</Badge>
                </td>
                <td className="py-2.5 pr-4 tabular-nums text-slate-700">
                  {job.messages_discovered}
                </td>
                <td className="py-2.5 pr-4 font-medium tabular-nums text-emerald-700">
                  {job.messages_processed}
                </td>
                <td className="py-2.5 pr-4 tabular-nums text-slate-600">
                  {job.messages_skipped} /{" "}
                  <span className={job.messages_failed > 0 ? "font-semibold text-rose-600" : ""}>
                    {job.messages_failed}
                  </span>
                </td>
                <td className="py-2.5 pr-4 tabular-nums text-slate-500">
                  {job.retry_count}/{job.max_retries}
                </td>
                <td className="py-2.5 pr-4 text-slate-500">
                  {formatDateTime(job.started_at ?? job.created_at)}
                </td>
                <td className="py-2.5 text-right">
                  {canRetry ? (
                    <Button
                      size="sm"
                      variant="outline"
                      loading={retrying}
                      onClick={() => onRetry(job.id)}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Retry
                    </Button>
                  ) : (
                    <span className="text-[11px] text-slate-400">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

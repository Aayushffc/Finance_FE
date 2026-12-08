"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  ClipboardCheck,
  FileSearch,
  Mail,
  Paperclip,
  RefreshCw,
  ScanSearch,
  Sparkles,
  X,
} from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/providers/AppProviders";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { EmptyState, ErrorAlert, LoadingSkeleton } from "@/components/ui/state-views";
import {
  ApiClientError,
  classifyPendingRawRecords,
  confirmTransactionMatch,
  extractPendingRawRecords,
  getMatchReviewQueue,
  inspectRawAttachment,
  listRawRecords,
  listTransactionMatches,
  matchPendingTransactions,
  matchRefunds,
  rejectTransactionMatch,
  retryFailedRawRecords,
  scanDuplicates,
} from "@/lib/api";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import type {
  AttachmentInspectionResponse,
  MatchStatus,
  MatchTransactionSnapshot,
} from "@/types/api";

type ReviewTab = "matches" | "raw";

function toneForStatus(status: string): "emerald" | "indigo" | "amber" | "rose" | "neutral" {
  switch (status) {
    case "confirmed":
    case "auto_confirmed":
    case "extracted":
    case "processed":
      return "emerald";
    case "suggested":
    case "classified":
      return "indigo";
    case "fetched":
    case "pending":
    case "awaiting_password":
      return "amber";
    case "rejected":
    case "failed":
      return "rose";
    default:
      return "neutral";
  }
}

function TransactionSnapshotCard({
  label,
  tx,
}: {
  label: string;
  tx: MatchTransactionSnapshot | null;
}) {
  if (!tx) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-3.5 text-xs text-slate-400">
        {label}: External candidate evidence (no separate ledger row)
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase text-slate-400">{label}</span>
        <Badge tone={toneForStatus(tx.status)}>{tx.status}</Badge>
      </div>
      <p className="mt-1.5 text-sm font-semibold text-slate-900">
        {tx.merchant_name || tx.description || "Transaction"}
      </p>
      <p className="mt-0.5 line-clamp-2 text-slate-500">{tx.description}</p>
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
        <span className="font-bold text-slate-900">
          {formatCurrency(tx.amount, tx.currency)} ({tx.direction})
        </span>
        <span className="text-slate-500">{formatDateTime(tx.occurred_at)}</span>
      </div>
    </div>
  );
}

export default function ReviewQueuePage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<ReviewTab>("matches");
  const [banner, setBanner] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  // Match queue state
  const [reasonDrafts, setReasonDrafts] = useState<Record<string, string>>({});
  const [historyFilter, setHistoryFilter] = useState<MatchStatus | "">("");

  // Raw records state
  const [rawStatusFilter, setRawStatusFilter] = useState("");
  const [rawClassFilter, setRawClassFilter] = useState("");
  const [useLlmForExtract, setUseLlmForExtract] = useState(false);
  const [expandedRecordId, setExpandedRecordId] = useState<string | null>(null);
  const [inspectedAttachments, setInspectedAttachments] = useState<
    Record<string, AttachmentInspectionResponse>
  >({});

  const reviewQueueQuery = useQuery({
    queryKey: ["match-review-queue", user?.id],
    queryFn: () => getMatchReviewQueue({ limit: 50 }),
  });

  const matchHistoryQuery = useQuery({
    queryKey: ["match-history", user?.id, historyFilter],
    queryFn: () =>
      listTransactionMatches({
        status: historyFilter || undefined,
        limit: 30,
      }),
  });

  const rawRecordsQuery = useQuery({
    queryKey: ["raw-records", user?.id, rawStatusFilter, rawClassFilter],
    queryFn: () =>
      listRawRecords({
        processing_status: rawStatusFilter || undefined,
        classification: rawClassFilter || undefined,
        limit: 50,
      }),
  });

  const refreshMatches = () => {
    void queryClient.invalidateQueries({ queryKey: ["match-review-queue"] });
    void queryClient.invalidateQueries({ queryKey: ["match-history"] });
    void queryClient.invalidateQueries({ queryKey: ["transactions"] });
    void queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
  };

  const scanDuplicatesMutation = useMutation({
    mutationFn: () => scanDuplicates(false),
    onSuccess: (res) => {
      setBanner({
        tone: "ok",
        text: `Duplicate scan checked ${res.scanned_transactions} transactions: ${res.suggested} queued for review, ${res.auto_confirmed} auto-confirmed.`,
      });
      refreshMatches();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Duplicate scan failed.",
      });
    },
  });

  const matchRefundsMutation = useMutation({
    mutationFn: () => matchRefunds(true),
    onSuccess: (res) => {
      setBanner({
        tone: "ok",
        text: `Refund matcher scanned ${res.scanned_refunds} refunds: ${res.auto_confirmed} confirmed, ${res.suggested} suggested, ${res.unmatched} unmatched.`,
      });
      refreshMatches();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Refund matching failed.",
      });
    },
  });

  const matchPendingMutation = useMutation({
    mutationFn: () => matchPendingTransactions(true),
    onSuccess: (res) => {
      setBanner({
        tone: "ok",
        text: `Pending-to-settled check scanned ${res.scanned_pending} entries: ${res.auto_confirmed} confirmed, ${res.suggested} suggested.`,
      });
      refreshMatches();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Pending match failed.",
      });
    },
  });

  const confirmMutation = useMutation({
    mutationFn: ({ matchId, reason }: { matchId: string; reason?: string }) =>
      confirmTransactionMatch(matchId, reason),
    onSuccess: () => {
      setBanner({ tone: "ok", text: "Match confirmed and provenance consolidated." });
      refreshMatches();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Confirm failed.",
      });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: ({ matchId, reason }: { matchId: string; reason?: string }) =>
      rejectTransactionMatch(matchId, reason),
    onSuccess: () => {
      setBanner({ tone: "ok", text: "Match rejected; transactions kept independent." });
      refreshMatches();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Reject failed.",
      });
    },
  });

  const classifyPendingMutation = useMutation({
    mutationFn: () => classifyPendingRawRecords(100),
    onSuccess: (res) => {
      setBanner({ tone: "ok", text: `Classified ${res.processed_count} fetched email records.` });
      void queryClient.invalidateQueries({ queryKey: ["raw-records"] });
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Classification run failed.",
      });
    },
  });

  const extractPendingMutation = useMutation({
    mutationFn: () => extractPendingRawRecords(useLlmForExtract, 100),
    onSuccess: (res) => {
      setBanner({
        tone: "ok",
        text: `Extracted candidates from ${res.processed_count} classified records.`,
      });
      void queryClient.invalidateQueries({ queryKey: ["raw-records"] });
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Extraction run failed.",
      });
    },
  });

  const retryFailedMutation = useMutation({
    mutationFn: () => retryFailedRawRecords(useLlmForExtract, 100),
    onSuccess: (res) => {
      setBanner({
        tone: "ok",
        text: `Retried ${res.processed_count} previously failed raw records.`,
      });
      void queryClient.invalidateQueries({ queryKey: ["raw-records"] });
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Retry failed records errored.",
      });
    },
  });

  const inspectAttachmentMutation = useMutation({
    mutationFn: ({ recordId, attachmentId }: { recordId: string; attachmentId: string }) =>
      inspectRawAttachment(recordId, attachmentId),
    onSuccess: (res, vars) => {
      setInspectedAttachments((prev) => ({ ...prev, [vars.attachmentId]: res }));
      setBanner({
        tone: "ok",
        text: `Inspected "${res.filename}" (${res.detected_format}, ${res.byte_length} bytes${res.is_password_protected ? ", password-protected" : ""}).`,
      });
      void queryClient.invalidateQueries({ queryKey: ["raw-records"] });
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Attachment inspection failed.",
      });
    },
  });

  const queueItems = reviewQueueQuery.data?.items ?? [];
  const historyItems = matchHistoryQuery.data?.items ?? [];
  const rawRecords = rawRecordsQuery.data?.items ?? [];

  return (
    <AppShell
      title="Review & Reconciliation Queue"
      subtitle="Verify uncertain duplicate/refund matches and inspect raw Gmail financial records & attachments."
      actions={
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            loading={scanDuplicatesMutation.isPending}
            onClick={() => scanDuplicatesMutation.mutate()}
          >
            <ScanSearch className="h-4 w-4 text-indigo-600" />
            Scan Duplicates
          </Button>
          <Button
            size="sm"
            variant="outline"
            loading={matchRefundsMutation.isPending}
            onClick={() => matchRefundsMutation.mutate()}
          >
            Match Refunds
          </Button>
          <Button
            size="sm"
            variant="outline"
            loading={matchPendingMutation.isPending}
            onClick={() => matchPendingMutation.mutate()}
          >
            Match Pending
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          <button
            onClick={() => setActiveTab("matches")}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === "matches"
                ? "bg-emerald-600 text-white shadow-xs"
                : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            Reconciliation Queue ({reviewQueueQuery.data?.total ?? 0})
          </button>
          <button
            onClick={() => setActiveTab("raw")}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === "raw"
                ? "bg-emerald-600 text-white shadow-xs"
                : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            <Mail className="h-3.5 w-3.5" />
            Raw Synced Emails ({rawRecordsQuery.data?.total ?? 0})
          </button>
        </div>

        {banner ? (
          banner.tone === "err" ? (
            <ErrorAlert message={banner.text} />
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
              <span>{banner.text}</span>
              <button
                onClick={() => setBanner(null)}
                className="cursor-pointer text-emerald-700 hover:text-emerald-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )
        ) : null}

        {activeTab === "matches" ? (
          <div className="space-y-6">
            {/* Suggested Queue */}
            <Card>
              <CardHeader>
                <CardTitle>Awaiting Human Decision ({reviewQueueQuery.data?.total ?? 0})</CardTitle>
                <CardDescription>
                  Review side-by-side candidate matches flagged by duplicate, refund, or pending
                  reconciliation rules.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {reviewQueueQuery.isLoading ? (
                  <LoadingSkeleton className="h-44 w-full" />
                ) : reviewQueueQuery.isError ? (
                  <ErrorAlert
                    message={
                      reviewQueueQuery.error instanceof ApiClientError
                        ? reviewQueueQuery.error.message
                        : "Unable to load review queue."
                    }
                  />
                ) : queueItems.length === 0 ? (
                  <EmptyState
                    icon={<ClipboardCheck className="h-5 w-5" />}
                    title="Review queue is clear"
                    description="No uncertain reconciliation matches require your approval. Run Duplicate, Refund, or Pending scans above to check the ledger."
                  />
                ) : (
                  <div className="space-y-4">
                    {queueItems.map((item) => {
                      const reason = reasonDrafts[item.match.id] ?? "";
                      return (
                        <div
                          key={item.match.id}
                          className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs"
                        >
                          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge tone="indigo">{item.match.match_rule}</Badge>
                              <Badge tone="emerald">
                                {Math.round(Number(item.match.confidence) * 100)}% confidence
                              </Badge>
                              {item.match.source_type ? (
                                <Badge tone="neutral">{item.match.source_type}</Badge>
                              ) : null}
                            </div>
                            <span className="text-[11px] text-slate-500">
                              Created {formatDateTime(item.match.created_at)}
                            </span>
                          </div>

                          <div className="grid gap-3 md:grid-cols-2">
                            <TransactionSnapshotCard
                              label="Primary Transaction"
                              tx={item.transaction}
                            />
                            <TransactionSnapshotCard
                              label="Matched Candidate"
                              tx={item.matched_transaction}
                            />
                          </div>

                          {Object.keys(item.match.evidence ?? {}).length > 0 ? (
                            <p className="mt-2.5 rounded-lg bg-white px-3 py-2 font-mono text-[11px] text-slate-600">
                              Evidence: {JSON.stringify(item.match.evidence)}
                            </p>
                          ) : null}

                          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <Input
                              className="h-8 max-w-md text-xs"
                              placeholder="Optional decision note..."
                              value={reason}
                              onChange={(e) =>
                                setReasonDrafts((prev) => ({
                                  ...prev,
                                  [item.match.id]: e.target.value,
                                }))
                              }
                            />
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                loading={confirmMutation.isPending}
                                onClick={() =>
                                  confirmMutation.mutate({
                                    matchId: item.match.id,
                                    reason,
                                  })
                                }
                              >
                                <Check className="h-3.5 w-3.5" />
                                Confirm &amp; Merge
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                loading={rejectMutation.isPending}
                                onClick={() =>
                                  rejectMutation.mutate({
                                    matchId: item.match.id,
                                    reason,
                                  })
                                }
                              >
                                <X className="h-3.5 w-3.5 text-rose-600" />
                                Reject
                              </Button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Match Decision Audit Log */}
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>Reconciliation Audit History</CardTitle>
                    <CardDescription>
                      All suggested, auto-confirmed, manually confirmed, and rejected matches.
                    </CardDescription>
                  </div>
                  <Select
                    className="w-44"
                    value={historyFilter}
                    onChange={(e) => setHistoryFilter(e.target.value as MatchStatus | "")}
                  >
                    <option value="">All Statuses</option>
                    <option value="suggested">suggested</option>
                    <option value="auto_confirmed">auto_confirmed</option>
                    <option value="confirmed">confirmed</option>
                    <option value="rejected">rejected</option>
                  </Select>
                </div>
              </CardHeader>
              <CardContent>
                {matchHistoryQuery.isLoading ? (
                  <LoadingSkeleton className="h-32 w-full" />
                ) : historyItems.length === 0 ? (
                  <p className="text-xs text-slate-500">No match audit records found.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                        <tr>
                          <th className="py-2 pr-4">Rule</th>
                          <th className="py-2 pr-4">Status</th>
                          <th className="py-2 pr-4">Confidence</th>
                          <th className="py-2 pr-4">Reason</th>
                          <th className="py-2">Updated</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {historyItems.map((m) => (
                          <tr key={m.id}>
                            <td className="py-2.5 pr-4 font-mono text-slate-900">{m.match_rule}</td>
                            <td className="py-2.5 pr-4">
                              <Badge tone={toneForStatus(m.status)}>{m.status}</Badge>
                            </td>
                            <td className="py-2.5 pr-4 text-slate-700">
                              {Math.round(Number(m.confidence) * 100)}%
                            </td>
                            <td className="py-2.5 pr-4 text-slate-500">{m.reason ?? "—"}</td>
                            <td className="py-2.5 text-slate-500">
                              {formatDateTime(m.decided_at ?? m.created_at)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        ) : (
          /* Raw Records & Attachment Inspector Tab */
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <CardTitle>Raw Financial Emails &amp; Extraction Pipeline</CardTitle>
                    <CardDescription>
                      Durable PII-redacted Gmail records, extracted payloads, and password-aware PDF
                      attachment verification.
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={useLlmForExtract}
                        onChange={(e) => setUseLlmForExtract(e.target.checked)}
                      />
                      Groq fallback
                    </label>
                    <Button
                      size="sm"
                      variant="outline"
                      loading={classifyPendingMutation.isPending}
                      onClick={() => classifyPendingMutation.mutate()}
                    >
                      <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                      Classify Pending
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      loading={extractPendingMutation.isPending}
                      onClick={() => extractPendingMutation.mutate()}
                    >
                      Extract Classified
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      loading={retryFailedMutation.isPending}
                      onClick={() => retryFailedMutation.mutate()}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Retry Failed
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <Select
                    className="w-44"
                    value={rawStatusFilter}
                    onChange={(e) => setRawStatusFilter(e.target.value)}
                  >
                    <option value="">All Processing States</option>
                    <option value="fetched">fetched</option>
                    <option value="classified">classified</option>
                    <option value="extracted">extracted</option>
                    <option value="ignored">ignored</option>
                    <option value="failed">failed</option>
                  </Select>
                  <Select
                    className="w-44"
                    value={rawClassFilter}
                    onChange={(e) => setRawClassFilter(e.target.value)}
                  >
                    <option value="">All Classifications</option>
                    <option value="bank_alert">bank_alert</option>
                    <option value="card_alert">card_alert</option>
                    <option value="upi_alert">upi_alert</option>
                    <option value="statement">statement</option>
                    <option value="bill_reminder">bill_reminder</option>
                    <option value="salary">salary</option>
                    <option value="refund">refund</option>
                    <option value="order_receipt">order_receipt</option>
                    <option value="ignored">ignored</option>
                  </Select>
                </div>

                {rawRecordsQuery.isLoading ? (
                  <LoadingSkeleton className="h-48 w-full" />
                ) : rawRecordsQuery.isError ? (
                  <ErrorAlert
                    message={
                      rawRecordsQuery.error instanceof ApiClientError
                        ? rawRecordsQuery.error.message
                        : "Unable to load raw records."
                    }
                  />
                ) : rawRecords.length === 0 ? (
                  <EmptyState
                    title="No raw email records yet"
                    description="Connect Gmail and run a Historical Scan on the Connections page to ingest real financial alerts and statements."
                  />
                ) : (
                  <div className="space-y-3">
                    {rawRecords.map((rec) => {
                      const expanded = expandedRecordId === rec.id;
                      return (
                        <div
                          key={rec.id}
                          className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 text-xs"
                        >
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge tone={toneForStatus(rec.processing_status)}>
                                  {rec.processing_status}
                                </Badge>
                                <Badge tone="indigo">{rec.classification}</Badge>
                                {rec.attachments.length > 0 ? (
                                  <Badge tone="neutral">
                                    <Paperclip className="h-3 w-3" />
                                    {rec.attachments.length} attachment
                                    {rec.attachments.length > 1 ? "s" : ""}
                                  </Badge>
                                ) : null}
                              </div>
                              <p className="truncate text-sm font-semibold text-slate-900">
                                {rec.subject || "(No subject)"}
                              </p>
                              <p className="truncate text-slate-500">
                                {rec.sender} · {formatDateTime(rec.received_at)}
                              </p>
                            </div>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setExpandedRecordId(expanded ? null : rec.id)
                              }
                            >
                              {expanded ? "Hide Details" : "Inspect"}
                            </Button>
                          </div>

                          {expanded ? (
                            <div className="mt-3 space-y-3 border-t border-slate-200 pt-3">
                              {rec.snippet ? (
                                <p className="rounded-lg bg-white p-2.5 text-slate-700">
                                  {rec.snippet}
                                </p>
                              ) : null}

                              {rec.extracted_payload ? (
                                <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-2.5">
                                  <p className="font-semibold text-emerald-900">
                                    Extracted Candidate Payload
                                  </p>
                                  <pre className="mt-1 overflow-x-auto font-mono text-[11px] text-slate-800">
                                    {JSON.stringify(rec.extracted_payload, null, 2)}
                                  </pre>
                                </div>
                              ) : null}

                              {rec.error_message ? (
                                <p className="rounded-lg border border-rose-200 bg-rose-50 p-2 text-rose-800">
                                  Error: {rec.error_message}
                                </p>
                              ) : null}

                              {rec.attachments.length > 0 ? (
                                <div className="space-y-2">
                                  <p className="text-[11px] font-semibold uppercase text-slate-500">
                                    Attachments
                                  </p>
                                  {rec.attachments.map((att) => {
                                    const inspected = inspectedAttachments[att.id];
                                    return (
                                      <div
                                        key={att.id}
                                        className="rounded-lg border border-slate-200 bg-white p-3"
                                      >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <div>
                                            <p className="font-semibold text-slate-900">
                                              {att.filename}
                                            </p>
                                            <p className="text-[11px] text-slate-500">
                                              {att.mime_type} · {att.file_size} bytes ·{" "}
                                              <span className="font-mono">
                                                {att.processing_status}
                                              </span>
                                              {att.is_password_protected
                                                ? " · Password protected"
                                                : ""}
                                            </p>
                                          </div>
                                          {att.gmail_attachment_id ? (
                                            <Button
                                              size="sm"
                                              variant="outline"
                                              loading={inspectAttachmentMutation.isPending}
                                              onClick={() =>
                                                inspectAttachmentMutation.mutate({
                                                  recordId: rec.id,
                                                  attachmentId: att.id,
                                                })
                                              }
                                            >
                                              <FileSearch className="h-3.5 w-3.5 text-indigo-600" />
                                              Inspect via Gmail
                                            </Button>
                                          ) : null}
                                        </div>
                                        {att.password_hint ? (
                                          <p className="mt-1.5 text-[11px] text-amber-800">
                                            Hint: {att.password_hint}
                                          </p>
                                        ) : null}
                                        {inspected ? (
                                          <div className="mt-2 rounded-md bg-indigo-50/70 p-2 text-[11px] text-slate-700">
                                            Format: <strong>{inspected.detected_format}</strong> ·
                                            SHA-256:{" "}
                                            <span className="font-mono">
                                              {inspected.content_hash.slice(0, 16)}…
                                            </span>{" "}
                                            · Readable:{" "}
                                            <strong>
                                              {inspected.parser_readable ? "Yes" : "No"}
                                            </strong>
                                          </div>
                                        ) : null}
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </AppShell>
  );
}

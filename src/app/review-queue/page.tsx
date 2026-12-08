"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileSearch,
  Mail,
  Paperclip,
  RefreshCw,
  ScanSearch,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/providers/AppProviders";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SlideOver } from "@/components/ui/drawer";
import { Input, Label, Select } from "@/components/ui/input";
import { EmptyState, ErrorAlert, LoadingSkeleton } from "@/components/ui/state-views";
import {
  ApiClientError,
  classifyPendingRawRecords,
  confirmTransactionMatch,
  extractPendingRawRecords,
  getMatchReviewQueue,
  inspectRawAttachment,
  listAccounts,
  listCategoryTaxonomy,
  listRawRecords,
  listTransactionMatches,
  matchPendingTransactions,
  matchRefunds,
  normalizeRawRecordPreview,
  promoteDocumentsBatch,
  promoteRawRecordsBatch,
  promoteRawRecordToTransaction,
  rejectTransactionMatch,
  retryFailedRawRecords,
  scanDuplicates,
} from "@/lib/api";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import type {
  AttachmentInspectionResponse,
  FinancialAccountItem,
  MatchStatus,
  MatchTransactionSnapshot,
  PaymentMethod,
  RagBatchPromoteResponse,
  RawFinancialRecordDetail,
  RawRecordBatchPromoteResponse,
  TransactionDirection,
  TransactionKind,
} from "@/types/api";

type ReviewTab = "raw" | "matches";

function toneForStatus(status: string): "emerald" | "indigo" | "amber" | "rose" | "neutral" {
  switch (status) {
    case "confirmed":
    case "auto_confirmed":
    case "linked":
    case "processed":
      return "emerald";
    case "suggested":
    case "extracted":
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

function matchAccountByHint(
  accounts: FinancialAccountItem[],
  hint: unknown,
): FinancialAccountItem | null {
  if (typeof hint !== "string" || !hint.trim()) return null;
  const digitsMatch = /(\d{4})$/.exec(hint.trim());
  const digits = digitsMatch ? digitsMatch[1] : null;
  if (!digits) return null;
  return (
    accounts.find(
      (a) =>
        a.credit_card?.last_four_digits === digits ||
        (a.masked_number ? a.masked_number.endsWith(digits) : false),
    ) ?? null
  );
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
        <span className="font-bold tabular-nums text-slate-900">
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
  const currency = user?.default_currency ?? "INR";

  const [activeTab, setActiveTab] = useState<ReviewTab>("raw");
  const [banner, setBanner] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  // Batch Promotion state
  const [defaultBatchAccountId, setDefaultBatchAccountId] = useState("");
  const [batchPromoteResult, setBatchPromoteResult] =
    useState<RawRecordBatchPromoteResponse | null>(null);
  const [ragPromoteResult, setRagPromoteResult] = useState<RagBatchPromoteResponse | null>(null);

  // Single Record Promote Drawer state
  const [promotingRecord, setPromotingRecord] = useState<RawFinancialRecordDetail | null>(null);
  const [pAccountId, setPAccountId] = useState("");
  const [pAmount, setPAmount] = useState("");
  const [pDirection, setPDirection] = useState<TransactionDirection>("debit");
  const [pKind, setPKind] = useState<TransactionKind>("expense");
  const [pMethod, setPMethod] = useState<PaymentMethod>("upi");
  const [pMerchant, setPMerchant] = useState("");
  const [pDesc, setPDesc] = useState("");
  const [pCategory, setPCategory] = useState("");
  const [pConfirmDups, setPConfirmDups] = useState(false);
  const [pDupWarning, setPDupWarning] = useState<string | null>(null);

  // Match queue state
  const [reasonDrafts, setReasonDrafts] = useState<Record<string, string>>({});
  const [historyFilter, setHistoryFilter] = useState<MatchStatus | "">("");

  // Raw records filters & inspector
  const [rawStatusFilter, setRawStatusFilter] = useState("extracted");
  const [rawClassFilter, setRawClassFilter] = useState("");
  const [useLlmForExtract, setUseLlmForExtract] = useState(false);
  const [expandedRecordId, setExpandedRecordId] = useState<string | null>(null);
  const [inspectedAttachments, setInspectedAttachments] = useState<
    Record<string, AttachmentInspectionResponse>
  >({});

  const accountsQuery = useQuery({
    queryKey: ["accounts-list", user?.id],
    queryFn: () => listAccounts({ active_only: true }),
  });

  const taxonomyQuery = useQuery({
    queryKey: ["categories-taxonomy"],
    queryFn: () => listCategoryTaxonomy(),
  });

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
        limit: 60,
      }),
  });

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["raw-records"] });
    void queryClient.invalidateQueries({ queryKey: ["match-review-queue"] });
    void queryClient.invalidateQueries({ queryKey: ["match-history"] });
    void queryClient.invalidateQueries({ queryKey: ["transactions"] });
    void queryClient.invalidateQueries({ queryKey: ["documents-list"] });
    void queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
  };

  function openPromoteDrawer(rec: RawFinancialRecordDetail) {
    const ext = rec.extracted_payload ?? {};
    const matchedAcc = matchAccountByHint(accounts, ext.account_hint);
    setPromotingRecord(rec);
    setPAccountId(matchedAcc?.id ?? accounts[0]?.id ?? "");
    setPAmount(ext.amount ? String(ext.amount) : "");
    setPDirection(ext.direction === "credit" ? "credit" : "debit");
    setPKind(
      typeof ext.kind === "string" &&
        ["expense", "income", "transfer", "card_payment", "refund"].includes(ext.kind)
        ? (ext.kind as TransactionKind)
        : ext.direction === "credit"
          ? "income"
          : "expense",
    );
    setPMethod(
      typeof ext.payment_method === "string" &&
        [
          "cash",
          "upi",
          "credit_card",
          "debit_card",
          "net_banking",
          "auto_debit",
          "bank_transfer",
        ].includes(ext.payment_method)
        ? (ext.payment_method as PaymentMethod)
        : "upi",
    );
    setPMerchant(typeof ext.merchant_name === "string" ? ext.merchant_name : "");
    setPDesc(rec.subject || "");
    setPCategory("");
    setPConfirmDups(false);
    setPDupWarning(null);
  }

  const batchPromoteMutation = useMutation({
    mutationFn: () =>
      promoteRawRecordsBatch({
        limit: 200,
        default_account_id: defaultBatchAccountId || null,
        fallback_to_single_active_account: true,
        auto_categorize: true,
        use_llm_fallback: useLlmForExtract,
      }),
    onSuccess: (res) => {
      setBatchPromoteResult(res);
      setBanner({
        tone: "ok",
        text: `Batch promoted ${res.promoted} of ${res.scanned} extracted emails (${res.needs_account_review} awaiting account match, ${res.duplicates_flagged} duplicate hints).`,
      });
      refreshAll();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Batch promotion failed.",
      });
    },
  });

  const ragBatchPromoteMutation = useMutation({
    mutationFn: () => promoteDocumentsBatch({ limit: 100, auto_index: true }),
    onSuccess: (res) => {
      setRagPromoteResult(res);
      setBanner({
        tone: "ok",
        text: `Indexed ${res.promoted} high-signal emails into RAG (${res.embedded_chunks} chunks embedded, ${res.skipped_noise} OTP/noise skipped).`,
      });
      refreshAll();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "RAG indexing failed.",
      });
    },
  });

  const normalizeSingleMutation = useMutation({
    mutationFn: (recordId: string) => normalizeRawRecordPreview(recordId),
    onSuccess: (norm) => {
      if (norm.cleaned_merchant_name) setPMerchant(norm.cleaned_merchant_name);
      if (norm.normalized_description) setPDesc(norm.normalized_description);
      if (norm.payment_method) setPMethod(norm.payment_method);
      if (norm.amount) setPAmount(norm.amount);
    },
  });

  const promoteSingleMutation = useMutation({
    mutationFn: () =>
      promoteRawRecordToTransaction(promotingRecord!.id, {
        account_id: pAccountId,
        direction: pDirection,
        kind: pKind,
        amount: Number(pAmount),
        merchant_name: pMerchant.trim() || null,
        description: pDesc.trim() || null,
        category: pCategory || null,
        payment_method: pMethod,
        confirm_potential_duplicates: pConfirmDups,
      }),
    onSuccess: (res) => {
      setPromotingRecord(null);
      setPDupWarning(null);
      setBanner({
        tone: "ok",
        text: res.created
          ? "Promoted email record to canonical ledger transaction."
          : "Record was already linked to a canonical transaction.",
      });
      refreshAll();
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.status === 409) {
        setPDupWarning(
          `${err.message} Check "Confirm potential duplicates" below if this is a distinct transaction.`,
        );
        return;
      }
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Promotion failed.",
      });
    },
  });

  const scanDuplicatesMutation = useMutation({
    mutationFn: () => scanDuplicates(false),
    onSuccess: (res) => {
      setBanner({
        tone: "ok",
        text: `Duplicate scan checked ${res.scanned_transactions} transactions: ${res.suggested} queued, ${res.auto_confirmed} auto-confirmed.`,
      });
      refreshAll();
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
        text: `Refund matcher scanned ${res.scanned_refunds} refunds: ${res.auto_confirmed} confirmed, ${res.suggested} suggested.`,
      });
      refreshAll();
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
      refreshAll();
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
      refreshAll();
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
      refreshAll();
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
      refreshAll();
    },
  });

  const extractPendingMutation = useMutation({
    mutationFn: () => extractPendingRawRecords(useLlmForExtract, 100),
    onSuccess: (res) => {
      setBanner({
        tone: "ok",
        text: `Extracted candidates from ${res.processed_count} classified records.`,
      });
      refreshAll();
    },
  });

  const retryFailedMutation = useMutation({
    mutationFn: () => retryFailedRawRecords(useLlmForExtract, 100),
    onSuccess: (res) => {
      setBanner({
        tone: "ok",
        text: `Retried ${res.processed_count} previously failed raw records.`,
      });
      refreshAll();
    },
  });

  const inspectAttachmentMutation = useMutation({
    mutationFn: ({ recordId, attachmentId }: { recordId: string; attachmentId: string }) =>
      inspectRawAttachment(recordId, attachmentId),
    onSuccess: (res, vars) => {
      setInspectedAttachments((prev) => ({ ...prev, [vars.attachmentId]: res }));
      setBanner({
        tone: "ok",
        text: `Inspected "${res.filename}" (${res.detected_format}, ${res.byte_length} bytes).`,
      });
      refreshAll();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Attachment inspection failed.",
      });
    },
  });

  const accounts = accountsQuery.data?.items ?? [];
  const categories = taxonomyQuery.data?.categories ?? [];
  const queueItems = reviewQueueQuery.data?.items ?? [];
  const historyItems = matchHistoryQuery.data?.items ?? [];
  const rawRecords = rawRecordsQuery.data?.items ?? [];

  return (
    <AppShell
      title="Promotion & Review Queue"
      subtitle="Auto-promote extracted Gmail transactions to the SQL ledger, index high-signal emails into RAG, and resolve uncertain matches."
      actions={
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            loading={ragBatchPromoteMutation.isPending}
            onClick={() => ragBatchPromoteMutation.mutate()}
          >
            <BookOpen className="h-4 w-4 text-indigo-600" />
            Index Notices → RAG
          </Button>
          <Button
            size="sm"
            loading={batchPromoteMutation.isPending}
            disabled={accounts.length === 0}
            onClick={() => batchPromoteMutation.mutate()}
          >
            <Sparkles className="h-4 w-4" />
            Auto-Promote → Ledger
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Pipeline Control Card when accounts are missing OR showing quick summary */}
        {accounts.length === 0 ? (
          <ErrorAlert
            title="Add at least one Account or Credit Card first"
            message="Synced emails need a destination account (e.g., HDFC Bank XX1234 or ICICI Card •••• 9876) before they can be promoted to the ledger."
            action={
              <Link href="/accounts">
                <Button size="sm">
                  Set Up Accounts
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            }
          />
        ) : (
          <Card className="border-emerald-200 bg-gradient-to-br from-emerald-50/40 to-white">
            <CardContent className="flex flex-col gap-4 pt-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-900">
                  One-Click Email Promotion Pipeline
                </p>
                <p className="text-xs text-slate-600">
                  Matches <span className="font-mono">account_hint</span> digits against your{" "}
                  <strong>{accounts.length}</strong> active account(s), resolves merchants,
                  auto-categorizes, and leaves ambiguous alerts below for quick confirmation.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  className="h-8 w-52 text-xs"
                  value={defaultBatchAccountId}
                  onChange={(e) => setDefaultBatchAccountId(e.target.value)}
                >
                  <option value="">No default fallback (only hint/single)</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      Fallback: {a.name}
                    </option>
                  ))}
                </Select>
                <Button
                  size="sm"
                  loading={batchPromoteMutation.isPending}
                  onClick={() => batchPromoteMutation.mutate()}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Run Auto-Promote
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {batchPromoteResult ? (
          <div className="grid gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 text-xs sm:grid-cols-5">
            <div>
              <p className="text-indigo-600">Scanned</p>
              <p className="text-base font-bold text-slate-900">{batchPromoteResult.scanned}</p>
            </div>
            <div>
              <p className="text-emerald-700">Promoted</p>
              <p className="text-base font-bold text-emerald-700">{batchPromoteResult.promoted}</p>
            </div>
            <div>
              <p className="text-amber-700">Needs Account</p>
              <p className="text-base font-bold text-amber-800">
                {batchPromoteResult.needs_account_review}
              </p>
            </div>
            <div>
              <p className="text-rose-700">Duplicates Flagged</p>
              <p className="text-base font-bold text-rose-700">
                {batchPromoteResult.duplicates_flagged}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Incomplete</p>
              <p className="text-base font-bold text-slate-700">
                {batchPromoteResult.skipped_incomplete}
              </p>
            </div>
          </div>
        ) : null}

        {ragPromoteResult ? (
          <div className="rounded-xl border border-indigo-200 bg-white px-4 py-3 text-xs text-slate-700">
            <strong>RAG Index Summary:</strong> Scanned {ragPromoteResult.scanned} high-signal
            emails · Promoted <strong>{ragPromoteResult.promoted}</strong> · Embedded{" "}
            <strong>{ragPromoteResult.embedded_chunks}</strong> chunks · Unchanged{" "}
            {ragPromoteResult.unchanged} · Skipped OTP/noise {ragPromoteResult.skipped_noise}.
          </div>
        ) : null}

        {/* Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          <button
            onClick={() => setActiveTab("raw")}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === "raw"
                ? "bg-emerald-600 text-white shadow-xs"
                : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            <Mail className="h-3.5 w-3.5" />
            Email Extraction &amp; Promotion ({rawRecordsQuery.data?.total ?? 0})
          </button>
          <button
            onClick={() => setActiveTab("matches")}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === "matches"
                ? "bg-emerald-600 text-white shadow-xs"
                : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            Duplicate / Refund Queue ({reviewQueueQuery.data?.total ?? 0})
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

        {activeTab === "raw" ? (
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <CardTitle>Synced Financial Emails</CardTitle>
                  <CardDescription>
                    Review extracted amounts, hints &amp; PDF attachments, or promote any extracted
                    email directly into your canonical ledger.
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
                  <option value="extracted">extracted (ready to promote)</option>
                  <option value="linked">linked (promoted)</option>
                  <option value="classified">classified</option>
                  <option value="fetched">fetched</option>
                  <option value="ignored">ignored</option>
                  <option value="failed">failed</option>
                </Select>
                <Select
                  className="w-44"
                  value={rawClassFilter}
                  onChange={(e) => setRawClassFilter(e.target.value)}
                >
                  <option value="">All Classifications</option>
                  <option value="upi_alert">upi_alert</option>
                  <option value="card_alert">card_alert</option>
                  <option value="bank_alert">bank_alert</option>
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
                  title="No records in this filter"
                  description="Switch the filter to 'All Processing States' or run a Gmail sync on the Connections page."
                />
              ) : (
                <div className="space-y-3">
                  {rawRecords.map((rec) => {
                    const expanded = expandedRecordId === rec.id;
                    const ext = rec.extracted_payload ?? {};
                    const matchedAcc = matchAccountByHint(accounts, ext.account_hint);
                    return (
                      <div
                        key={rec.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 text-xs"
                      >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge tone={toneForStatus(rec.processing_status)}>
                                {rec.processing_status}
                              </Badge>
                              <Badge tone="indigo">{rec.classification}</Badge>
                              {ext.amount ? (
                                <Badge tone="emerald">
                                  {formatCurrency(
                                    String(ext.amount),
                                    typeof ext.currency === "string" ? ext.currency : currency,
                                  )}{" "}
                                  ({String(ext.direction ?? "")})
                                </Badge>
                              ) : null}
                              {ext.account_hint ? (
                                <Badge tone={matchedAcc ? "emerald" : "amber"}>
                                  {matchedAcc
                                    ? `Matched: ${matchedAcc.name}`
                                    : `Unlinked hint: XX${String(ext.account_hint)}`}
                                </Badge>
                              ) : null}
                              {rec.attachments.length > 0 ? (
                                <Badge tone="neutral">
                                  <Paperclip className="h-3 w-3" />
                                  {rec.attachments.length}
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

                          <div className="flex shrink-0 items-center gap-2">
                            {rec.processing_status === "extracted" ? (
                              <Button
                                size="sm"
                                disabled={accounts.length === 0}
                                onClick={() => openPromoteDrawer(rec)}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Promote
                              </Button>
                            ) : null}
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setExpandedRecordId(expanded ? null : rec.id)}
                            >
                              {expanded ? "Hide" : "Inspect"}
                            </Button>
                          </div>
                        </div>

                        {expanded ? (
                          <div className="mt-3 space-y-3 border-t border-slate-200 pt-3">
                            {rec.snippet ? (
                              <p className="rounded-lg bg-white p-2.5 text-slate-700">
                                {rec.snippet}
                              </p>
                            ) : null}
                            {rec.extracted_payload ? (
                              <pre className="overflow-x-auto rounded-lg border border-emerald-200 bg-emerald-50/50 p-2.5 font-mono text-[11px] text-slate-800">
                                {JSON.stringify(rec.extracted_payload, null, 2)}
                              </pre>
                            ) : null}
                            {rec.attachments.length > 0 ? (
                              <div className="space-y-2">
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
                                            {att.mime_type} · {att.file_size} bytes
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
                                      {inspected ? (
                                        <div className="mt-2 rounded-md bg-indigo-50/70 p-2 text-[11px] text-slate-700">
                                          Format: <strong>{inspected.detected_format}</strong> ·
                                          Readable:{" "}
                                          <strong>{inspected.parser_readable ? "Yes" : "No"}</strong>
                                          {inspected.password_hint
                                            ? ` · Hint: ${inspected.password_hint}`
                                            : ""}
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
        ) : (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle>
                      Awaiting Human Decision ({reviewQueueQuery.data?.total ?? 0})
                    </CardTitle>
                    <CardDescription>
                      Confirm or reject uncertain duplicate, refund, or pending-to-settled matches.
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      loading={scanDuplicatesMutation.isPending}
                      onClick={() => scanDuplicatesMutation.mutate()}
                    >
                      <ScanSearch className="h-3.5 w-3.5 text-indigo-600" />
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
                </div>
              </CardHeader>
              <CardContent>
                {reviewQueueQuery.isLoading ? (
                  <LoadingSkeleton className="h-44 w-full" />
                ) : queueItems.length === 0 ? (
                  <EmptyState
                    icon={<ClipboardCheck className="h-5 w-5" />}
                    title="Reconciliation queue is clear"
                    description="No uncertain duplicate or refund matches await approval."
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
                                  confirmMutation.mutate({ matchId: item.match.id, reason })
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
                                  rejectMutation.mutate({ matchId: item.match.id, reason })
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

            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>Reconciliation Audit History</CardTitle>
                    <CardDescription>Confirmed, auto-confirmed, and rejected matches.</CardDescription>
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
                {historyItems.length === 0 ? (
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
        )}
      </div>

      {/* Single Email -> Canonical Transaction Promotion Drawer */}
      <SlideOver
        open={Boolean(promotingRecord)}
        onClose={() => setPromotingRecord(null)}
        title="Promote Email to Canonical Ledger"
        description={promotingRecord?.subject || "Confirm account, amount, and category before posting."}
        footer={
          <div className="flex justify-between gap-2">
            <Button
              size="sm"
              variant="outline"
              loading={normalizeSingleMutation.isPending}
              disabled={!promotingRecord}
              onClick={() => promotingRecord && normalizeSingleMutation.mutate(promotingRecord.id)}
            >
              <Wand2 className="h-3.5 w-3.5 text-indigo-600" />
              Auto-Clean Fields
            </Button>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setPromotingRecord(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                loading={promoteSingleMutation.isPending}
                disabled={!pAccountId || !pAmount || Number(pAmount) <= 0}
                onClick={() => promoteSingleMutation.mutate()}
              >
                <CheckCircle2 className="h-4 w-4" />
                Promote to Ledger
              </Button>
            </div>
          </div>
        }
      >
        {promotingRecord ? (
          <div className="space-y-4">
            {pDupWarning ? <ErrorAlert title="Duplicate Candidate Detected" message={pDupWarning} /> : null}

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              <p className="font-semibold text-slate-900">Source Email</p>
              <p className="mt-0.5 text-slate-600">{promotingRecord.sender}</p>
              <p className="mt-1 line-clamp-3 text-slate-500">{promotingRecord.snippet}</p>
            </div>

            <div className="space-y-1">
              <Label htmlFor="pr-acc">Destination Account</Label>
              <Select
                id="pr-acc"
                value={pAccountId}
                onChange={(e) => setPAccountId(e.target.value)}
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.account_type}
                    {a.masked_number ? ` · ${a.masked_number}` : ""})
                  </option>
                ))}
              </Select>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label htmlFor="pr-amt">Amount</Label>
                <Input
                  id="pr-amt"
                  type="number"
                  step="0.01"
                  value={pAmount}
                  onChange={(e) => setPAmount(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pr-dir">Direction</Label>
                <Select
                  id="pr-dir"
                  value={pDirection}
                  onChange={(e) => setPDirection(e.target.value as TransactionDirection)}
                >
                  <option value="debit">debit</option>
                  <option value="credit">credit</option>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="pr-kind">Kind</Label>
                <Select
                  id="pr-kind"
                  value={pKind}
                  onChange={(e) => setPKind(e.target.value as TransactionKind)}
                >
                  <option value="expense">expense</option>
                  <option value="income">income</option>
                  <option value="refund">refund</option>
                  <option value="transfer">transfer</option>
                  <option value="card_payment">card_payment</option>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="pr-merch">Merchant</Label>
                <Input
                  id="pr-merch"
                  value={pMerchant}
                  onChange={(e) => setPMerchant(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pr-method">Payment Method</Label>
                <Select
                  id="pr-method"
                  value={pMethod}
                  onChange={(e) => setPMethod(e.target.value as PaymentMethod)}
                >
                  <option value="upi">upi</option>
                  <option value="credit_card">credit_card</option>
                  <option value="debit_card">debit_card</option>
                  <option value="net_banking">net_banking</option>
                  <option value="bank_transfer">bank_transfer</option>
                  <option value="auto_debit">auto_debit</option>
                  <option value="cash">cash</option>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="pr-desc">Description</Label>
              <Input id="pr-desc" value={pDesc} onChange={(e) => setPDesc(e.target.value)} />
            </div>

            <div className="space-y-1">
              <Label htmlFor="pr-cat">Category (optional)</Label>
              <Select
                id="pr-cat"
                value={pCategory}
                onChange={(e) => setPCategory(e.target.value)}
              >
                <option value="">Auto-categorize later</option>
                {categories.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={pConfirmDups}
                onChange={(e) => setPConfirmDups(e.target.checked)}
              />
              Confirm import even if similar transaction exists (potential duplicate)
            </label>
          </div>
        ) : null}
      </SlideOver>
    </AppShell>
  );
}

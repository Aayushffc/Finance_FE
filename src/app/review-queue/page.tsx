"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Mail,
  RefreshCw,
  ScanSearch,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/providers/AppProviders";
import { RawEmailQueueCard } from "@/components/review/RawEmailQueueCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SlideOver } from "@/components/ui/drawer";
import { Dropdown, type DropdownOption } from "@/components/ui/dropdown";
import { Input, Label } from "@/components/ui/input";
import { EmptyState, ErrorAlert, LoadingSkeleton } from "@/components/ui/state-views";
import {
  ApiClientError,
  confirmTransactionMatch,
  getMatchReviewQueue,
  ignoreRawRecord,
  ignoreRawRecordsBatch,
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
  smartProcessRawRecords,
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

const RAW_STATUS_OPTIONS: DropdownOption<string>[] = [
  { value: "extracted", label: "Ready to Review (extracted)" },
  { value: "", label: "All Processing States" },
  { value: "fetched", label: "Pending Sorting (fetched)" },
  { value: "classified", label: "Classified (classified)" },
  { value: "linked", label: "Approved & Promoted (linked)" },
  { value: "ignored", label: "Ignored / Junk (ignored)" },
  { value: "failed", label: "Failed Extraction (failed)" },
];

const RAW_CLASS_OPTIONS: DropdownOption<string>[] = [
  { value: "", label: "All Classifications" },
  { value: "upi_alert", label: "UPI Alerts" },
  { value: "card_alert", label: "Credit Card Alerts" },
  { value: "bank_alert", label: "Bank Alerts" },
  { value: "salary", label: "Salary Credits" },
  { value: "refund", label: "Refunds" },
  { value: "order_receipt", label: "Order Receipts" },
  { value: "statement", label: "Statements" },
  { value: "bill_reminder", label: "Bill Reminders" },
  { value: "ignored", label: "Ignored / Promo" },
];

const MATCH_HISTORY_OPTIONS: DropdownOption<MatchStatus | "">[] = [
  { value: "", label: "All Statuses" },
  { value: "suggested", label: "Suggested" },
  { value: "auto_confirmed", label: "Auto Confirmed" },
  { value: "confirmed", label: "Confirmed" },
  { value: "rejected", label: "Rejected" },
];

const DIRECTION_OPTIONS: DropdownOption<TransactionDirection>[] = [
  { value: "debit", label: "Debit (Out)" },
  { value: "credit", label: "Credit (In)" },
];

const KIND_OPTIONS: DropdownOption<TransactionKind>[] = [
  { value: "expense", label: "Expense" },
  { value: "income", label: "Income" },
  { value: "refund", label: "Refund" },
  { value: "transfer", label: "Transfer" },
  { value: "card_payment", label: "Card Payment" },
];

const METHOD_OPTIONS: DropdownOption<PaymentMethod>[] = [
  { value: "upi", label: "UPI" },
  { value: "credit_card", label: "Credit Card" },
  { value: "debit_card", label: "Debit Card" },
  { value: "net_banking", label: "Net Banking" },
  { value: "bank_transfer", label: "Bank Transfer" },
  { value: "auto_debit", label: "Auto-Debit" },
  { value: "cash", label: "Cash" },
];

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

  // Batch Pipeline state
  const [defaultBatchAccountId, setDefaultBatchAccountId] = useState("");
  const [useLlmForExtract, setUseLlmForExtract] = useState(true);
  const [batchPromoteResult, setBatchPromoteResult] =
    useState<RawRecordBatchPromoteResponse | null>(null);
  const [ragPromoteResult, setRagPromoteResult] = useState<RagBatchPromoteResponse | null>(null);

  // Inline quick account picks per email row
  const [pickedAccounts, setPickedAccounts] = useState<Record<string, string>>({});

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
  const [rawOffset, setRawOffset] = useState(0);
  const rawLimit = 25;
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
    queryKey: ["raw-records", user?.id, rawStatusFilter, rawClassFilter, rawOffset],
    queryFn: () =>
      listRawRecords({
        processing_status: rawStatusFilter || undefined,
        classification: rawClassFilter || undefined,
        limit: rawLimit,
        offset: rawOffset,
      }),
  });

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["raw-records"] });
    void queryClient.invalidateQueries({ queryKey: ["match-review-queue"] });
    void queryClient.invalidateQueries({ queryKey: ["match-history"] });
    void queryClient.invalidateQueries({ queryKey: ["transactions"] });
    void queryClient.invalidateQueries({ queryKey: ["merchants"] });
    void queryClient.invalidateQueries({ queryKey: ["accounts-list"] });
    void queryClient.invalidateQueries({ queryKey: ["accounts-summary"] });
    void queryClient.invalidateQueries({ queryKey: ["documents-list"] });
    void queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
  };

  function openPromoteDrawer(rec: RawFinancialRecordDetail, overrideAccountId?: string) {
    const ext = rec.extracted_payload ?? {};
    const matchedAcc = matchAccountByHint(accounts, ext.account_hint);
    setPromotingRecord(rec);
    setPAccountId(overrideAccountId ?? matchedAcc?.id ?? accounts[0]?.id ?? "");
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

  const smartProcessMutation = useMutation({
    mutationFn: () =>
      smartProcessRawRecords({
        limit: 100,
        use_llm_fallback: useLlmForExtract,
      }),
    onSuccess: (res) => {
      setBanner({
        tone: "ok",
        text: `Sorted ${res.classified_count} pending emails -> ${res.extracted_count} transaction candidates extracted, ${res.ignored_count} promo/OTP junk filtered out, ${res.failed_count} failed.`,
      });
      refreshAll();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Smart AI processing failed.",
      });
    },
  });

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
        text: `Auto-approved ${res.promoted} transactions (normalized + merchant resolved + categorized). ${res.needs_account_review} awaiting account selection, ${res.duplicates_flagged} duplicate hints.`,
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
        text: `Indexed ${res.promoted} statement/bill emails into RAG (${res.embedded_chunks} chunks embedded, ${res.skipped_noise} OTP/noise skipped).`,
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

  const quickApproveMutation = useMutation({
    mutationFn: ({ rec, accountId }: { rec: RawFinancialRecordDetail; accountId: string }) => {
      const ext = rec.extracted_payload ?? {};
      const direction: TransactionDirection = ext.direction === "credit" ? "credit" : "debit";
      const kind: TransactionKind =
        typeof ext.kind === "string" &&
        ["expense", "income", "transfer", "card_payment", "refund"].includes(ext.kind)
          ? (ext.kind as TransactionKind)
          : direction === "credit"
            ? "income"
            : "expense";
      const method: PaymentMethod =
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
          : "upi";
      return promoteRawRecordToTransaction(rec.id, {
        account_id: accountId,
        direction,
        kind,
        amount: Number(ext.amount),
        payment_method: method,
      });
    },
    onSuccess: (res) => {
      setBanner({
        tone: "ok",
        text: res.created
          ? `Approved & added "${res.transaction.merchant_name || res.transaction.description}" to ${res.transaction.account?.name ?? "account"}.`
          : "Record was already linked to a ledger transaction.",
      });
      refreshAll();
    },
    onError: (err, vars) => {
      if (err instanceof ApiClientError && err.status === 409) {
        openPromoteDrawer(vars.rec, vars.accountId);
        setPDupWarning(
          `${err.message} Check "Confirm potential duplicates" below if this is a distinct transaction.`,
        );
        return;
      }
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Quick approval failed.",
      });
    },
  });

  const ignoreOneMutation = useMutation({
    mutationFn: (recordId: string) => ignoreRawRecord(recordId),
    onSuccess: () => {
      setBanner({ tone: "ok", text: "Marked email as ignored / junk." });
      refreshAll();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Could not ignore email.",
      });
    },
  });

  const ignoreIncompleteMutation = useMutation({
    mutationFn: (ids: string[]) => ignoreRawRecordsBatch(ids),
    onSuccess: (res) => {
      setBanner({
        tone: "ok",
        text: `Marked ${res.ignored_count} incomplete / non-transaction email(s) as ignored.`,
      });
      refreshAll();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Bulk ignore failed.",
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
          ? "Promoted email record to canonical ledger (normalized & categorized)."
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
  });

  const confirmMutation = useMutation({
    mutationFn: ({ matchId, reason }: { matchId: string; reason?: string }) =>
      confirmTransactionMatch(matchId, reason),
    onSuccess: () => {
      setBanner({ tone: "ok", text: "Match confirmed and provenance consolidated." });
      refreshAll();
    },
  });

  const rejectMutation = useMutation({
    mutationFn: ({ matchId, reason }: { matchId: string; reason?: string }) =>
      rejectTransactionMatch(matchId, reason),
    onSuccess: () => {
      setBanner({ tone: "ok", text: "Match rejected; transactions kept independent." });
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

  const incompleteRecordIds = useMemo(
    () =>
      rawRecords
        .filter((rec) => {
          if (
            rec.processing_status === "ignored" ||
            rec.processing_status === "linked" ||
            rec.classification === "statement" ||
            rec.classification === "bill_reminder"
          ) {
            return false;
          }
          const amt = Number(rec.extracted_payload?.amount ?? 0);
          return rec.processing_status === "extracted" && (!Number.isFinite(amt) || amt <= 0);
        })
        .map((r) => r.id),
    [rawRecords],
  );

  const fallbackAccountOptions: DropdownOption<string>[] = useMemo(
    () => [
      { value: "", label: "Match via card/bank last-4 digits only" },
      ...accounts.map((a) => ({
        value: a.id,
        label: `Fallback: ${a.name}`,
        description: a.account_type,
      })),
    ],
    [accounts],
  );

  const drawerAccountOptions: DropdownOption<string>[] = useMemo(
    () =>
      accounts.map((a) => ({
        value: a.id,
        label: a.name,
        description: `${a.account_type}${a.masked_number ? ` · ${a.masked_number}` : ""}`,
      })),
    [accounts],
  );

  const categoryOptions: DropdownOption<string>[] = useMemo(
    () => [
      { value: "", label: "Auto-categorize automatically" },
      ...categories.map((c) => ({ value: c.name, label: c.name })),
    ],
    [categories],
  );

  return (
    <AppShell
      title="Email Review & Approval Queue"
      subtitle="Run AI junk filtering & field extraction, confirm target accounts, and approve transactions into your ledger."
      actions={
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            loading={ragBatchPromoteMutation.isPending}
            onClick={() => ragBatchPromoteMutation.mutate()}
          >
            <BookOpen className="h-4 w-4 text-indigo-600" />
            Index Statements → RAG
          </Button>
          <Button
            size="sm"
            variant="outline"
            loading={smartProcessMutation.isPending}
            onClick={() => smartProcessMutation.mutate()}
          >
            <Wand2 className="h-4 w-4 text-emerald-600" />
            1. AI Sort &amp; Extract
          </Button>
          <Button
            size="sm"
            loading={batchPromoteMutation.isPending}
            disabled={accounts.length === 0}
            onClick={() => batchPromoteMutation.mutate()}
          >
            <Sparkles className="h-4 w-4" />
            2. Auto-Approve Matched
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Guided Pipeline Card */}
        {accounts.length === 0 ? (
          <ErrorAlert
            title="Add at least one Account or Credit Card first"
            message="Synced emails need a destination account (e.g., Kotak XX6392 or ICICI Card •••• 4004) before transactions can post to your ledger."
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
              <div className="space-y-1.5">
                <p className="text-sm font-semibold text-slate-900">
                  2-Step Automatic Pipeline (Code Rules + Groq AI)
                </p>
                <p className="text-xs text-slate-600">
                  <strong>Step 1 (AI Sort &amp; Extract):</strong> Strips promotional junk, keeps
                  statements in Statements/Documents, and cleans merchants &amp; amounts via Groq.{" "}
                  <strong>Step 2 (Auto-Approve):</strong> Links matching last-4 hints to your{" "}
                  <strong>{accounts.length}</strong> account(s), normalizes text, resolves canonical
                  merchants, and categorizes automatically. Historical emails do not disturb today&apos;s
                  base balance.
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <div className="w-60">
                  <Dropdown
                    value={defaultBatchAccountId}
                    onChange={setDefaultBatchAccountId}
                    options={fallbackAccountOptions}
                  />
                </div>
                <Button
                  size="sm"
                  loading={batchPromoteMutation.isPending}
                  onClick={() => batchPromoteMutation.mutate()}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Approve Ready Now
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {batchPromoteResult ? (
          <div className="grid gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 text-xs sm:grid-cols-5">
            <div>
              <p className="text-indigo-600">Scanned</p>
              <p className="text-base font-bold tabular-nums text-slate-900">
                {batchPromoteResult.scanned}
              </p>
            </div>
            <div>
              <p className="text-emerald-700">Approved &amp; Posted</p>
              <p className="text-base font-bold tabular-nums text-emerald-700">
                {batchPromoteResult.promoted}
              </p>
            </div>
            <div>
              <p className="text-amber-700">Needs Account</p>
              <p className="text-base font-bold tabular-nums text-amber-800">
                {batchPromoteResult.needs_account_review}
              </p>
            </div>
            <div>
              <p className="text-slate-600">Already Linked</p>
              <p className="text-base font-bold tabular-nums text-slate-700">
                {batchPromoteResult.skipped_existing}
              </p>
            </div>
            <div>
              <p className="text-rose-700">Duplicates / Incomplete</p>
              <p className="text-base font-bold tabular-nums text-rose-700">
                {batchPromoteResult.duplicates_flagged} / {batchPromoteResult.skipped_incomplete}
              </p>
            </div>
          </div>
        ) : null}

        {ragPromoteResult ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-white px-4 py-3 text-xs">
            <span>
              RAG Batch: scanned {ragPromoteResult.scanned}, promoted{" "}
              <strong>{ragPromoteResult.promoted}</strong>, unchanged {ragPromoteResult.unchanged},
              skipped noise {ragPromoteResult.skipped_noise} ({ragPromoteResult.embedded_chunks}{" "}
              embedded chunks).
            </span>
            <Link href="/documents" className="font-semibold text-indigo-700 hover:underline">
              View in Documents →
            </Link>
          </div>
        ) : null}

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {[
            {
              id: "raw" as const,
              label: `Extracted Emails (${rawRecordsQuery.data?.total ?? 0})`,
              icon: Mail,
            },
            {
              id: "matches" as const,
              label: `Duplicate & Refund Matches (${reviewQueueQuery.data?.total ?? 0})`,
              icon: ClipboardCheck,
            },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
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
                    Confirm destination accounts, ignore any leftover promo emails with ×, or approve
                    transactions into your ledger.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={useLlmForExtract}
                      onChange={(e) => setUseLlmForExtract(e.target.checked)}
                    />
                    Use Groq AI filtering &amp; cleanup
                  </label>
                  <Button
                    size="sm"
                    variant="outline"
                    loading={smartProcessMutation.isPending}
                    onClick={() => smartProcessMutation.mutate()}
                  >
                    <Wand2 className="h-3.5 w-3.5 text-emerald-600" />
                    Sort Pending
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
                  {incompleteRecordIds.length > 0 ? (
                    <Button
                      size="sm"
                      variant="outline"
                      loading={ignoreIncompleteMutation.isPending}
                      onClick={() => ignoreIncompleteMutation.mutate(incompleteRecordIds)}
                      className="text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Ignore {incompleteRecordIds.length} Incomplete
                    </Button>
                  ) : null}
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-2.5 sm:grid-cols-2 lg:max-w-xl">
                <Dropdown
                  value={rawStatusFilter}
                  onChange={(val) => {
                    setRawStatusFilter(val);
                    setRawOffset(0);
                  }}
                  options={RAW_STATUS_OPTIONS}
                />
                <Dropdown
                  value={rawClassFilter}
                  onChange={(val) => {
                    setRawClassFilter(val);
                    setRawOffset(0);
                  }}
                  options={RAW_CLASS_OPTIONS}
                />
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
                  title="No emails waiting in this view"
                  description="Sync more emails on Connections, click 'Sort Pending' above, or switch the state filter to inspect approved or ignored emails."
                />
              ) : (
                <div className="space-y-3">
                  {rawRecords.map((rec) => {
                    const ext = rec.extracted_payload ?? {};
                    const matchedAcc = matchAccountByHint(accounts, ext.account_hint);
                    const pickedAccId = pickedAccounts[rec.id] ?? "";
                    return (
                      <RawEmailQueueCard
                        key={rec.id}
                        record={rec}
                        accounts={accounts}
                        matchedAccount={matchedAcc}
                        pickedAccountId={pickedAccId}
                        onPickAccount={(accId) =>
                          setPickedAccounts((prev) => ({ ...prev, [rec.id]: accId }))
                        }
                        defaultCurrency={currency}
                        expanded={expandedRecordId === rec.id}
                        onToggleExpand={() =>
                          setExpandedRecordId((prev) => (prev === rec.id ? null : rec.id))
                        }
                        onQuickApprove={(accountId) =>
                          quickApproveMutation.mutate({ rec, accountId })
                        }
                        onEdit={(accId) => openPromoteDrawer(rec, accId)}
                        onIgnore={() => ignoreOneMutation.mutate(rec.id)}
                        quickApproving={
                          quickApproveMutation.isPending &&
                          quickApproveMutation.variables?.rec.id === rec.id
                        }
                        ignoring={
                          ignoreOneMutation.isPending && ignoreOneMutation.variables === rec.id
                        }
                        inspectedAttachments={inspectedAttachments}
                        inspectingAttachment={inspectAttachmentMutation.isPending}
                        onInspectAttachment={(attachmentId) =>
                          inspectAttachmentMutation.mutate({ recordId: rec.id, attachmentId })
                        }
                      />
                    );
                  })}
                  <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                    <span className="tabular-nums">
                      Showing {rawOffset + 1}&ndash;
                      {Math.min(
                        rawOffset + rawRecords.length,
                        rawRecordsQuery.data?.total ?? rawOffset + rawRecords.length,
                      )}{" "}
                      of {rawRecordsQuery.data?.total ?? rawRecords.length}
                    </span>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={rawOffset === 0}
                        onClick={() => setRawOffset((o) => Math.max(0, o - rawLimit))}
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        Previous
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={
                          rawOffset + rawRecords.length >= (rawRecordsQuery.data?.total ?? 0)
                        }
                        onClick={() => setRawOffset((o) => o + rawLimit)}
                      >
                        Next
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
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
                  <div className="w-48">
                    <Dropdown
                      value={historyFilter}
                      onChange={setHistoryFilter}
                      options={MATCH_HISTORY_OPTIONS}
                    />
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {historyItems.length === 0 ? (
                  <p className="text-xs text-slate-500">No match audit records found.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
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
        title="Edit & Approve Transaction"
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
                Approve &amp; Post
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

            <div className="space-y-1.5">
              <Label htmlFor="pr-acc">Destination Account</Label>
              <Dropdown
                id="pr-acc"
                value={pAccountId}
                onChange={setPAccountId}
                options={drawerAccountOptions}
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pr-amt">Amount</Label>
                <Input
                  id="pr-amt"
                  type="number"
                  step="0.01"
                  value={pAmount}
                  onChange={(e) => setPAmount(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pr-dir">Flow</Label>
                <Dropdown
                  id="pr-dir"
                  value={pDirection}
                  onChange={setPDirection}
                  options={DIRECTION_OPTIONS}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pr-kind">Kind</Label>
                <Dropdown
                  id="pr-kind"
                  value={pKind}
                  onChange={setPKind}
                  options={KIND_OPTIONS}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pr-merch">Merchant</Label>
                <Input
                  id="pr-merch"
                  value={pMerchant}
                  onChange={(e) => setPMerchant(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pr-method">Payment Method</Label>
                <Dropdown
                  id="pr-method"
                  value={pMethod}
                  onChange={setPMethod}
                  options={METHOD_OPTIONS}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pr-desc">Description</Label>
              <Input id="pr-desc" value={pDesc} onChange={(e) => setPDesc(e.target.value)} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pr-cat">Category (Optional)</Label>
              <Dropdown
                id="pr-cat"
                value={pCategory}
                onChange={setPCategory}
                options={categoryOptions}
              />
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

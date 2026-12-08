"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Layers,
  Plus,
  Sparkles,
  Store,
  Tags,
  Trash2,
  Wand2,
  X,
} from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/providers/AppProviders";
import { CategoriesTab } from "@/components/transactions/CategoriesTab";
import { MerchantsTab } from "@/components/transactions/MerchantsTab";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { EmptyState, ErrorAlert, LoadingSkeleton } from "@/components/ui/state-views";
import {
  ApiClientError,
  batchCategorizeTransactions,
  categorizeTransaction,
  createTransaction,
  deleteTransaction,
  listAccounts,
  listCategoryTaxonomy,
  listTransactions,
  normalizeExistingTransaction,
  normalizePreview,
  overrideTransactionCategory,
  resolveTransactionMerchant,
} from "@/lib/api";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import type {
  NormalizedTransactionResult,
  PaymentMethod,
  TransactionDetailResponse,
  TransactionDirection,
  TransactionKind,
  TransactionStatus,
} from "@/types/api";

type ActiveTab = "ledger" | "merchants" | "categories";

function statusTone(status: string): "emerald" | "amber" | "indigo" | "neutral" {
  switch (status) {
    case "reconciled":
      return "emerald";
    case "posted":
      return "indigo";
    case "pending":
      return "amber";
    default:
      return "neutral";
  }
}

function defaultLocalDatetimeValue(): string {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 16);
}

export default function TransactionsPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<ActiveTab>("ledger");
  const [banner, setBanner] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  // Filters & Pagination
  const [accountFilter, setAccountFilter] = useState("");
  const [kindFilter, setKindFilter] = useState<TransactionKind | "">("");
  const [directionFilter, setDirectionFilter] = useState<TransactionDirection | "">("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<TransactionStatus | "">("");
  const [offset, setOffset] = useState(0);
  const limit = 25;

  // Create Form State
  const [showCreate, setShowCreate] = useState(false);
  const [newAccountId, setNewAccountId] = useState("");
  const [newDirection, setNewDirection] = useState<TransactionDirection>("debit");
  const [newKind, setNewKind] = useState<TransactionKind>("expense");
  const [newAmount, setNewAmount] = useState("");
  const [newCurrency, setNewCurrency] = useState("INR");
  const [newOccurredAt, setNewOccurredAt] = useState(defaultLocalDatetimeValue);
  const [newMerchant, setNewMerchant] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newPaymentMethod, setNewPaymentMethod] = useState<PaymentMethod>("upi");
  const [newCategory, setNewCategory] = useState("");
  const [newStatus, setNewStatus] = useState<TransactionStatus>("posted");
  const [normPreview, setNormPreview] = useState<NormalizedTransactionResult | null>(null);

  // Inspector State
  const [selectedTx, setSelectedTx] = useState<TransactionDetailResponse | null>(null);
  const [overrideCategory, setOverrideCategory] = useState("");
  const [overrideSubcategory, setOverrideSubcategory] = useState("");
  const [learnMerchant, setLearnMerchant] = useState(true);

  const accountsQuery = useQuery({
    queryKey: ["accounts-list", user?.id],
    queryFn: () => listAccounts({ active_only: false }),
  });

  const taxonomyQuery = useQuery({
    queryKey: ["categories-taxonomy"],
    queryFn: () => listCategoryTaxonomy(),
  });

  const transactionsQuery = useQuery({
    queryKey: [
      "transactions",
      user?.id,
      accountFilter,
      kindFilter,
      directionFilter,
      categoryFilter,
      statusFilter,
      offset,
    ],
    queryFn: () =>
      listTransactions({
        account_id: accountFilter || undefined,
        kind: kindFilter || undefined,
        direction: directionFilter || undefined,
        category: categoryFilter || undefined,
        status: statusFilter || undefined,
        limit,
        offset,
      }),
  });

  const refreshLedger = () => {
    void queryClient.invalidateQueries({ queryKey: ["transactions"] });
    void queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
    void queryClient.invalidateQueries({ queryKey: ["accounts-summary"] });
    void queryClient.invalidateQueries({ queryKey: ["accounts-list"] });
  };

  const batchCategorizeMutation = useMutation({
    mutationFn: () => batchCategorizeTransactions({ limit: 100, overwrite: false }),
    onSuccess: (res) => {
      setBanner({
        tone: "ok",
        text: `Batch categorization scanned ${res.scanned} transactions: updated ${res.updated}, skipped ${res.skipped}, remaining uncategorized ${res.uncategorized}.`,
      });
      refreshLedger();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Batch categorization failed.",
      });
    },
  });

  const previewNormMutation = useMutation({
    mutationFn: () =>
      normalizePreview({
        description: newDescription || null,
        merchant_name: newMerchant || null,
        amount: newAmount || null,
        currency: newCurrency || "INR",
        direction: newDirection,
        kind: newKind,
        payment_method: newPaymentMethod,
      }),
    onSuccess: (res) => {
      setNormPreview(res);
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Normalization preview failed.",
      });
    },
  });

  const createMutation = useMutation({
    mutationFn: () =>
      createTransaction({
        account_id: newAccountId || accounts[0]?.id || "",
        direction: newDirection,
        kind: newKind,
        amount: Number(newAmount),
        currency: newCurrency.trim().toUpperCase() || "INR",
        occurred_at: new Date(newOccurredAt).toISOString(),
        merchant_name: newMerchant.trim() || null,
        description: newDescription.trim(),
        category: newCategory || null,
        payment_method: newPaymentMethod,
        status: newStatus,
      }),
    onSuccess: (res) => {
      setShowCreate(false);
      setNewAmount("");
      setNewMerchant("");
      setNewDescription("");
      setNormPreview(null);
      const dupMsg =
        res.potential_duplicate_ids.length > 0
          ? ` (${res.potential_duplicate_ids.length} potential duplicate hint(s) detected.)`
          : "";
      setBanner({
        tone: "ok",
        text: `${res.created ? "Created transaction" : "Replayed idempotent transaction"}${dupMsg}`,
      });
      setSelectedTx(res.transaction);
      refreshLedger();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Failed to create transaction.",
      });
    },
  });

  const normalizeRowMutation = useMutation({
    mutationFn: (txId: string) => normalizeExistingTransaction(txId),
    onSuccess: (updated) => {
      setSelectedTx(updated);
      setBanner({ tone: "ok", text: "Transaction normalized cleanly with original text preserved." });
      refreshLedger();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Normalization failed.",
      });
    },
  });

  const resolveMerchantRowMutation = useMutation({
    mutationFn: (txId: string) => resolveTransactionMerchant(txId, true),
    onSuccess: (updated) => {
      setSelectedTx(updated);
      setBanner({
        tone: "ok",
        text: `Resolved merchant -> ${updated.merchant_name ?? "updated"}.`,
      });
      refreshLedger();
      void queryClient.invalidateQueries({ queryKey: ["merchants"] });
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Merchant resolution failed.",
      });
    },
  });

  const categorizeRowMutation = useMutation({
    mutationFn: (txId: string) => categorizeTransaction(txId, { overwrite: true }),
    onSuccess: (res) => {
      setSelectedTx(res.transaction);
      setOverrideCategory(res.categorization.category);
      setOverrideSubcategory(res.categorization.subcategory ?? "");
      setBanner({
        tone: "ok",
        text: `Categorized as ${res.categorization.category} (${Math.round(Number(res.categorization.confidence) * 100)}% via ${res.categorization.provenance}).`,
      });
      refreshLedger();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Categorization failed.",
      });
    },
  });

  const overrideCategoryMutation = useMutation({
    mutationFn: (txId: string) =>
      overrideTransactionCategory(txId, {
        category: overrideCategory,
        subcategory: overrideSubcategory.trim() || null,
        learn_for_merchant: learnMerchant,
      }),
    onSuccess: (res) => {
      setSelectedTx(res.transaction);
      setBanner({
        tone: "ok",
        text: `Updated category to ${res.categorization.category}${learnMerchant ? " and taught merchant mapping" : ""}.`,
      });
      refreshLedger();
      void queryClient.invalidateQueries({ queryKey: ["merchants"] });
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Category override failed.",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (txId: string) => deleteTransaction(txId),
    onSuccess: () => {
      setSelectedTx(null);
      setBanner({ tone: "ok", text: "Transaction deleted from ledger." });
      refreshLedger();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Delete failed.",
      });
    },
  });

  const accounts = accountsQuery.data?.items ?? [];
  const categories = taxonomyQuery.data?.categories ?? [];
  const transactions = transactionsQuery.data?.items ?? [];
  const totalTx = transactionsQuery.data?.total ?? 0;

  return (
    <AppShell
      title="Transactions & Intelligence"
      subtitle="Canonical ledger with provenance tracking, normalization, merchant aliases, and categorization."
      actions={
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            loading={batchCategorizeMutation.isPending}
            onClick={() => batchCategorizeMutation.mutate()}
          >
            <Sparkles className="h-4 w-4 text-indigo-600" />
            Batch Categorize
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setActiveTab("ledger");
              setShowCreate((prev) => !prev);
            }}
          >
            <Plus className="h-4 w-4" />
            Add Transaction
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          {[
            { id: "ledger" as const, label: "Ledger & Provenance", icon: Layers },
            { id: "merchants" as const, label: "Merchants & Aliases", icon: Store },
            { id: "categories" as const, label: "Categories & Rules", icon: Tags },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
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

        {activeTab === "merchants" ? <MerchantsTab /> : null}
        {activeTab === "categories" ? <CategoriesTab /> : null}

        {activeTab === "ledger" ? (
          <div className="space-y-6">
            {/* Add Transaction Card */}
            {showCreate ? (
              <Card className="border-emerald-200">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle>Record Canonical Transaction</CardTitle>
                      <CardDescription>
                        Add an expense, income, or refund entry and preview normalization before
                        saving.
                      </CardDescription>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => setShowCreate(false)}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {accounts.length === 0 ? (
                    <ErrorAlert
                      title="No financial account found"
                      message="Create at least one bank, cash, wallet, or credit card account first before recording manual transactions."
                      action={
                        <Link href="/accounts">
                          <Button size="sm">Go to Accounts</Button>
                        </Link>
                      }
                    />
                  ) : (
                    <>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="space-y-1">
                          <Label htmlFor="tx-account">Account</Label>
                          <Select
                            id="tx-account"
                            value={newAccountId || accounts[0]?.id || ""}
                            onChange={(e) => setNewAccountId(e.target.value)}
                          >
                            {accounts.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.name} ({a.currency})
                              </option>
                            ))}
                          </Select>
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="tx-dir">Direction &amp; Kind</Label>
                          <div className="flex gap-1.5">
                            <Select
                              id="tx-dir"
                              value={newDirection}
                              onChange={(e) =>
                                setNewDirection(e.target.value as TransactionDirection)
                              }
                            >
                              <option value="debit">debit</option>
                              <option value="credit">credit</option>
                            </Select>
                            <Select
                              value={newKind}
                              onChange={(e) => setNewKind(e.target.value as TransactionKind)}
                            >
                              <option value="expense">expense</option>
                              <option value="income">income</option>
                              <option value="refund">refund</option>
                              <option value="transfer">transfer</option>
                              <option value="card_payment">card_payment</option>
                            </Select>
                          </div>
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="tx-amt">Amount &amp; Currency</Label>
                          <div className="flex gap-1.5">
                            <Input
                              id="tx-amt"
                              type="number"
                              step="0.01"
                              placeholder="450.00"
                              value={newAmount}
                              onChange={(e) => setNewAmount(e.target.value)}
                            />
                            <Input
                              className="w-20"
                              value={newCurrency}
                              onChange={(e) => setNewCurrency(e.target.value)}
                            />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="tx-dt">Occurred At</Label>
                          <Input
                            id="tx-dt"
                            type="datetime-local"
                            value={newOccurredAt}
                            onChange={(e) => setNewOccurredAt(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="tx-merch">Merchant / Payee</Label>
                          <Input
                            id="tx-merch"
                            placeholder="UPI/DR/SWIGGY or Amazon"
                            value={newMerchant}
                            onChange={(e) => setNewMerchant(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1 lg:col-span-2">
                          <Label htmlFor="tx-desc">Raw Description</Label>
                          <Input
                            id="tx-desc"
                            placeholder="UPI-SWIGGY-ORDER-8342-HDFC"
                            value={newDescription}
                            onChange={(e) => setNewDescription(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="tx-method">Method &amp; Status</Label>
                          <div className="flex gap-1.5">
                            <Select
                              id="tx-method"
                              value={newPaymentMethod}
                              onChange={(e) => setNewPaymentMethod(e.target.value as PaymentMethod)}
                            >
                              <option value="upi">upi</option>
                              <option value="credit_card">credit_card</option>
                              <option value="debit_card">debit_card</option>
                              <option value="net_banking">net_banking</option>
                              <option value="bank_transfer">bank_transfer</option>
                              <option value="auto_debit">auto_debit</option>
                              <option value="cash">cash</option>
                            </Select>
                            <Select
                              value={newStatus}
                              onChange={(e) => setNewStatus(e.target.value as TransactionStatus)}
                            >
                              <option value="posted">posted</option>
                              <option value="pending">pending</option>
                              <option value="reconciled">reconciled</option>
                            </Select>
                          </div>
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <div className="space-y-1">
                          <Label htmlFor="tx-cat">Category (optional)</Label>
                          <Select
                            id="tx-cat"
                            value={newCategory}
                            onChange={(e) => setNewCategory(e.target.value)}
                          >
                            <option value="">Auto-categorize later</option>
                            {categories.map((c) => (
                              <option key={c.name} value={c.name}>
                                {c.name}
                              </option>
                            ))}
                          </Select>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          loading={previewNormMutation.isPending}
                          disabled={!newDescription.trim() && !newMerchant.trim()}
                          onClick={() => previewNormMutation.mutate()}
                        >
                          <Wand2 className="h-3.5 w-3.5 text-indigo-600" />
                          Preview Normalization
                        </Button>
                        <Button
                          size="sm"
                          loading={createMutation.isPending}
                          disabled={!newAmount || Number(newAmount) <= 0}
                          onClick={() => createMutation.mutate()}
                        >
                          Save Transaction
                        </Button>
                      </div>

                      {normPreview ? (
                        <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-semibold text-slate-900">
                              Cleaned: {normPreview.normalized_description || "—"}
                            </p>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                if (normPreview.cleaned_merchant_name) {
                                  setNewMerchant(normPreview.cleaned_merchant_name);
                                }
                                if (normPreview.normalized_description) {
                                  setNewDescription(normPreview.normalized_description);
                                }
                                if (normPreview.payment_method) {
                                  setNewPaymentMethod(normPreview.payment_method);
                                }
                              }}
                            >
                              Apply Cleaned Values
                            </Button>
                          </div>
                          <p className="mt-1 text-slate-600">
                            Merchant:{" "}
                            <span className="font-medium">
                              {normPreview.cleaned_merchant_name ?? "—"}
                            </span>{" "}
                            · Ref:{" "}
                            <span className="font-mono">{normPreview.reference_number ?? "—"}</span>{" "}
                            · Hint:{" "}
                            <span className="font-mono">{normPreview.account_hint ?? "—"}</span>
                          </p>
                        </div>
                      ) : null}
                    </>
                  )}
                </CardContent>
              </Card>
            ) : null}

            {/* Filters */}
            <Card>
              <CardHeader>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <CardTitle>Canonical Ledger ({totalTx})</CardTitle>
                    <CardDescription>
                      Click any transaction to inspect raw source provenance, normalize, or adjust
                      merchant/category mappings.
                    </CardDescription>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex lg:flex-wrap">
                    <Select
                      className="w-36"
                      value={accountFilter}
                      onChange={(e) => {
                        setAccountFilter(e.target.value);
                        setOffset(0);
                      }}
                    >
                      <option value="">All Accounts</option>
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </Select>
                    <Select
                      className="w-32"
                      value={kindFilter}
                      onChange={(e) => {
                        setKindFilter(e.target.value as TransactionKind | "");
                        setOffset(0);
                      }}
                    >
                      <option value="">All Kinds</option>
                      <option value="expense">expense</option>
                      <option value="income">income</option>
                      <option value="refund">refund</option>
                      <option value="transfer">transfer</option>
                      <option value="card_payment">card_payment</option>
                    </Select>
                    <Select
                      className="w-28"
                      value={directionFilter}
                      onChange={(e) => {
                        setDirectionFilter(e.target.value as TransactionDirection | "");
                        setOffset(0);
                      }}
                    >
                      <option value="">All Flows</option>
                      <option value="debit">debit</option>
                      <option value="credit">credit</option>
                    </Select>
                    <Select
                      className="w-36"
                      value={categoryFilter}
                      onChange={(e) => {
                        setCategoryFilter(e.target.value);
                        setOffset(0);
                      }}
                    >
                      <option value="">All Categories</option>
                      {categories.map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </Select>
                    <Select
                      className="w-32"
                      value={statusFilter}
                      onChange={(e) => {
                        setStatusFilter(e.target.value as TransactionStatus | "");
                        setOffset(0);
                      }}
                    >
                      <option value="">All Status</option>
                      <option value="posted">posted</option>
                      <option value="pending">pending</option>
                      <option value="reconciled">reconciled</option>
                    </Select>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {transactionsQuery.isLoading ? (
                  <LoadingSkeleton className="h-56 w-full" />
                ) : transactionsQuery.isError ? (
                  <ErrorAlert
                    message={
                      transactionsQuery.error instanceof ApiClientError
                        ? transactionsQuery.error.message
                        : "Failed to load transactions."
                    }
                  />
                ) : transactions.length === 0 ? (
                  <EmptyState
                    title="No matching transactions"
                    description="Sync Gmail financial alerts or record a manual transaction to populate your canonical ledger."
                    action={
                      <Button size="sm" onClick={() => setShowCreate(true)}>
                        Add Transaction
                      </Button>
                    }
                  />
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                          <tr>
                            <th className="py-2.5 pr-4">Date</th>
                            <th className="py-2.5 pr-4">Merchant / Description</th>
                            <th className="py-2.5 pr-4">Account</th>
                            <th className="py-2.5 pr-4">Category</th>
                            <th className="py-2.5 pr-4">Kind / Method</th>
                            <th className="py-2.5 pr-4 text-right">Amount</th>
                            <th className="py-2.5 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {transactions.map((tx) => {
                            const selected = selectedTx?.id === tx.id;
                            return (
                              <tr
                                key={tx.id}
                                onClick={() => {
                                  setSelectedTx(tx);
                                  setOverrideCategory(tx.category ?? categories[0]?.name ?? "");
                                  setOverrideSubcategory(tx.subcategory ?? "");
                                }}
                                className={`cursor-pointer transition ${
                                  selected ? "bg-emerald-50/70" : "hover:bg-slate-50"
                                }`}
                              >
                                <td className="py-3 pr-4 whitespace-nowrap text-slate-500">
                                  {formatDateTime(tx.occurred_at)}
                                </td>
                                <td className="max-w-xs py-3 pr-4">
                                  <p className="truncate font-semibold text-slate-900">
                                    {tx.merchant_name || tx.description || "Transaction"}
                                  </p>
                                  {tx.merchant_name && tx.description ? (
                                    <p className="truncate text-[11px] text-slate-500">
                                      {tx.description}
                                    </p>
                                  ) : null}
                                </td>
                                <td className="py-3 pr-4 whitespace-nowrap text-slate-600">
                                  {tx.account?.name ?? "Account"}
                                </td>
                                <td className="py-3 pr-4">
                                  {tx.category ? (
                                    <Badge tone="indigo">
                                      {tx.category}
                                      {tx.subcategory ? ` · ${tx.subcategory}` : ""}
                                    </Badge>
                                  ) : (
                                    <Badge tone="amber">Uncategorized</Badge>
                                  )}
                                </td>
                                <td className="py-3 pr-4 whitespace-nowrap text-slate-600">
                                  <span className="font-mono">{tx.kind}</span> ·{" "}
                                  <span className="text-slate-400">{tx.payment_method}</span>
                                </td>
                                <td
                                  className={`py-3 pr-4 text-right font-semibold whitespace-nowrap ${
                                    tx.direction === "credit"
                                      ? "text-emerald-600"
                                      : "text-slate-900"
                                  }`}
                                >
                                  <span className="inline-flex items-center gap-1">
                                    {tx.direction === "credit" ? (
                                      <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-500" />
                                    ) : (
                                      <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" />
                                    )}
                                    {tx.direction === "credit" ? "+" : "-"}
                                    {formatCurrency(tx.amount, tx.currency)}
                                  </span>
                                </td>
                                <td className="py-3 text-right">
                                  <Badge tone={statusTone(tx.status)}>{tx.status}</Badge>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Pagination */}
                    <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3 text-xs text-slate-500">
                      <span>
                        Showing {offset + 1}–{Math.min(offset + limit, totalTx)} of {totalTx}
                      </span>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={offset === 0}
                          onClick={() => setOffset((prev) => Math.max(0, prev - limit))}
                        >
                          <ChevronLeft className="h-4 w-4" />
                          Previous
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={offset + limit >= totalTx}
                          onClick={() => setOffset((prev) => prev + limit)}
                        >
                          Next
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>

            {/* Selected Transaction Provenance & Intelligence Inspector */}
            {selectedTx ? (
              <Card className="border-indigo-200">
                <CardHeader>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <CardTitle>
                        Inspector: {selectedTx.merchant_name || selectedTx.description}
                      </CardTitle>
                      <CardDescription>
                        {formatCurrency(selectedTx.amount, selectedTx.currency)} (
                        {selectedTx.direction}) · {formatDateTime(selectedTx.occurred_at)} · ID{" "}
                        <span className="font-mono">{selectedTx.id}</span>
                      </CardDescription>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => setSelectedTx(null)}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-5 text-xs">
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      loading={normalizeRowMutation.isPending}
                      onClick={() => normalizeRowMutation.mutate(selectedTx.id)}
                    >
                      <Wand2 className="h-3.5 w-3.5 text-indigo-600" />
                      Normalize Text
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      loading={resolveMerchantRowMutation.isPending}
                      onClick={() => resolveMerchantRowMutation.mutate(selectedTx.id)}
                    >
                      <Store className="h-3.5 w-3.5 text-emerald-600" />
                      Resolve Merchant
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      loading={categorizeRowMutation.isPending}
                      onClick={() => categorizeRowMutation.mutate(selectedTx.id)}
                    >
                      <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                      Auto-Categorize
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      loading={deleteMutation.isPending}
                      onClick={() => deleteMutation.mutate(selectedTx.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </Button>
                  </div>

                  {/* Category Override */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <p className="font-semibold text-slate-900">Manual Category Override</p>
                    <div className="mt-3 grid gap-3 sm:grid-cols-3">
                      <Select
                        value={overrideCategory}
                        onChange={(e) => setOverrideCategory(e.target.value)}
                      >
                        {categories.map((c) => (
                          <option key={c.name} value={c.name}>
                            {c.name}
                          </option>
                        ))}
                      </Select>
                      <Input
                        placeholder="Subcategory (optional)"
                        value={overrideSubcategory}
                        onChange={(e) => setOverrideSubcategory(e.target.value)}
                      />
                      <Button
                        size="sm"
                        loading={overrideCategoryMutation.isPending}
                        disabled={!overrideCategory}
                        onClick={() => overrideCategoryMutation.mutate(selectedTx.id)}
                      >
                        Apply Override
                      </Button>
                    </div>
                    <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-slate-600">
                      <input
                        type="checkbox"
                        checked={learnMerchant}
                        onChange={(e) => setLearnMerchant(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      Teach linked canonical merchant this category for future transactions
                    </label>
                  </div>

                  {selectedTx.notes ? (
                    <div className="rounded-xl border border-slate-200 bg-white p-3">
                      <p className="text-[11px] font-semibold uppercase text-slate-400">
                        Ledger Notes / Raw History
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-slate-700">{selectedTx.notes}</p>
                    </div>
                  ) : null}

                  {/* Provenance Sources */}
                  <div>
                    <p className="mb-2 text-[11px] font-semibold uppercase text-slate-500">
                      Provenance Sources ({selectedTx.sources.length})
                    </p>
                    {selectedTx.sources.length === 0 ? (
                      <p className="text-slate-400">No source provenance rows linked.</p>
                    ) : (
                      <div className="space-y-2">
                        {selectedTx.sources.map((src) => (
                          <div
                            key={src.id}
                            className="rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <Badge tone={src.is_primary ? "emerald" : "neutral"}>
                                  {src.source_type}
                                </Badge>
                                <span className="font-mono text-slate-700">{src.external_ref}</span>
                              </div>
                              {src.confidence ? (
                                <span className="text-slate-500">
                                  Confidence: {Math.round(Number(src.confidence) * 100)}%
                                </span>
                              ) : null}
                            </div>
                            {src.raw_text ? (
                              <p className="mt-1.5 text-slate-600">{src.raw_text}</p>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            ) : null}
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}

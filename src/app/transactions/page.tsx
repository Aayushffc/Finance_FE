"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Layers,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Store,
  Tags,
  X,
} from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/providers/AppProviders";
import { CategoriesTab } from "@/components/transactions/CategoriesTab";
import { MerchantsTab } from "@/components/transactions/MerchantsTab";
import { TransactionCreateDrawer } from "@/components/transactions/TransactionCreateDrawer";
import { TransactionInspectorDrawer } from "@/components/transactions/TransactionInspectorDrawer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dropdown, type DropdownOption } from "@/components/ui/dropdown";
import { Input } from "@/components/ui/input";
import { EmptyState, ErrorAlert, LoadingSkeleton } from "@/components/ui/state-views";
import {
  ApiClientError,
  batchCategorizeTransactions,
  listAccounts,
  listCategoryTaxonomy,
  listTransactions,
} from "@/lib/api";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import type {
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

const KIND_FILTER_OPTIONS: DropdownOption<TransactionKind | "">[] = [
  { value: "", label: "All Kinds" },
  { value: "expense", label: "Expense" },
  { value: "income", label: "Income" },
  { value: "refund", label: "Refund" },
  { value: "transfer", label: "Transfer" },
  { value: "card_payment", label: "Card Payment" },
];

const DIRECTION_FILTER_OPTIONS: DropdownOption<TransactionDirection | "">[] = [
  { value: "", label: "All Flows" },
  { value: "debit", label: "Money Out (Debit)" },
  { value: "credit", label: "Money In (Credit)" },
];

const STATUS_FILTER_OPTIONS: DropdownOption<TransactionStatus | "">[] = [
  { value: "", label: "All Status" },
  { value: "posted", label: "Posted" },
  { value: "pending", label: "Pending" },
  { value: "reconciled", label: "Reconciled" },
];

export default function TransactionsPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<ActiveTab>("ledger");
  const [banner, setBanner] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  // Filters & Pagination
  const [searchQuery, setSearchQuery] = useState("");
  const [accountFilter, setAccountFilter] = useState("");
  const [kindFilter, setKindFilter] = useState<TransactionKind | "">("");
  const [directionFilter, setDirectionFilter] = useState<TransactionDirection | "">("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<TransactionStatus | "">("");
  const [offset, setOffset] = useState(0);
  const limit = 25;

  // Drawers
  const [createDrawerOpen, setCreateDrawerOpen] = useState(false);
  const [selectedTx, setSelectedTx] = useState<TransactionDetailResponse | null>(null);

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

  const refreshLedger = (invalidateMerchants = false) => {
    void queryClient.invalidateQueries({ queryKey: ["transactions"] });
    void queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
    void queryClient.invalidateQueries({ queryKey: ["accounts-summary"] });
    void queryClient.invalidateQueries({ queryKey: ["accounts-list"] });
    void queryClient.invalidateQueries({ queryKey: ["categories-taxonomy"] });
    if (invalidateMerchants) {
      void queryClient.invalidateQueries({ queryKey: ["merchants"] });
    }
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

  const accounts = accountsQuery.data?.items ?? [];
  const categories = taxonomyQuery.data?.categories ?? [];
  const categoryNames = useMemo(() => categories.map((c) => c.name), [categories]);
  const transactions = transactionsQuery.data?.items ?? [];
  const totalTx = transactionsQuery.data?.total ?? 0;

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return transactions;
    return transactions.filter((tx) => {
      const hay = `${tx.merchant_name ?? ""} ${tx.description ?? ""} ${tx.category ?? ""} ${tx.account?.name ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [transactions, searchQuery]);

  const pageStats = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    let uncategorized = 0;
    for (const tx of filteredTransactions) {
      const amt = Number(tx.amount) || 0;
      if (tx.direction === "credit") inflow += amt;
      else outflow += amt;
      if (!tx.category) uncategorized += 1;
    }
    return {
      inflow,
      outflow,
      uncategorized,
      currency: filteredTransactions[0]?.currency ?? user?.default_currency ?? "INR",
    };
  }, [filteredTransactions, user?.default_currency]);

  const accountFilterOptions: DropdownOption<string>[] = useMemo(
    () => [
      { value: "", label: "All Accounts" },
      ...accounts.map((a) => ({ value: a.id, label: a.name })),
    ],
    [accounts],
  );

  const categoryFilterOptions: DropdownOption<string>[] = useMemo(
    () => [
      { value: "", label: "All Categories" },
      ...categoryNames.map((name) => ({ value: name, label: name })),
    ],
    [categoryNames],
  );

  const hasActiveFilters = Boolean(
    searchQuery || accountFilter || kindFilter || directionFilter || categoryFilter || statusFilter,
  );

  const clearFilters = () => {
    setSearchQuery("");
    setAccountFilter("");
    setKindFilter("");
    setDirectionFilter("");
    setCategoryFilter("");
    setStatusFilter("");
    setOffset(0);
  };

  return (
    <AppShell
      title="Transactions"
      subtitle="Review your ledger, merchants, and spending categories."
      actions={
        <div className="flex flex-wrap gap-2">
          {activeTab === "ledger" ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                title="Categorizes up to 100 uncategorized transactions without replacing existing categories."
                loading={batchCategorizeMutation.isPending}
                disabled={(taxonomyQuery.data?.uncategorized_transaction_count ?? 0) === 0}
                onClick={() => batchCategorizeMutation.mutate()}
              >
                <Sparkles className="h-4 w-4 text-indigo-600" />
                Auto-categorize
              </Button>
              <span className="text-[11px] text-slate-500">
                {taxonomyQuery.data?.uncategorized_transaction_count ?? "…"} uncategorized · up to 100 per run
              </span>
            </div>
          ) : null}
          <Button
            size="sm"
            onClick={() => {
              setActiveTab("ledger");
              setCreateDrawerOpen(true);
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
            { id: "ledger" as const, label: "Ledger", icon: Layers },
            { id: "merchants" as const, label: "Merchants", icon: Store },
            { id: "categories" as const, label: "Categories", icon: Tags },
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
          <div className="space-y-5">
            {/* Compact Page Summary Strip */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
                <p className="text-[11px] font-medium text-slate-500">Total Ledger Entries</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-slate-900">{totalTx}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
                <p className="text-[11px] font-medium text-slate-500">Page Debits (Outflow)</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-slate-900">
                  {formatCurrency(pageStats.outflow, pageStats.currency)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
                <p className="text-[11px] font-medium text-slate-500">Page Credits (Inflow)</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-emerald-600">
                  +{formatCurrency(pageStats.inflow, pageStats.currency)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
                <p className="text-[11px] font-medium text-slate-500">Uncategorized on this page</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-amber-600">
                  {pageStats.uncategorized}
                </p>
              </div>
            </div>

            <Card>
              <CardHeader className="space-y-3">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <CardTitle>Canonical Ledger</CardTitle>
                    <CardDescription>
                      Click any row to open the Inspector drawer, adjust categories, or inspect email
                      provenance.
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative w-full sm:w-64">
                      <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <Input
                        className="pl-8"
                        placeholder="Search merchant or description..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                      />
                    </div>
                    {hasActiveFilters ? (
                      <Button size="sm" variant="ghost" onClick={clearFilters}>
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reset
                      </Button>
                    ) : null}
                  </div>
                </div>

                {/* Clean Custom Dropdown Filter Row */}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                  <Dropdown
                    value={accountFilter}
                    onChange={(v) => {
                      setAccountFilter(v);
                      setOffset(0);
                    }}
                    options={accountFilterOptions}
                  />
                  <Dropdown
                    value={kindFilter}
                    onChange={(v) => {
                      setKindFilter(v);
                      setOffset(0);
                    }}
                    options={KIND_FILTER_OPTIONS}
                  />
                  <Dropdown
                    value={directionFilter}
                    onChange={(v) => {
                      setDirectionFilter(v);
                      setOffset(0);
                    }}
                    options={DIRECTION_FILTER_OPTIONS}
                  />
                  <Dropdown
                    value={categoryFilter}
                    onChange={(v) => {
                      setCategoryFilter(v);
                      setOffset(0);
                    }}
                    options={categoryFilterOptions}
                  />
                  <Dropdown
                    value={statusFilter}
                    onChange={(v) => {
                      setStatusFilter(v);
                      setOffset(0);
                    }}
                    options={STATUS_FILTER_OPTIONS}
                  />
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
                ) : filteredTransactions.length === 0 ? (
                  <EmptyState
                    title="No matching transactions"
                    description={
                      hasActiveFilters
                        ? "Try clearing filters or search keywords to view all posted transactions."
                        : "Sync Gmail financial alerts or record a manual transaction to populate your canonical ledger."
                    }
                    action={
                      hasActiveFilters ? (
                        <Button size="sm" variant="outline" onClick={clearFilters}>
                          Clear Filters
                        </Button>
                      ) : (
                        <Button size="sm" onClick={() => setCreateDrawerOpen(true)}>
                          Add Transaction
                        </Button>
                      )
                    }
                  />
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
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
                          {filteredTransactions.map((tx) => {
                            const selected = selectedTx?.id === tx.id;
                            return (
                              <tr
                                key={tx.id}
                                onClick={() => setSelectedTx(tx)}
                                className={`cursor-pointer transition ${
                                  selected ? "bg-emerald-50/70" : "hover:bg-slate-50"
                                }`}
                              >
                                <td className="whitespace-nowrap py-3 pr-4 text-slate-500">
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
                                <td className="whitespace-nowrap py-3 pr-4 text-slate-600">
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
                                <td className="whitespace-nowrap py-3 pr-4 text-slate-600">
                                  <span className="font-mono">{tx.kind}</span> ·{" "}
                                  <span className="text-slate-400">{tx.payment_method}</span>
                                </td>
                                <td
                                  className={`whitespace-nowrap py-3 pr-4 text-right font-semibold tabular-nums ${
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
          </div>
        ) : null}

        <TransactionCreateDrawer
          open={createDrawerOpen}
          onClose={() => setCreateDrawerOpen(false)}
          accounts={accounts}
          categoryNames={categoryNames}
          onCreated={(tx, msg) => {
            setSelectedTx(tx);
            setBanner({ tone: "ok", text: msg });
            refreshLedger();
          }}
          onError={(msg) => setBanner({ tone: "err", text: msg })}
        />

        <TransactionInspectorDrawer
          transaction={selectedTx}
          categoryNames={categoryNames}
          onClose={() => setSelectedTx(null)}
          onUpdated={(tx, msg, invalidateMerchants) => {
            setSelectedTx(tx);
            setBanner({ tone: "ok", text: msg });
            refreshLedger(invalidateMerchants);
          }}
          onError={(msg) => setBanner({ tone: "err", text: msg })}
        />
      </div>
    </AppShell>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bot,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  FileText,
  Landmark,
  Link2,
  Plus,
  Sparkles,
  TrendingDown,
  TrendingUp,
  UploadCloud,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/providers/AppProviders";
import { TransactionCreateDrawer } from "@/components/transactions/TransactionCreateDrawer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorAlert, LoadingSkeleton } from "@/components/ui/state-views";
import {
  ApiClientError,
  getDashboardOverview,
  listAccounts,
  listCategoryTaxonomy,
} from "@/lib/api";
import { formatCurrency, formatDateOnly } from "@/lib/utils";

const PERIOD_OPTIONS = [
  { label: "3M", months: 3 },
  { label: "6M", months: 6 },
  { label: "12M", months: 12 },
] as const;

export default function DashboardPage() {
  const queryClient = useQueryClient();
  const { user, isAuthenticated } = useAuth();

  const [months, setMonths] = useState<number>(6);
  const [createOpen, setCreateOpen] = useState(false);
  const [banner, setBanner] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const dashboardQuery = useQuery({
    queryKey: ["dashboard-overview", user?.id, months],
    queryFn: () => getDashboardOverview(months),
    enabled: isAuthenticated,
  });

  const accountsQuery = useQuery({
    queryKey: ["accounts-list", user?.id],
    queryFn: () => listAccounts({ active_only: true }),
    enabled: isAuthenticated,
  });

  const taxonomyQuery = useQuery({
    queryKey: ["categories-taxonomy"],
    queryFn: () => listCategoryTaxonomy(),
    enabled: isAuthenticated,
  });

  const data = dashboardQuery.data;
  const currency = data?.primary_currency ?? user?.default_currency ?? "INR";
  const accounts = accountsQuery.data?.items ?? [];
  const categoryNames = (taxonomyQuery.data?.categories ?? []).map((c) => c.name);

  const chartSeries = (data?.monthly_cashflow_series ?? []).map((pt) => ({
    month: pt.month_label,
    Income: Number(pt.income),
    Expenses: Number(pt.expenses),
    Net: Number(pt.net_cashflow),
  }));

  return (
    <AppShell
      title="Financial Overview"
      subtitle="Live balances, monthly cashflow, spending breakdown, and recurring obligations."
      actions={
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            Add Transaction
          </Button>
          <Link href="/statements">
            <Button size="sm" variant="primary">
              <UploadCloud className="h-3.5 w-3.5" />
              Import Statement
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

        {/* Interactive Quick Actions & Period Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white px-4 py-3 shadow-2xs">
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/assistant">
              <Button size="sm" variant="secondary">
                <Bot className="h-3.5 w-3.5" />
                Ask FinSight AI
              </Button>
            </Link>
            <Link href="/connections">
              <Button size="sm" variant="outline">
                <Link2 className="h-3.5 w-3.5" />
                Sync Gmail
              </Button>
            </Link>
            <Link href="/review-queue">
              <Button size="sm" variant="outline">
                <ClipboardCheck className="h-3.5 w-3.5" />
                Review Queue
              </Button>
            </Link>
            <Link href="/accounts">
              <Button size="sm" variant="outline">
                <Landmark className="h-3.5 w-3.5" />
                Accounts
              </Button>
            </Link>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="font-medium text-slate-500">Cashflow range:</span>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
              {PERIOD_OPTIONS.map((opt) => {
                const active = months === opt.months;
                return (
                  <button
                    key={opt.months}
                    type="button"
                    onClick={() => setMonths(opt.months)}
                    className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                      active
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {dashboardQuery.isLoading ? (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <LoadingSkeleton className="h-28" />
              <LoadingSkeleton className="h-28" />
              <LoadingSkeleton className="h-28" />
              <LoadingSkeleton className="h-28" />
            </div>
            <LoadingSkeleton className="h-72" />
          </div>
        ) : dashboardQuery.isError ? (
          <ErrorAlert
            title="Unable to load dashboard"
            message={
              dashboardQuery.error instanceof ApiClientError
                ? dashboardQuery.error.message
                : "Check backend connection."
            }
            action={
              <Button size="sm" variant="outline" onClick={() => void dashboardQuery.refetch()}>
                Retry
              </Button>
            }
          />
        ) : data ? (
          <>
            {/* Top KPI Grid */}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Card>
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">Net Position</span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                      <Landmark className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-2.5 text-2xl font-bold tracking-tight tabular-nums text-slate-900">
                    {formatCurrency(data.balance_summary.net_position, currency)}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between text-xs">
                    <span className="text-slate-500 tabular-nums">
                      Assets {formatCurrency(data.balance_summary.total_liquid_assets, currency)}
                    </span>
                    <Link
                      href="/accounts"
                      className="inline-flex items-center gap-0.5 font-medium text-emerald-700 hover:text-emerald-800"
                    >
                      Manage
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">Card Liabilities</span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                      <CreditCard className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-2.5 text-2xl font-bold tracking-tight tabular-nums text-slate-900">
                    {formatCurrency(data.balance_summary.credit_card_outstanding, currency)}
                  </p>
                  <p className="mt-1.5 text-xs tabular-nums text-slate-500">
                    Available credit{" "}
                    {formatCurrency(data.balance_summary.total_available_credit, currency)}
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">Monthly Income</span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                      <ArrowUpRight className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-2.5 text-2xl font-bold tracking-tight tabular-nums text-emerald-700">
                    {formatCurrency(data.monthly_income, currency)}
                  </p>
                  <p className="mt-1.5 text-xs tabular-nums text-slate-500">
                    Net cashflow {formatCurrency(data.net_cashflow, currency)}
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">Monthly Expenses</span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
                      <ArrowDownRight className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-2.5 text-2xl font-bold tracking-tight tabular-nums text-slate-900">
                    {formatCurrency(data.monthly_expenses, currency)}
                  </p>
                  <div className="mt-1.5 flex items-center gap-1.5 text-xs">
                    {data.expense_change_percent !== null ? (
                      <span
                        className={`inline-flex items-center gap-0.5 font-medium tabular-nums ${
                          Number(data.expense_change_percent) > 0
                            ? "text-rose-600"
                            : "text-emerald-700"
                        }`}
                      >
                        {Number(data.expense_change_percent) > 0 ? (
                          <TrendingUp className="h-3.5 w-3.5" />
                        ) : (
                          <TrendingDown className="h-3.5 w-3.5" />
                        )}
                        {data.expense_change_percent}% vs last month
                      </span>
                    ) : (
                      <span className="text-slate-400">No prior-month baseline</span>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Cashflow Chart + Backend Observations */}
            <div className="grid gap-6 lg:grid-cols-3">
              <Card className="lg:col-span-2">
                <CardHeader className="flex-row items-start justify-between gap-2">
                  <div>
                    <CardTitle>Monthly Income vs Expenses</CardTitle>
                    <CardDescription>
                      Last {months} months excluding self-transfers &amp; card bill payments.
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" />
                      Income
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-xs bg-slate-800" />
                      Expenses
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748b" }} />
                      <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#ffffff",
                          borderColor: "#cbd5e1",
                          borderRadius: "10px",
                          fontSize: "12px",
                          boxShadow: "0 4px 12px rgba(15, 23, 42, 0.08)",
                        }}
                      />
                      <Bar dataKey="Income" fill="#059669" radius={[5, 5, 0, 0]} />
                      <Bar dataKey="Expenses" fill="#1e293b" radius={[5, 5, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-emerald-600" />
                    Financial Signals
                  </CardTitle>
                  <CardDescription>Deterministic insights from your ledger.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {data.observations.length === 0 ? (
                    <EmptyState
                      title="No signals yet"
                      description="Import a bank statement or sync Gmail to surface spending and recurring alerts."
                      action={
                        <Link href="/statements">
                          <Button size="sm" variant="outline">
                            <UploadCloud className="h-3.5 w-3.5" />
                            Import Statement
                          </Button>
                        </Link>
                      }
                    />
                  ) : (
                    data.observations.map((obs) => (
                      <div
                        key={obs.id}
                        className="rounded-xl border border-slate-200/80 bg-slate-50/90 p-3 text-xs"
                      >
                        <div className="flex items-start gap-2.5">
                          {obs.severity === "warning" ? (
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                          ) : obs.severity === "positive" ? (
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          ) : (
                            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-600" />
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900">{obs.title}</p>
                            <p className="mt-0.5 text-slate-600">{obs.detail}</p>
                            <p className="mt-1 text-[10px] font-medium text-slate-400 uppercase">
                              {obs.source}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Categories + Recent Transactions + Upcoming Recurring / Docs */}
            <div className="grid gap-6 lg:grid-cols-3">
              <Card>
                <CardHeader className="flex-row items-start justify-between gap-2">
                  <div>
                    <CardTitle>Spending by Category</CardTitle>
                    <CardDescription>Current month distribution.</CardDescription>
                  </div>
                  <Link
                    href="/transactions"
                    className="text-xs font-medium text-emerald-700 hover:text-emerald-800"
                  >
                    Explore
                  </Link>
                </CardHeader>
                <CardContent className="space-y-3">
                  {data.spending_by_category.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-xs text-slate-500">
                      No expense categories recorded this month.
                    </p>
                  ) : (
                    data.spending_by_category.slice(0, 6).map((cat) => (
                      <div key={`${cat.currency}-${cat.category}`} className="space-y-1.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-slate-800">{cat.category}</span>
                          <span className="font-semibold tabular-nums text-slate-900">
                            {formatCurrency(cat.total_amount, cat.currency)}
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-emerald-600"
                            style={{ width: `${Math.min(100, Number(cat.share_percent))}%` }}
                          />
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex-row items-start justify-between gap-2">
                  <div>
                    <CardTitle>Recent Transactions</CardTitle>
                    <CardDescription>Latest canonical ledger entries.</CardDescription>
                  </div>
                  <Link
                    href="/transactions"
                    className="text-xs font-medium text-emerald-700 hover:text-emerald-800"
                  >
                    View all
                  </Link>
                </CardHeader>
                <CardContent className="space-y-2">
                  {data.recent_transactions.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-xs text-slate-500">
                      No transactions yet.
                    </p>
                  ) : (
                    data.recent_transactions.map((tx) => (
                      <div
                        key={tx.id}
                        className="flex items-center justify-between rounded-xl border border-slate-200/70 bg-slate-50/90 px-3 py-2.5 text-xs"
                      >
                        <div className="min-w-0 pr-2">
                          <p className="truncate font-semibold text-slate-900">
                            {tx.merchant_name || tx.description}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {tx.category || "Uncategorized"} · {formatDateOnly(tx.occurred_at)}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 font-semibold tabular-nums ${
                            tx.direction === "credit" ? "text-emerald-700" : "text-slate-900"
                          }`}
                        >
                          {tx.direction === "credit" ? "+" : "-"}
                          {formatCurrency(tx.amount, tx.currency)}
                        </span>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between">
                    <span>Upcoming &amp; Docs</span>
                    <Badge tone="neutral">{data.upcoming_payments.length} due</Badge>
                  </CardTitle>
                  <CardDescription>Recurring obligations &amp; indexed PDFs.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  {data.upcoming_payments.slice(0, 4).map((p) => (
                    <Link
                      href="/recurring"
                      key={`${p.scheduled_spend_id}-${p.expected_date}`}
                      className="flex items-center justify-between rounded-xl border border-slate-200/70 bg-slate-50/90 px-3 py-2.5 transition hover:border-slate-300"
                    >
                      <div className="flex items-center gap-2.5">
                        <CalendarClock className="h-3.5 w-3.5 text-slate-600" />
                        <div>
                          <p className="font-medium text-slate-900">{p.name}</p>
                          <p className="text-[11px] text-slate-500">
                            Due {formatDateOnly(p.expected_date)}
                          </p>
                        </div>
                      </div>
                      <span className="font-semibold tabular-nums text-slate-900">
                        {formatCurrency(p.expected_amount, p.currency)}
                      </span>
                    </Link>
                  ))}

                  {data.recent_documents.slice(0, 3).map((doc) => (
                    <Link
                      href="/documents"
                      key={doc.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200/70 bg-slate-50/90 px-3 py-2.5 transition hover:border-slate-300"
                    >
                      <div className="flex min-w-0 items-center gap-2 pr-2">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <p className="truncate font-medium text-slate-800">{doc.title}</p>
                      </div>
                      <Badge tone="emerald">{doc.chunk_count} chunks</Badge>
                    </Link>
                  ))}

                  {data.upcoming_payments.length === 0 && data.recent_documents.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-slate-500">
                      No upcoming recurring items or documents indexed yet.
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            </div>
          </>
        ) : null}
      </div>

      <TransactionCreateDrawer
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        accounts={accounts}
        categoryNames={categoryNames}
        onCreated={(_tx, msg) => {
          setBanner({ tone: "ok", text: msg });
          void queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
          void queryClient.invalidateQueries({ queryKey: ["transactions"] });
          void queryClient.invalidateQueries({ queryKey: ["accounts-list"] });
          void queryClient.invalidateQueries({ queryKey: ["accounts-summary"] });
        }}
        onError={(msg) => setBanner({ tone: "err", text: msg })}
      />
    </AppShell>
  );
}

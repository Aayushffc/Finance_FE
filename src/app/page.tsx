"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Bot,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  FileText,
  Landmark,
  Link2,
  Sparkles,
  TrendingDown,
  TrendingUp,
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorAlert, LoadingSkeleton } from "@/components/ui/state-views";
import { ApiClientError, getDashboardOverview } from "@/lib/api";
import { formatCurrency, formatDateOnly } from "@/lib/utils";

export default function DashboardPage() {
  const { user, isAuthenticated } = useAuth();

  const dashboardQuery = useQuery({
    queryKey: ["dashboard-overview", user?.id],
    queryFn: () => getDashboardOverview(6),
    enabled: isAuthenticated,
  });

  const data = dashboardQuery.data;
  const currency = data?.primary_currency ?? user?.default_currency ?? "INR";

  const chartSeries = (data?.monthly_cashflow_series ?? []).map((pt) => ({
    month: pt.month_label,
    Income: Number(pt.income),
    Expenses: Number(pt.expenses),
    Net: Number(pt.net_cashflow),
  }));

  return (
    <AppShell
      title="Financial Overview"
      subtitle="Authoritative SQL ledger balances, monthly cashflow, category spend, and verified insights."
      actions={
        <Link href="/assistant">
          <Button variant="secondary" size="sm">
            <Bot className="h-4 w-4" />
            Ask AI Assistant
          </Button>
        </Link>
      }
    >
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
        <div className="space-y-6">
          {/* Top KPI Grid */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>Net Position</span>
                  <Landmark className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
                  {formatCurrency(data.balance_summary.net_position, currency)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Assets {formatCurrency(data.balance_summary.total_liquid_assets, currency)}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>Card Liabilities</span>
                  <CreditCard className="h-4 w-4 text-indigo-600" />
                </div>
                <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
                  {formatCurrency(data.balance_summary.credit_card_outstanding, currency)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Available credit{" "}
                  {formatCurrency(data.balance_summary.total_available_credit, currency)}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>Monthly Income</span>
                  <ArrowUpRight className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="mt-2 text-2xl font-bold tracking-tight text-emerald-700">
                  {formatCurrency(data.monthly_income, currency)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Net cashflow {formatCurrency(data.net_cashflow, currency)}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>Monthly Expenses</span>
                  <ArrowDownRight className="h-4 w-4 text-rose-600" />
                </div>
                <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
                  {formatCurrency(data.monthly_expenses, currency)}
                </p>
                <div className="mt-1 flex items-center gap-1.5 text-xs">
                  {data.expense_change_percent !== null ? (
                    <span
                      className={`inline-flex items-center gap-0.5 font-medium ${
                        Number(data.expense_change_percent) > 0
                          ? "text-rose-600"
                          : "text-emerald-600"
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
              <CardHeader>
                <CardTitle>Monthly Income vs Expenses</CardTitle>
                <CardDescription>
                  PostgreSQL ledger monthly breakdown excluding internal transfers &amp; card bills.
                </CardDescription>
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
                        borderColor: "#e2e8f0",
                        borderRadius: "10px",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="Income" fill="#059669" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Expenses" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-indigo-600" />
                  Verified Financial Insights
                </CardTitle>
                <CardDescription>Computed directly from backend ledger services.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.observations.length === 0 ? (
                  <EmptyState
                    title="No observations yet"
                    description="Sync Gmail or add transactions to surface spending and recurring alerts."
                    action={
                      <Link href="/connections">
                        <Button size="sm" variant="outline">
                          <Link2 className="h-3.5 w-3.5" />
                          Connect Gmail
                        </Button>
                      </Link>
                    }
                  />
                ) : (
                  data.observations.map((obs) => (
                    <div
                      key={obs.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs"
                    >
                      <div className="flex items-start gap-2">
                        {obs.severity === "warning" ? (
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                        ) : obs.severity === "positive" ? (
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        ) : (
                          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" />
                        )}
                        <div>
                          <p className="font-semibold text-slate-900">{obs.title}</p>
                          <p className="mt-0.5 text-slate-600">{obs.detail}</p>
                          <p className="mt-1 text-[10px] text-slate-400">Source: {obs.source}</p>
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
              <CardHeader>
                <CardTitle>Spending by Category</CardTitle>
                <CardDescription>Current month distribution.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.spending_by_category.length === 0 ? (
                  <p className="text-xs text-slate-500">No expense categories recorded this month.</p>
                ) : (
                  data.spending_by_category.slice(0, 6).map((cat) => (
                    <div key={`${cat.currency}-${cat.category}`} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-slate-800">{cat.category}</span>
                        <span className="font-semibold text-slate-900">
                          {formatCurrency(cat.total_amount, cat.currency)}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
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
              <CardHeader>
                <CardTitle>Recent Transactions</CardTitle>
                <CardDescription>Latest canonical ledger entries.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {data.recent_transactions.length === 0 ? (
                  <p className="text-xs text-slate-500">No transactions yet.</p>
                ) : (
                  data.recent_transactions.map((tx) => (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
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
                        className={`shrink-0 font-semibold ${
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
                <CardDescription>Recurring obligations &amp; indexed PDFs/emails.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                {data.upcoming_payments.slice(0, 4).map((p) => (
                  <div
                    key={`${p.scheduled_spend_id}-${p.expected_date}`}
                    className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <CalendarClock className="h-3.5 w-3.5 text-indigo-600" />
                      <div>
                        <p className="font-medium text-slate-900">{p.name}</p>
                        <p className="text-[11px] text-slate-500">
                          Due {formatDateOnly(p.expected_date)}
                        </p>
                      </div>
                    </div>
                    <span className="font-semibold text-slate-900">
                      {formatCurrency(p.expected_amount, p.currency)}
                    </span>
                  </div>
                ))}

                {data.recent_documents.slice(0, 3).map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2 pr-2">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <p className="truncate font-medium text-slate-800">{doc.title}</p>
                    </div>
                    <Badge tone="emerald">{doc.chunk_count} chunks</Badge>
                  </div>
                ))}

                {data.upcoming_payments.length === 0 && data.recent_documents.length === 0 ? (
                  <p className="text-slate-500">
                    No upcoming recurring items or documents indexed yet.
                  </p>
                ) : null}
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}

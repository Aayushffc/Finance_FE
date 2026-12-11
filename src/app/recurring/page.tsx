"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarClock,
  Plus,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { EmptyState, ErrorAlert, LoadingSkeleton } from "@/components/ui/state-views";
import {
  ApiClientError,
  createRecurringRule,
  deleteRecurringRule,
  detectRecurringPatterns,
  getDashboardOverview,
  getRecurringForecast,
  listCategoryTaxonomy,
  listRecurringRules,
  updateRecurringRule,
} from "@/lib/api";
import { formatCurrency, formatDateOnly } from "@/lib/utils";
import type {
  RecurrenceFrequency,
  RecurringPatternKind,
  TransactionDirection,
} from "@/types/api";

function kindTone(kind: RecurringPatternKind): "emerald" | "indigo" | "amber" | "rose" | "neutral" {
  switch (kind) {
    case "salary":
      return "emerald";
    case "subscription":
      return "indigo";
    case "rent":
    case "emi":
      return "rose";
    case "utility":
      return "amber";
    default:
      return "neutral";
  }
}

export default function RecurringPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const currency = user?.default_currency ?? "INR";

  const [banner, setBanner] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [horizonDays, setHorizonDays] = useState(30);
  const [kindFilter, setKindFilter] = useState<RecurringPatternKind | "">("");
  const [freqFilter, setFreqFilter] = useState<RecurrenceFrequency | "">("");
  const [showInactive, setShowInactive] = useState(false);

  // Create rule state
  const [showCreate, setShowCreate] = useState(false);
  const [ruleName, setRuleName] = useState("");
  const [ruleKind, setRuleKind] = useState<RecurringPatternKind>("subscription");
  const [ruleDirection, setRuleDirection] = useState<TransactionDirection>("debit");
  const [ruleCategory, setRuleCategory] = useState("Subscriptions & SaaS");
  const [ruleAmount, setRuleAmount] = useState("");
  const [ruleFreq, setRuleFreq] = useState<RecurrenceFrequency>("monthly");
  const [ruleDueDate, setRuleDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [ruleAutoPay, setRuleAutoPay] = useState(true);

  const taxonomyQuery = useQuery({
    queryKey: ["categories-taxonomy"],
    queryFn: () => listCategoryTaxonomy(),
  });

  const forecastQuery = useQuery({
    queryKey: ["recurring-forecast", user?.id, horizonDays],
    queryFn: () => getRecurringForecast(horizonDays),
  });

  const actualCashflowQuery = useQuery({
    queryKey: ["dashboard-overview", user?.id, 3],
    queryFn: () => getDashboardOverview(3),
  });

  const rulesQuery = useQuery({
    queryKey: ["recurring-rules", user?.id, kindFilter, freqFilter, showInactive],
    queryFn: () =>
      listRecurringRules({
        pattern_kind: kindFilter || undefined,
        frequency: freqFilter || undefined,
        active_only: !showInactive,
        limit: 100,
      }),
  });

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["recurring-forecast"] });
    void queryClient.invalidateQueries({ queryKey: ["recurring-rules"] });
    void queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
  };

  const detectMutation = useMutation({
    mutationFn: () => detectRecurringPatterns({ min_occurrences: 2, persist: true }),
    onSuccess: (res) => {
      setBanner({
        tone: "ok",
        text:
          res.patterns_detected > 0
            ? `Scanned ${res.scanned_transactions} transactions: found ${res.patterns_detected} recurring patterns (${res.created_rules} new, ${res.updated_rules} updated).`
            : `Scanned ${res.scanned_transactions} transactions and found no recurring patterns. Detection needs at least two similar transactions with a regular interval and amount. Add a rule manually if needed.`,
      });
      refreshAll();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Recurring detection failed.",
      });
    },
  });

  const createMutation = useMutation({
    mutationFn: () =>
      createRecurringRule({
        name: ruleName.trim(),
        pattern_kind: ruleKind,
        direction: ruleDirection,
        category: ruleCategory || "Other",
        expected_amount: Number(ruleAmount),
        currency,
        frequency: ruleFreq,
        next_due_date: ruleDueDate,
        auto_pay: ruleAutoPay,
      }),
    onSuccess: (created) => {
      setShowCreate(false);
      setRuleName("");
      setRuleAmount("");
      setBanner({ tone: "ok", text: `Created recurring rule "${created.name}".` });
      refreshAll();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Failed to create rule.",
      });
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ ruleId, isActive }: { ruleId: string; isActive: boolean }) =>
      updateRecurringRule(ruleId, { is_active: isActive }),
    onSuccess: () => {
      refreshAll();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Update failed.",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (ruleId: string) => deleteRecurringRule(ruleId),
    onSuccess: () => {
      setBanner({ tone: "ok", text: "Recurring rule deleted." });
      refreshAll();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Delete failed.",
      });
    },
  });

  const forecast = forecastQuery.data;
  const actualCashflow = actualCashflowQuery.data;
  const rules = rulesQuery.data?.items ?? [];
  const categories = taxonomyQuery.data?.categories ?? [];

  // Build chart data grouped by expected_date
  const chartMap = new Map<string, { date: string; Inflows: number; Outflows: number }>();
  for (const item of forecast?.items ?? []) {
    const existing = chartMap.get(item.expected_date) ?? {
      date: formatDateOnly(item.expected_date),
      Inflows: 0,
      Outflows: 0,
    };
    if (item.direction === "credit") {
      existing.Inflows += Number(item.expected_amount);
    } else {
      existing.Outflows += Number(item.expected_amount);
    }
    chartMap.set(item.expected_date, existing);
  }
  const chartData = Array.from(chartMap.values());

  return (
    <AppShell
      title="Recurring Payments"
      subtitle="Automatically detect subscriptions, rent, EMIs, and salary deposits, and forecast upcoming obligations."
      actions={
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            loading={detectMutation.isPending}
            onClick={() => detectMutation.mutate()}
          >
            <Sparkles className="h-4 w-4 text-indigo-600" />
            Detect Patterns
          </Button>
          <Button size="sm" onClick={() => setShowCreate((prev) => !prev)}>
            <Plus className="h-4 w-4" />
            Add Rule
          </Button>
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

        {/* Forecast Summary KPIs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {[30, 60, 90].map((d) => (
              <button
                key={d}
                onClick={() => setHorizonDays(d)}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  horizonDays === d
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
                }`}
              >
                Next {d} Days
              </button>
            ))}
          </div>
          {forecast ? (
            <span className="text-xs text-slate-500">
              Window: {formatDateOnly(forecast.as_of)} – {formatDateOnly(forecast.horizon_end)}
            </span>
          ) : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs font-medium text-slate-500">Actual cashflow this month</p>
              {actualCashflowQuery.isLoading ? (
                <LoadingSkeleton className="mt-2 h-7 w-32" />
              ) : actualCashflow ? (
                <>
                  <p className={`mt-1 text-xl font-bold ${Number(actualCashflow.net_cashflow) >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                    {formatCurrency(actualCashflow.net_cashflow, actualCashflow.primary_currency)}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    From posted transactions · income {formatCurrency(actualCashflow.monthly_income, actualCashflow.primary_currency)} · expenses {formatCurrency(actualCashflow.monthly_expenses, actualCashflow.primary_currency)}
                  </p>
                </>
              ) : actualCashflowQuery.isError ? (
                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="text-xs text-slate-500">{actualCashflowQuery.error instanceof ApiClientError ? actualCashflowQuery.error.message : "Actual ledger cashflow is unavailable."}</p>
                  <button className="text-xs font-medium text-emerald-700" onClick={() => void actualCashflowQuery.refetch()}>Retry</button>
                </div>
              ) : <p className="mt-2 text-xs text-slate-500">No ledger summary available yet.</p>}
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs font-medium text-slate-500">Upcoming recurring cashflow</p>
              <p className="mt-1 text-xl font-bold text-slate-900">
                {forecast ? formatCurrency(forecast.net_projected_cashflow, currency) : "—"}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                Forecast from {rules.filter((rule) => rule.is_active).length} active matching rule(s) · next {horizonDays} days
              </p>
            </CardContent>
          </Card>
        </div>

        {forecastQuery.isError ? (
          <ErrorAlert
            title="Could not load the recurring forecast"
            message={forecastQuery.error instanceof ApiClientError ? forecastQuery.error.message : "Check the backend connection and retry."}
            action={<Button size="sm" variant="outline" onClick={() => void forecastQuery.refetch()}>Retry</Button>}
          />
        ) : forecastQuery.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <LoadingSkeleton className="h-24" />
            <LoadingSkeleton className="h-24" />
            <LoadingSkeleton className="h-24" />
          </div>
        ) : forecast ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardContent className="pt-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-slate-500">Projected Inflows</p>
                  <TrendingUp className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="mt-1 text-xl font-bold text-emerald-600">
                  {formatCurrency(forecast.total_expected_inflows, currency)}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">Expected salary &amp; credits</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-slate-500">Projected Outflows</p>
                  <TrendingDown className="h-4 w-4 text-rose-600" />
                </div>
                <p className="mt-1 text-xl font-bold text-rose-600">
                  {formatCurrency(forecast.total_expected_outflows, currency)}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">Subscriptions, rent, EMIs &amp; bills</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs font-medium text-slate-500">Net Projected Cashflow</p>
                <p
                  className={`mt-1 text-xl font-bold ${
                    Number(forecast.net_projected_cashflow) >= 0
                      ? "text-emerald-600"
                      : "text-rose-600"
                  }`}
                >
                  {formatCurrency(forecast.net_projected_cashflow, currency)}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {forecast.items.length} scheduled occurrence(s)
                </p>
              </CardContent>
            </Card>
          </div>
        ) : null}

        {/* Create Manual Rule */}
        {showCreate ? (
          <Card className="border-emerald-200">
            <CardHeader>
              <CardTitle>Create Recurring Rule</CardTitle>
              <CardDescription>
                Register an expected recurring bill, subscription, EMI, rent, or salary inflow.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1">
                  <Label htmlFor="rec-name">Name</Label>
                  <Input
                    id="rec-name"
                    placeholder="Netflix / Home Rent"
                    value={ruleName}
                    onChange={(e) => setRuleName(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="rec-kind">Pattern Kind &amp; Direction</Label>
                  <div className="flex gap-1.5">
                    <Select
                      id="rec-kind"
                      value={ruleKind}
                      onChange={(e) => setRuleKind(e.target.value as RecurringPatternKind)}
                    >
                      <option value="subscription">subscription</option>
                      <option value="rent">rent</option>
                      <option value="emi">emi</option>
                      <option value="utility">utility</option>
                      <option value="salary">salary</option>
                      <option value="other">other</option>
                    </Select>
                    <Select
                      value={ruleDirection}
                      onChange={(e) => setRuleDirection(e.target.value as TransactionDirection)}
                    >
                      <option value="debit">debit</option>
                      <option value="credit">credit</option>
                    </Select>
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="rec-cat">Category</Label>
                  <Select
                    id="rec-cat"
                    value={ruleCategory}
                    onChange={(e) => setRuleCategory(e.target.value)}
                  >
                    {categories.length === 0 ? (
                      <option value="Subscriptions & SaaS">Subscriptions &amp; SaaS</option>
                    ) : (
                      categories.map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name}
                        </option>
                      ))
                    )}
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="rec-amt">Amount &amp; Frequency</Label>
                  <div className="flex gap-1.5">
                    <Input
                      id="rec-amt"
                      type="number"
                      step="0.01"
                      placeholder="649"
                      value={ruleAmount}
                      onChange={(e) => setRuleAmount(e.target.value)}
                    />
                    <Select
                      value={ruleFreq}
                      onChange={(e) => setRuleFreq(e.target.value as RecurrenceFrequency)}
                    >
                      <option value="monthly">monthly</option>
                      <option value="weekly">weekly</option>
                      <option value="quarterly">quarterly</option>
                      <option value="yearly">yearly</option>
                      <option value="one_time">one_time</option>
                    </Select>
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="rec-date">Next Due Date</Label>
                  <Input
                    id="rec-date"
                    type="date"
                    value={ruleDueDate}
                    onChange={(e) => setRuleDueDate(e.target.value)}
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={ruleAutoPay}
                      onChange={(e) => setRuleAutoPay(e.target.checked)}
                    />
                    Auto-pay enabled
                  </label>
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  loading={createMutation.isPending}
                  disabled={!ruleName.trim() || !ruleAmount || Number(ruleAmount) <= 0}
                  onClick={() => createMutation.mutate()}
                >
                  Save Rule
                </Button>
                <Button size="sm" variant="outline" onClick={() => setShowCreate(false)}>
                  Cancel
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : null}

        {/* Cashflow Chart + Upcoming Timeline */}
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Projected Cashflow Timeline</CardTitle>
              <CardDescription>
                Expected inflows vs outflows grouped by due date over the next {horizonDays} days.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {chartData.length === 0 ? (
                <EmptyState
                  icon={<CalendarClock className="h-5 w-5" />}
                  title={rules.length === 0 ? "No recurring rules to forecast yet" : "No events due in this window"}
                  description={rules.length === 0 ? "Scan your imported transactions for patterns or add a rule. Actual transaction cashflow is shown above." : "Your saved rules have no due dates in this forecast window. Try a longer horizon."}
                  action={rules.length === 0 ? <Button size="sm" variant="outline" onClick={() => detectMutation.mutate()} loading={detectMutation.isPending}><Sparkles className="h-3.5 w-3.5" />Scan transactions</Button> : undefined}
                />
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748b" }} />
                      <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                      <Tooltip />
                      <Bar dataKey="Inflows" fill="#10b981" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Outflows" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Upcoming Scheduled Events ({forecast?.items.length ?? 0})</CardTitle>
              <CardDescription>
                Chronological obligations &amp; expected deposits in the next {horizonDays} days.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!forecast?.items.length ? (
                <EmptyState
                  title={rules.length === 0 ? "No upcoming items yet" : "Nothing due in this window"}
                  description={rules.length === 0 ? "Add or detect a recurring rule to see upcoming bills and deposits." : "Your active rules do not have a due date in this horizon."}
                />
              ) : (
                <div className="max-h-64 space-y-2 overflow-y-auto pr-1 text-xs">
                  {forecast.items.map((item, idx) => (
                    <div
                      key={`${item.scheduled_spend_id}-${item.expected_date}-${idx}`}
                      className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">{item.name}</span>
                          <Badge tone={kindTone(item.pattern_kind)}>{item.pattern_kind}</Badge>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Due {formatDateOnly(item.expected_date)} · {item.frequency}
                          {item.auto_pay ? " · Auto-pay" : ""}
                        </p>
                      </div>
                      <span
                        className={`font-bold ${
                          item.direction === "credit" ? "text-emerald-600" : "text-slate-900"
                        }`}
                      >
                        {item.direction === "credit" ? "+" : "-"}
                        {formatCurrency(item.expected_amount, item.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* All Recurring Rules Table */}
        <Card>
          <CardHeader>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <CardTitle>Recurring Rules ({rulesQuery.data?.total ?? 0})</CardTitle>
                <CardDescription>
                  Auto-detected and manual recurring patterns driving forecasts.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  className="w-36"
                  value={kindFilter}
                  onChange={(e) => setKindFilter(e.target.value as RecurringPatternKind | "")}
                >
                  <option value="">All Kinds</option>
                  <option value="subscription">subscription</option>
                  <option value="rent">rent</option>
                  <option value="emi">emi</option>
                  <option value="utility">utility</option>
                  <option value="salary">salary</option>
                  <option value="other">other</option>
                </Select>
                <Select
                  className="w-36"
                  value={freqFilter}
                  onChange={(e) => setFreqFilter(e.target.value as RecurrenceFrequency | "")}
                >
                  <option value="">All Frequencies</option>
                  <option value="monthly">monthly</option>
                  <option value="weekly">weekly</option>
                  <option value="quarterly">quarterly</option>
                  <option value="yearly">yearly</option>
                  <option value="one_time">one_time</option>
                </Select>
                <label className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={showInactive}
                    onChange={(e) => setShowInactive(e.target.checked)}
                  />
                  Show paused
                </label>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {rulesQuery.isError ? (
              <ErrorAlert
                title="Could not load recurring rules"
                message={rulesQuery.error instanceof ApiClientError ? rulesQuery.error.message : "Check the backend connection and retry."}
                action={<Button size="sm" variant="outline" onClick={() => void rulesQuery.refetch()}>Retry</Button>}
              />
            ) : rulesQuery.isLoading ? (
              <LoadingSkeleton className="h-40 w-full" />
            ) : rules.length === 0 ? (
              <EmptyState
                title="No recurring rules yet"
                description={showInactive ? "There are no rules matching these filters." : "Detect recurring payments from your imported history, or add a rule manually. Forecasts use active rules; actual cashflow above comes from posted transactions."}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                    <tr>
                      <th className="py-2.5 pr-4">Name</th>
                      <th className="py-2.5 pr-4">Kind / Origin</th>
                      <th className="py-2.5 pr-4">Frequency</th>
                      <th className="py-2.5 pr-4">Next Due</th>
                      <th className="py-2.5 pr-4 text-right">Expected Amount</th>
                      <th className="py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rules.map((rule) => (
                      <tr key={rule.id} className={!rule.is_active ? "opacity-60" : ""}>
                        <td className="py-3 pr-4">
                          <p className="font-semibold text-slate-900">{rule.name}</p>
                          <p className="text-[11px] text-slate-500">
                            {rule.category} · {rule.occurrence_count} occurrence(s)
                          </p>
                        </td>
                        <td className="py-3 pr-4">
                          <div className="flex flex-wrap gap-1">
                            <Badge tone={kindTone(rule.pattern_kind)}>{rule.pattern_kind}</Badge>
                            <Badge tone="neutral">
                              {rule.is_detected ? "detected" : "manual"}
                            </Badge>
                          </div>
                        </td>
                        <td className="py-3 pr-4 font-mono text-slate-700">{rule.frequency}</td>
                        <td className="py-3 pr-4 text-slate-600">
                          {formatDateOnly(rule.next_due_date)}
                        </td>
                        <td
                          className={`py-3 pr-4 text-right font-semibold ${
                            rule.direction === "credit" ? "text-emerald-600" : "text-slate-900"
                          }`}
                        >
                          {rule.direction === "credit" ? "+" : "-"}
                          {formatCurrency(rule.expected_amount, rule.currency)}
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                toggleActiveMutation.mutate({
                                  ruleId: rule.id,
                                  isActive: !rule.is_active,
                                })
                              }
                            >
                              {rule.is_active ? "Pause" : "Resume"}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => deleteMutation.mutate(rule.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                            </Button>
                          </div>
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
    </AppShell>
  );
}

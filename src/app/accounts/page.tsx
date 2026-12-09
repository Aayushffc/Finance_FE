"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  Building2,
  CalendarDays,
  CreditCard,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  Wallet,
  X,
} from "lucide-react";

import { AccountSetupDrawer } from "@/components/accounts/AccountSetupDrawer";
import { CreditCardDrawer } from "@/components/accounts/CreditCardDrawer";
import { DiscoveredHintsBanner } from "@/components/accounts/DiscoveredHintsBanner";
import { TransferDrawer } from "@/components/accounts/TransferDrawer";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/providers/AppProviders";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorAlert, LoadingSkeleton } from "@/components/ui/state-views";
import {
  ApiClientError,
  getAccountsSummary,
  getCreditCardCycle,
  getDiscoveredAccountHints,
  listAccounts,
  listCreditCards,
  listTransfers,
  reverseTransfer,
} from "@/lib/api";
import { formatCurrency, formatDateOnly, formatDateTime } from "@/lib/utils";
import type {
  AccountType,
  CreditCardItem,
  DiscoveredAccountHint,
  FinancialAccountItem,
} from "@/types/api";

type AccountsTab = "accounts" | "cards" | "transfers";

function accountTypeBadge(t: AccountType): { label: string; tone: "emerald" | "indigo" | "amber" | "rose" } {
  switch (t) {
    case "bank":
      return { label: "Bank", tone: "emerald" };
    case "wallet":
      return { label: "Wallet", tone: "indigo" };
    case "cash":
      return { label: "Cash", tone: "amber" };
    case "credit_card":
      return { label: "Credit Card", tone: "rose" };
  }
}

export default function AccountsPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const currency = user?.default_currency ?? "INR";

  const [activeTab, setActiveTab] = useState<AccountsTab>("accounts");
  const [banner, setBanner] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [showInactive, setShowInactive] = useState(false);

  // Drawer controls
  const [accDrawerOpen, setAccDrawerOpen] = useState(false);
  const [editingAcc, setEditingAcc] = useState<FinancialAccountItem | null>(null);
  const [accHint, setAccHint] = useState<DiscoveredAccountHint | null>(null);

  const [cardDrawerOpen, setCardDrawerOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<CreditCardItem | null>(null);
  const [cardHint, setCardHint] = useState<DiscoveredAccountHint | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);

  const [transferDrawerOpen, setTransferDrawerOpen] = useState(false);
  const [transferCardPrefill, setTransferCardPrefill] = useState<CreditCardItem | null>(null);

  const summaryQuery = useQuery({
    queryKey: ["accounts-summary", user?.id],
    queryFn: () => getAccountsSummary(),
  });

  const hintsQuery = useQuery({
    queryKey: ["discovered-account-hints", user?.id],
    queryFn: () => getDiscoveredAccountHints(),
  });

  const accountsQuery = useQuery({
    queryKey: ["accounts-list", user?.id, showInactive],
    queryFn: () => listAccounts({ active_only: !showInactive }),
  });

  const cardsQuery = useQuery({
    queryKey: ["credit-cards", user?.id, showInactive],
    queryFn: () => listCreditCards(!showInactive),
  });

  const cycleQuery = useQuery({
    queryKey: ["credit-card-cycle", selectedCardId],
    queryFn: () => getCreditCardCycle(selectedCardId!),
    enabled: Boolean(selectedCardId),
  });

  const transfersQuery = useQuery({
    queryKey: ["transfers-list", user?.id],
    queryFn: () => listTransfers({ limit: 50 }),
  });

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["accounts-summary"] });
    void queryClient.invalidateQueries({ queryKey: ["discovered-account-hints"] });
    void queryClient.invalidateQueries({ queryKey: ["accounts-list"] });
    void queryClient.invalidateQueries({ queryKey: ["credit-cards"] });
    void queryClient.invalidateQueries({ queryKey: ["credit-card-cycle"] });
    void queryClient.invalidateQueries({ queryKey: ["transfers-list"] });
    void queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
  };

  const reverseMutation = useMutation({
    mutationFn: (transferId: string) => reverseTransfer(transferId, "Reversed from Accounts UI"),
    onSuccess: () => {
      setBanner({ tone: "ok", text: "Transfer reversed cleanly." });
      refreshAll();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Reversal failed.",
      });
    },
  });

  const summary = summaryQuery.data;
  const unlinkedHints = (hintsQuery.data?.items ?? []).filter((h) => !h.already_linked);
  const accounts = accountsQuery.data?.items ?? [];
  const activeAccounts = accounts.filter((a) => a.is_active);
  const cards = cardsQuery.data?.items ?? [];
  const transfers = transfersQuery.data?.items ?? [];

  function openNewAccount(hint?: DiscoveredAccountHint) {
    setEditingAcc(null);
    setAccHint(hint ?? null);
    setAccDrawerOpen(true);
  }

  function openEditAccount(acc: FinancialAccountItem) {
    setAccHint(null);
    setEditingAcc(acc);
    setAccDrawerOpen(true);
  }

  function openNewCard(hint?: DiscoveredAccountHint) {
    setEditingCard(null);
    setCardHint(hint ?? null);
    setCardDrawerOpen(true);
  }

  function openEditCard(card: CreditCardItem) {
    setCardHint(null);
    setEditingCard(card);
    setCardDrawerOpen(true);
  }

  function openTransfer(card?: CreditCardItem) {
    setTransferCardPrefill(card ?? null);
    setTransferDrawerOpen(true);
  }

  return (
    <AppShell
      title="Accounts, Cards & Transfers"
      subtitle="Keep liquid bank & cash balances separate from credit card debt and settle bills cleanly."
      actions={
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={activeAccounts.length < 2}
            onClick={() => openTransfer()}
          >
            <ArrowLeftRight className="h-4 w-4 text-indigo-600" />
            Transfer / Pay Bill
          </Button>
          <Button size="sm" variant="outline" onClick={() => openNewCard()}>
            <CreditCard className="h-4 w-4 text-rose-600" />
            Add Credit Card
          </Button>
          <Button size="sm" onClick={() => openNewAccount()}>
            <Plus className="h-4 w-4" />
            Add Account
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {summaryQuery.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <LoadingSkeleton className="h-24" />
            <LoadingSkeleton className="h-24" />
            <LoadingSkeleton className="h-24" />
            <LoadingSkeleton className="h-24" />
          </div>
        ) : summary ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs font-medium text-slate-500">Liquid Assets</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-emerald-600">
                  {formatCurrency(summary.total_liquid_assets, currency)}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">Bank, cash &amp; wallets</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs font-medium text-slate-500">Credit Card Debt</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-rose-600">
                  {formatCurrency(summary.credit_card_outstanding, currency)}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Limit: {formatCurrency(summary.total_credit_limit, currency)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs font-medium text-slate-500">Available Credit</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-indigo-600">
                  {formatCurrency(summary.total_available_credit, currency)}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">Remaining card headroom</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs font-medium text-slate-500">Net Position</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
                  {formatCurrency(summary.net_position, currency)}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {summary.active_account_count} active account(s)
                </p>
              </CardContent>
            </Card>
          </div>
        ) : null}

        <DiscoveredHintsBanner
          userId={user?.id}
          hints={unlinkedHints}
          onAddBank={(hint) => openNewAccount(hint)}
          onAddCard={(hint) => openNewCard(hint)}
        />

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

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex flex-wrap gap-2">
            {[
              { id: "accounts" as const, label: `Accounts (${accounts.length})`, icon: Wallet },
              {
                id: "cards" as const,
                label: `Credit Cards & Cycles (${cards.length})`,
                icon: CreditCard,
              },
              {
                id: "transfers" as const,
                label: `Transfers & Settlements (${transfers.length})`,
                icon: ArrowLeftRight,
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
                      : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
              className="rounded border-slate-300"
            />
            Show inactive
          </label>
        </div>

        {activeTab === "accounts" ? (
          accountsQuery.isLoading ? (
            <LoadingSkeleton className="h-44 w-full" />
          ) : accounts.length === 0 ? (
            <EmptyState
              icon={<Building2 className="h-5 w-5" />}
              title="No accounts added yet"
              description="Add your bank savings, current, wallet, or cash accounts so synced emails can link cleanly."
              action={
                <Button size="sm" onClick={() => openNewAccount()}>
                  Add First Account
                </Button>
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {accounts.map((acc) => {
                const badge = accountTypeBadge(acc.account_type);
                return (
                  <Card key={acc.id} className={!acc.is_active ? "opacity-65" : ""}>
                    <CardContent className="space-y-4 pt-5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">{acc.name}</p>
                          <p className="mt-0.5 truncate text-slate-500">
                            {acc.masked_number
                              ? `Ending ${acc.masked_number}`
                              : acc.institution || acc.currency}
                          </p>
                        </div>
                        <Badge tone={badge.tone}>{badge.label}</Badge>
                      </div>

                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-2xl font-bold tabular-nums text-slate-900">
                          {formatCurrency(acc.current_balance, acc.currency)}
                        </p>
                        {!acc.is_active ? <Badge tone="neutral">Inactive</Badge> : null}
                      </div>

                      <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                        <span className="text-[11px] text-slate-400">
                          {acc.credit_card
                            ? `Card •••• ${acc.credit_card.last_four_digits}`
                            : acc.currency}
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openEditAccount(acc)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )
        ) : null}

        {activeTab === "cards" ? (
          <div className="space-y-6">
            {cardsQuery.isLoading ? (
              <LoadingSkeleton className="h-44 w-full" />
            ) : cards.length === 0 ? (
              <EmptyState
                icon={<CreditCard className="h-5 w-5" />}
                title="No credit cards configured"
                description="Add a card with statement and due days to track billing cycles, utilization, and bill settlements."
                action={
                  <Button size="sm" onClick={() => openNewCard()}>
                    Add Credit Card
                  </Button>
                }
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {cards.map((card) => {
                  const outstanding = Number(card.account?.current_balance ?? 0);
                  const limitVal = Math.max(Number(card.credit_limit), 1);
                  const utilPct = Math.min(100, Math.round((outstanding / limitVal) * 100));
                  const selected = selectedCardId === card.id;
                  return (
                    <Card
                      key={card.id}
                      className={selected ? "border-indigo-300 ring-1 ring-indigo-200" : ""}
                    >
                      <CardContent className="space-y-4 pt-5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-slate-900">
                                {card.account?.name ?? "Credit Card"}
                              </span>
                              <Badge tone="indigo">{card.card_network.toUpperCase()}</Badge>
                              {!card.is_active ? <Badge tone="neutral">Inactive</Badge> : null}
                            </div>
                            <p className="mt-0.5 font-mono text-slate-500">
                              •••• {card.last_four_digits} · Stmt day {card.statement_day} · Due
                              day {card.payment_due_day}
                            </p>
                          </div>
                          <div className="flex gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openEditCard(card)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setSelectedCardId(selected ? null : card.id)}
                            >
                              <CalendarDays className="h-3.5 w-3.5 text-indigo-600" />
                              {selected ? "Hide Cycle" : "Cycle"}
                            </Button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <p className="text-[11px] text-slate-400">Current Outstanding</p>
                            <p className="text-lg font-bold tabular-nums text-rose-600">
                              {formatCurrency(outstanding, card.account?.currency ?? currency)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-slate-400">Credit Limit</p>
                            <p className="text-lg font-bold tabular-nums text-slate-900">
                              {formatCurrency(card.credit_limit, card.account?.currency ?? currency)}
                            </p>
                          </div>
                        </div>

                        <div>
                          <div className="mb-1 flex justify-between text-[11px] text-slate-500">
                            <span>Utilization</span>
                            <span className="font-semibold tabular-nums text-slate-800">
                              {utilPct}%
                            </span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${
                                utilPct > 70
                                  ? "bg-rose-500"
                                  : utilPct > 35
                                    ? "bg-amber-500"
                                    : "bg-emerald-500"
                              }`}
                              style={{ width: `${utilPct}%` }}
                            />
                          </div>
                        </div>

                        {activeAccounts.length >= 2 ? (
                          <div className="flex justify-end border-t border-slate-100 pt-2.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openTransfer(card)}
                            >
                              <ArrowLeftRight className="h-3.5 w-3.5 text-emerald-600" />
                              Pay Card Bill
                            </Button>
                          </div>
                        ) : null}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}

            {selectedCardId ? (
              <Card className="border-indigo-200">
                <CardHeader>
                  <CardTitle>Active Billing Cycle Summary</CardTitle>
                  <CardDescription>
                    Live cycle window, net spend, available credit, and upcoming due date.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {cycleQuery.isLoading ? (
                    <LoadingSkeleton className="h-24 w-full" />
                  ) : cycleQuery.data ? (
                    <div className="grid gap-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <p className="text-slate-500">Cycle Window</p>
                        <p className="mt-1 font-semibold text-slate-900">
                          {formatDateOnly(cycleQuery.data.cycle_start)} –{" "}
                          {formatDateOnly(cycleQuery.data.cycle_end)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <p className="text-slate-500">Next Statement / Due</p>
                        <p className="mt-1 font-semibold text-slate-900">
                          {formatDateOnly(cycleQuery.data.next_statement_date)} /{" "}
                          <span className="text-rose-600">
                            {formatDateOnly(cycleQuery.data.next_due_date)}
                          </span>
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <p className="text-slate-500">Net Cycle Spend</p>
                        <p className="mt-1 text-base font-bold tabular-nums text-slate-900">
                          {formatCurrency(cycleQuery.data.net_cycle_spend, currency)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <p className="text-slate-500">
                          Available Credit ({cycleQuery.data.utilization_percent}% used)
                        </p>
                        <p className="mt-1 text-base font-bold tabular-nums text-emerald-600">
                          {formatCurrency(cycleQuery.data.available_credit, currency)}
                        </p>
                      </div>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ) : null}
          </div>
        ) : null}

        {activeTab === "transfers" ? (
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    Transfers &amp; Settlements
                  </CardTitle>
                  <CardDescription>
                    Paired internal movements keep expenses &amp; income accurate with non-destructive
                    reversal support.
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  disabled={activeAccounts.length < 2}
                  onClick={() => openTransfer()}
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Transfer
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {transfersQuery.isLoading ? (
                <LoadingSkeleton className="h-36 w-full" />
              ) : transfers.length === 0 ? (
                <EmptyState
                  title="No transfers recorded yet"
                  description="Move funds between bank accounts or pay a credit card bill cleanly."
                  action={
                    activeAccounts.length >= 2 ? (
                      <Button size="sm" onClick={() => openTransfer()}>
                        Record Transfer
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                      <tr>
                        <th className="py-2.5 pr-4">Date</th>
                        <th className="py-2.5 pr-4">Route</th>
                        <th className="py-2.5 pr-4">Type</th>
                        <th className="py-2.5 pr-4 text-right">Amount</th>
                        <th className="py-2.5 pr-4">Status</th>
                        <th className="py-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {transfers.map((tr) => (
                        <tr key={tr.id}>
                          <td className="py-2.5 pr-4 text-slate-500">
                            {formatDateTime(tr.occurred_at)}
                          </td>
                          <td className="py-2.5 pr-4 font-medium text-slate-900">
                            {tr.from_account?.name ?? tr.from_account_id} →{" "}
                            {tr.to_account?.name ?? tr.to_account_id}
                          </td>
                          <td className="py-2.5 pr-4 font-mono text-slate-600">
                            {tr.transfer_type}
                          </td>
                          <td className="py-2.5 pr-4 text-right font-semibold tabular-nums text-slate-900">
                            {formatCurrency(tr.amount, tr.currency)}
                          </td>
                          <td className="py-2.5 pr-4">
                            <Badge tone={tr.status === "completed" ? "emerald" : "neutral"}>
                              {tr.status}
                            </Badge>
                          </td>
                          <td className="py-2.5 text-right">
                            {tr.status === "completed" ? (
                              <Button
                                size="sm"
                                variant="outline"
                                loading={reverseMutation.isPending}
                                onClick={() => reverseMutation.mutate(tr.id)}
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Reverse
                              </Button>
                            ) : (
                              <span className="text-[11px] text-slate-400">Reversed</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        ) : null}
      </div>

      <AccountSetupDrawer
        open={accDrawerOpen}
        editingAccount={editingAcc}
        prefillHint={accHint}
        defaultCurrency={currency}
        onClose={() => setAccDrawerOpen(false)}
        onSuccess={(msg) => {
          setBanner({ tone: "ok", text: msg });
          refreshAll();
        }}
        onError={(msg) => setBanner({ tone: "err", text: msg })}
      />

      <CreditCardDrawer
        open={cardDrawerOpen}
        editingCard={editingCard}
        prefillHint={cardHint}
        defaultCurrency={currency}
        onClose={() => setCardDrawerOpen(false)}
        onSuccess={(msg, createdId) => {
          if (createdId) {
            setSelectedCardId(createdId);
            setActiveTab("cards");
          }
          setBanner({ tone: "ok", text: msg });
          refreshAll();
        }}
        onError={(msg) => setBanner({ tone: "err", text: msg })}
      />

      <TransferDrawer
        open={transferDrawerOpen}
        activeAccounts={activeAccounts}
        prefillCard={transferCardPrefill}
        defaultCurrency={currency}
        onClose={() => setTransferDrawerOpen(false)}
        onSuccess={(msg) => {
          setActiveTab("transfers");
          setBanner({ tone: "ok", text: msg });
          refreshAll();
        }}
        onError={(msg) => setBanner({ tone: "err", text: msg })}
      />
    </AppShell>
  );
}

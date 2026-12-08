"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  Building2,
  CalendarDays,
  CreditCard,
  Plus,
  RotateCcw,
  ShieldCheck,
  Wallet,
  X,
} from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/providers/AppProviders";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { EmptyState, ErrorAlert, LoadingSkeleton } from "@/components/ui/state-views";
import {
  ApiClientError,
  createAccount,
  createCreditCard,
  createTransfer,
  getAccountsSummary,
  getCreditCardCycle,
  listAccounts,
  listCreditCards,
  listTransfers,
  reverseTransfer,
  updateAccount,
} from "@/lib/api";
import { formatCurrency, formatDateOnly, formatDateTime } from "@/lib/utils";
import type { AccountType, CardNetwork, TransferType } from "@/types/api";

type AccountsTab = "accounts" | "cards" | "transfers";

function accountTypeTone(t: AccountType): "emerald" | "indigo" | "amber" | "rose" {
  switch (t) {
    case "bank":
      return "emerald";
    case "wallet":
      return "indigo";
    case "cash":
      return "amber";
    case "credit_card":
      return "rose";
  }
}

function defaultDatetimeLocal(): string {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 16);
}

export default function AccountsPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const currency = user?.default_currency ?? "INR";

  const [activeTab, setActiveTab] = useState<AccountsTab>("accounts");
  const [banner, setBanner] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [showInactive, setShowInactive] = useState(false);

  // Create Account state
  const [showCreateAcc, setShowCreateAcc] = useState(false);
  const [accName, setAccName] = useState("");
  const [accType, setAccType] = useState<AccountType>("bank");
  const [accInstitution, setAccInstitution] = useState("");
  const [accMasked, setAccMasked] = useState("");
  const [accCurrency, setAccCurrency] = useState(currency);
  const [accBalance, setAccBalance] = useState("0");
  const [balanceDrafts, setBalanceDrafts] = useState<Record<string, string>>({});

  // Credit Card state
  const [showCreateCard, setShowCreateCard] = useState(false);
  const [cardAccountName, setCardAccountName] = useState("");
  const [cardInstitution, setCardInstitution] = useState("");
  const [cardNetwork, setCardNetwork] = useState<CardNetwork>("visa");
  const [cardLast4, setCardLast4] = useState("");
  const [cardLimit, setCardLimit] = useState("100000");
  const [cardOutstanding, setCardOutstanding] = useState("0");
  const [cardStatementDay, setCardStatementDay] = useState("15");
  const [cardDueDay, setCardDueDay] = useState("5");
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);

  // Transfer state
  const [fromAccountId, setFromAccountId] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  const [transferType, setTransferType] = useState<TransferType>("self_transfer");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferCurrency, setTransferCurrency] = useState(currency);
  const [transferWhen, setTransferWhen] = useState(defaultDatetimeLocal);
  const [transferNotes, setTransferNotes] = useState("");

  const summaryQuery = useQuery({
    queryKey: ["accounts-summary", user?.id],
    queryFn: () => getAccountsSummary(),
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
    void queryClient.invalidateQueries({ queryKey: ["accounts-list"] });
    void queryClient.invalidateQueries({ queryKey: ["credit-cards"] });
    void queryClient.invalidateQueries({ queryKey: ["credit-card-cycle"] });
    void queryClient.invalidateQueries({ queryKey: ["transfers-list"] });
    void queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
  };

  const createAccMutation = useMutation({
    mutationFn: () =>
      createAccount({
        name: accName.trim(),
        account_type: accType,
        institution: accInstitution.trim() || null,
        masked_number: accMasked.trim() || null,
        currency: accCurrency.trim().toUpperCase() || "INR",
        current_balance: Number(accBalance || 0),
      }),
    onSuccess: (created) => {
      setShowCreateAcc(false);
      setAccName("");
      setAccInstitution("");
      setAccMasked("");
      setAccBalance("0");
      setBanner({ tone: "ok", text: `Created account "${created.name}".` });
      refreshAll();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Failed to create account.",
      });
    },
  });

  const updateAccMutation = useMutation({
    mutationFn: ({
      accountId,
      balance,
      isActive,
    }: {
      accountId: string;
      balance?: number;
      isActive?: boolean;
    }) =>
      updateAccount(accountId, {
        current_balance: balance,
        is_active: isActive,
      }),
    onSuccess: (updated) => {
      setBanner({ tone: "ok", text: `Updated "${updated.name}".` });
      refreshAll();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Failed to update account.",
      });
    },
  });

  const createCardMutation = useMutation({
    mutationFn: () =>
      createCreditCard({
        account_name: cardAccountName.trim(),
        institution: cardInstitution.trim() || null,
        currency,
        current_balance: Number(cardOutstanding || 0),
        card_network: cardNetwork,
        last_four_digits: cardLast4.trim(),
        credit_limit: Number(cardLimit),
        statement_day: Number(cardStatementDay),
        payment_due_day: Number(cardDueDay),
      }),
    onSuccess: (created) => {
      setShowCreateCard(false);
      setCardAccountName("");
      setCardLast4("");
      setSelectedCardId(created.id);
      setBanner({
        tone: "ok",
        text: `Added ${created.card_network.toUpperCase()} •••• ${created.last_four_digits}.`,
      });
      refreshAll();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Failed to create credit card.",
      });
    },
  });

  const createTransferMutation = useMutation({
    mutationFn: () => {
      const resolvedFrom = fromAccountId || activeAccounts[0]?.id || "";
      const resolvedTo = toAccountId || activeAccounts[1]?.id || "";
      return createTransfer({
        from_account_id: resolvedFrom,
        to_account_id: resolvedTo,
        transfer_type: transferType,
        amount: Number(transferAmount),
        currency: transferCurrency.trim().toUpperCase() || "INR",
        occurred_at: new Date(transferWhen).toISOString(),
        notes: transferNotes.trim() || null,
      });
    },
    onSuccess: () => {
      setTransferAmount("");
      setTransferNotes("");
      setBanner({
        tone: "ok",
        text: "Recorded paired transfer cleanly without inflating expense/income metrics.",
      });
      refreshAll();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Transfer failed.",
      });
    },
  });

  const reverseMutation = useMutation({
    mutationFn: (transferId: string) => reverseTransfer(transferId, "Reversed from Accounts UI"),
    onSuccess: () => {
      setBanner({
        tone: "ok",
        text: "Transfer reversed with compensating ledger entries.",
      });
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
  const accounts = accountsQuery.data?.items ?? [];
  const cards = cardsQuery.data?.items ?? [];
  const transfers = transfersQuery.data?.items ?? [];
  const activeAccounts = accounts.filter((a) => a.is_active);

  return (
    <AppShell
      title="Accounts, Cards & Transfers"
      subtitle="Keep liquid cash/bank balances separate from credit card debt and manage internal settlements."
      actions={
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setActiveTab("cards");
              setShowCreateCard((prev) => !prev);
            }}
          >
            <CreditCard className="h-4 w-4 text-rose-600" />
            Add Credit Card
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setActiveTab("accounts");
              setShowCreateAcc((prev) => !prev);
            }}
          >
            <Plus className="h-4 w-4" />
            Add Account
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* KPI Strip */}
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
                <p className="mt-1 text-xl font-bold text-emerald-600">
                  {formatCurrency(summary.total_liquid_assets, currency)}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">Bank, cash &amp; wallets only</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs font-medium text-slate-500">Credit Card Debt</p>
                <p className="mt-1 text-xl font-bold text-rose-600">
                  {formatCurrency(summary.credit_card_outstanding, currency)}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Total Limit: {formatCurrency(summary.total_credit_limit, currency)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs font-medium text-slate-500">Available Credit</p>
                <p className="mt-1 text-xl font-bold text-indigo-600">
                  {formatCurrency(summary.total_available_credit, currency)}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">Unused card headroom</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs font-medium text-slate-500">Net Position</p>
                <p className="mt-1 text-xl font-bold text-slate-900">
                  {formatCurrency(summary.net_position, currency)}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {summary.active_account_count} active accounts
                </p>
              </CardContent>
            </Card>
          </div>
        ) : null}

        {/* Tabs */}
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

        {/* TAB 1: ACCOUNTS */}
        {activeTab === "accounts" ? (
          <div className="space-y-6">
            {showCreateAcc ? (
              <Card className="border-emerald-200">
                <CardHeader>
                  <CardTitle>Create Financial Account</CardTitle>
                  <CardDescription>
                    Add a bank, cash, wallet, or standalone credit_card ledger account.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <div className="space-y-1">
                      <Label htmlFor="acc-name">Account Name</Label>
                      <Input
                        id="acc-name"
                        placeholder="HDFC Savings"
                        value={accName}
                        onChange={(e) => setAccName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="acc-type">Account Type</Label>
                      <Select
                        id="acc-type"
                        value={accType}
                        onChange={(e) => setAccType(e.target.value as AccountType)}
                      >
                        <option value="bank">bank</option>
                        <option value="cash">cash</option>
                        <option value="wallet">wallet</option>
                        <option value="credit_card">credit_card</option>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="acc-inst">Institution</Label>
                      <Input
                        id="acc-inst"
                        placeholder="HDFC Bank"
                        value={accInstitution}
                        onChange={(e) => setAccInstitution(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="acc-mask">Masked Number</Label>
                      <Input
                        id="acc-mask"
                        placeholder="XX4321"
                        value={accMasked}
                        onChange={(e) => setAccMasked(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="acc-cur">Currency</Label>
                      <Input
                        id="acc-cur"
                        value={accCurrency}
                        onChange={(e) => setAccCurrency(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="acc-bal">Current Balance</Label>
                      <Input
                        id="acc-bal"
                        type="number"
                        step="0.01"
                        value={accBalance}
                        onChange={(e) => setAccBalance(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      loading={createAccMutation.isPending}
                      disabled={!accName.trim()}
                      onClick={() => createAccMutation.mutate()}
                    >
                      Save Account
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setShowCreateAcc(false)}>
                      Cancel
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : null}

            {accountsQuery.isLoading ? (
              <LoadingSkeleton className="h-44 w-full" />
            ) : accounts.length === 0 ? (
              <EmptyState
                icon={<Building2 className="h-5 w-5" />}
                title="No financial accounts yet"
                description="Add your bank accounts, wallets, cash, or credit cards so synced and manual transactions have a home."
                action={
                  <Button size="sm" onClick={() => setShowCreateAcc(true)}>
                    Add First Account
                  </Button>
                }
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {accounts.map((acc) => {
                  const draft = balanceDrafts[acc.id] ?? acc.current_balance;
                  return (
                    <Card key={acc.id} className={!acc.is_active ? "opacity-65" : ""}>
                      <CardContent className="space-y-3 pt-5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-slate-900">{acc.name}</p>
                            <p className="text-slate-500">
                              {acc.institution || "Personal"}{" "}
                              {acc.masked_number ? `· ${acc.masked_number}` : ""}
                            </p>
                          </div>
                          <Badge tone={accountTypeTone(acc.account_type)}>
                            {acc.account_type.replace("_", " ")}
                          </Badge>
                        </div>

                        <p className="text-xl font-bold text-slate-900">
                          {formatCurrency(acc.current_balance, acc.currency)}
                        </p>

                        <div className="flex items-center gap-2 border-t border-slate-100 pt-3">
                          <Input
                            type="number"
                            step="0.01"
                            className="h-8 text-xs"
                            value={draft}
                            onChange={(e) =>
                              setBalanceDrafts((prev) => ({
                                ...prev,
                                [acc.id]: e.target.value,
                              }))
                            }
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            loading={updateAccMutation.isPending}
                            onClick={() =>
                              updateAccMutation.mutate({
                                accountId: acc.id,
                                balance: Number(draft),
                              })
                            }
                          >
                            Update
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              updateAccMutation.mutate({
                                accountId: acc.id,
                                isActive: !acc.is_active,
                              })
                            }
                          >
                            {acc.is_active ? "Disable" : "Enable"}
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}

        {/* TAB 2: CREDIT CARDS & BILLING CYCLES */}
        {activeTab === "cards" ? (
          <div className="space-y-6">
            {showCreateCard ? (
              <Card className="border-rose-200">
                <CardHeader>
                  <CardTitle>Add Credit Card &amp; Billing Cycle</CardTitle>
                  <CardDescription>
                    Automatically provisions a linked `credit_card` account while storing only
                    masked last-4 digits (never PAN/CVV).
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="space-y-1">
                      <Label htmlFor="cc-name">Card Name</Label>
                      <Input
                        id="cc-name"
                        placeholder="HDFC Millennia"
                        value={cardAccountName}
                        onChange={(e) => setCardAccountName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="cc-inst">Issuer Bank</Label>
                      <Input
                        id="cc-inst"
                        placeholder="HDFC Bank"
                        value={cardInstitution}
                        onChange={(e) => setCardInstitution(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="cc-net">Network &amp; Last 4</Label>
                      <div className="flex gap-1.5">
                        <Select
                          id="cc-net"
                          value={cardNetwork}
                          onChange={(e) => setCardNetwork(e.target.value as CardNetwork)}
                        >
                          <option value="visa">visa</option>
                          <option value="mastercard">mastercard</option>
                          <option value="rupay">rupay</option>
                          <option value="amex">amex</option>
                          <option value="diners">diners</option>
                          <option value="other">other</option>
                        </Select>
                        <Input
                          maxLength={4}
                          placeholder="9876"
                          value={cardLast4}
                          onChange={(e) => setCardLast4(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="cc-lim">Credit Limit &amp; Outstanding</Label>
                      <div className="flex gap-1.5">
                        <Input
                          id="cc-lim"
                          type="number"
                          placeholder="Limit"
                          value={cardLimit}
                          onChange={(e) => setCardLimit(e.target.value)}
                        />
                        <Input
                          type="number"
                          placeholder="Due"
                          value={cardOutstanding}
                          onChange={(e) => setCardOutstanding(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="cc-stmt">Statement Day (1-31)</Label>
                      <Input
                        id="cc-stmt"
                        type="number"
                        min={1}
                        max={31}
                        value={cardStatementDay}
                        onChange={(e) => setCardStatementDay(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="cc-due">Payment Due Day (1-31)</Label>
                      <Input
                        id="cc-due"
                        type="number"
                        min={1}
                        max={31}
                        value={cardDueDay}
                        onChange={(e) => setCardDueDay(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      loading={createCardMutation.isPending}
                      disabled={!cardAccountName.trim() || !/^\d{4}$/.test(cardLast4)}
                      onClick={() => createCardMutation.mutate()}
                    >
                      Save Credit Card
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setShowCreateCard(false)}>
                      Cancel
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : null}

            {cardsQuery.isLoading ? (
              <LoadingSkeleton className="h-44 w-full" />
            ) : cards.length === 0 ? (
              <EmptyState
                icon={<CreditCard className="h-5 w-5" />}
                title="No credit cards configured"
                description="Add a card with statement and due dates to track billing cycles, utilization, and bill settlements."
                action={
                  <Button size="sm" onClick={() => setShowCreateCard(true)}>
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
                    <Card key={card.id} className={selected ? "border-indigo-300 ring-1 ring-indigo-200" : ""}>
                      <CardContent className="space-y-3 pt-5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-slate-900">
                                {card.account?.name ?? "Credit Card"}
                              </span>
                              <Badge tone="indigo">{card.card_network.toUpperCase()}</Badge>
                            </div>
                            <p className="mt-0.5 font-mono text-slate-500">
                              •••• {card.last_four_digits} · Statement day {card.statement_day} ·
                              Due day {card.payment_due_day}
                            </p>
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setSelectedCardId(selected ? null : card.id)}
                          >
                            <CalendarDays className="h-3.5 w-3.5 text-indigo-600" />
                            {selected ? "Hide Cycle" : "Billing Cycle"}
                          </Button>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <p className="text-[11px] text-slate-400">Current Outstanding</p>
                            <p className="text-base font-bold text-rose-600">
                              {formatCurrency(outstanding, card.account?.currency ?? currency)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-slate-400">Credit Limit</p>
                            <p className="text-base font-bold text-slate-900">
                              {formatCurrency(card.credit_limit, card.account?.currency ?? currency)}
                            </p>
                          </div>
                        </div>

                        <div>
                          <div className="mb-1 flex justify-between text-[11px] text-slate-500">
                            <span>Utilization</span>
                            <span className="font-semibold text-slate-800">{utilPct}%</span>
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
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}

            {/* Billing Cycle Inspector */}
            {selectedCardId ? (
              <Card className="border-indigo-200">
                <CardHeader>
                  <CardTitle>Active Billing Cycle Summary</CardTitle>
                  <CardDescription>
                    Live cycle dates, net spend, available credit, and upcoming due date.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {cycleQuery.isLoading ? (
                    <LoadingSkeleton className="h-24 w-full" />
                  ) : cycleQuery.data ? (
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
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
                        <p className="mt-1 text-base font-bold text-slate-900">
                          {formatCurrency(cycleQuery.data.net_cycle_spend, currency)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <p className="text-slate-500">Available Credit ({cycleQuery.data.utilization_percent}% used)</p>
                        <p className="mt-1 text-base font-bold text-emerald-600">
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

        {/* TAB 3: INTERNAL TRANSFERS & CARD BILL PAYMENTS */}
        {activeTab === "transfers" ? (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  Record Internal Transfer or Credit Card Settlement
                </CardTitle>
                <CardDescription>
                  Creates linked debit + credit ledger legs while keeping monthly expenses &amp;
                  income completely unaffected.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {activeAccounts.length < 2 ? (
                  <ErrorAlert
                    title="Need at least two active accounts"
                    message="Create two active accounts (for example, a Bank Savings account and a Credit Card) before recording transfers."
                  />
                ) : (
                  <>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <div className="space-y-1">
                        <Label htmlFor="tr-from">From Account</Label>
                        <Select
                          id="tr-from"
                          value={fromAccountId || activeAccounts[0]?.id || ""}
                          onChange={(e) => setFromAccountId(e.target.value)}
                        >
                          {activeAccounts.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name} ({formatCurrency(a.current_balance, a.currency)})
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="tr-to">To Account</Label>
                        <Select
                          id="tr-to"
                          value={toAccountId || activeAccounts[1]?.id || ""}
                          onChange={(e) => setToAccountId(e.target.value)}
                        >
                          {activeAccounts.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name} ({a.account_type})
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="tr-type">Transfer Type</Label>
                        <Select
                          id="tr-type"
                          value={transferType}
                          onChange={(e) => setTransferType(e.target.value as TransferType)}
                        >
                          <option value="self_transfer">self_transfer</option>
                          <option value="card_bill_payment">card_bill_payment</option>
                          <option value="cash_withdrawal">cash_withdrawal</option>
                          <option value="cash_deposit">cash_deposit</option>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="tr-amt">Amount &amp; Currency</Label>
                        <div className="flex gap-1.5">
                          <Input
                            id="tr-amt"
                            type="number"
                            step="0.01"
                            placeholder="5000"
                            value={transferAmount}
                            onChange={(e) => setTransferAmount(e.target.value)}
                          />
                          <Input
                            className="w-20"
                            value={transferCurrency}
                            onChange={(e) => setTransferCurrency(e.target.value)}
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="tr-when">Occurred At</Label>
                        <Input
                          id="tr-when"
                          type="datetime-local"
                          value={transferWhen}
                          onChange={(e) => setTransferWhen(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="tr-notes">Notes</Label>
                        <Input
                          id="tr-notes"
                          placeholder="Monthly HDFC card bill"
                          value={transferNotes}
                          onChange={(e) => setTransferNotes(e.target.value)}
                        />
                      </div>
                    </div>

                    <Button
                      size="sm"
                      loading={createTransferMutation.isPending}
                      disabled={
                        !transferAmount ||
                        Number(transferAmount) <= 0 ||
                        (fromAccountId || activeAccounts[0]?.id) ===
                          (toAccountId || activeAccounts[1]?.id)
                      }
                      onClick={() => createTransferMutation.mutate()}
                    >
                      Record Paired Transfer
                    </Button>
                  </>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Transfer &amp; Settlement History</CardTitle>
                <CardDescription>
                  Auditable paired transfers with non-destructive reversal support.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {transfersQuery.isLoading ? (
                  <LoadingSkeleton className="h-36 w-full" />
                ) : transfers.length === 0 ? (
                  <EmptyState
                    title="No transfers recorded yet"
                    description="Pay a credit card bill or move funds between bank accounts above."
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
                            <td className="py-2.5 pr-4 text-right font-semibold text-slate-900">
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
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}

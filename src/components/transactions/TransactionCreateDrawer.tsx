"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { Wand2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { SlideOver } from "@/components/ui/drawer";
import { Dropdown, type DropdownOption } from "@/components/ui/dropdown";
import { Input, Label } from "@/components/ui/input";
import { ErrorAlert } from "@/components/ui/state-views";
import { ApiClientError, createTransaction, normalizePreview } from "@/lib/api";
import type {
  FinancialAccountItem,
  NormalizedTransactionResult,
  PaymentMethod,
  TransactionDetailResponse,
  TransactionDirection,
  TransactionKind,
  TransactionStatus,
} from "@/types/api";

interface TransactionCreateDrawerProps {
  open: boolean;
  onClose: () => void;
  accounts: FinancialAccountItem[];
  categoryNames: string[];
  onCreated: (tx: TransactionDetailResponse, msg: string) => void;
  onError: (msg: string) => void;
}

function defaultLocalDatetimeValue(): string {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 16);
}

const DIRECTION_OPTIONS: DropdownOption<TransactionDirection>[] = [
  { value: "debit", label: "Money Out (Debit)" },
  { value: "credit", label: "Money In (Credit)" },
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
  { value: "auto_debit", label: "Auto-Debit / NACH" },
  { value: "cash", label: "Cash" },
];

const STATUS_OPTIONS: DropdownOption<TransactionStatus>[] = [
  { value: "posted", label: "Posted" },
  { value: "pending", label: "Pending" },
  { value: "reconciled", label: "Reconciled" },
];

export function TransactionCreateDrawer({
  open,
  onClose,
  accounts,
  categoryNames,
  onCreated,
  onError,
}: TransactionCreateDrawerProps) {
  const [accountId, setAccountId] = useState("");
  const [direction, setDirection] = useState<TransactionDirection>("debit");
  const [kind, setKind] = useState<TransactionKind>("expense");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [occurredAt, setOccurredAt] = useState(defaultLocalDatetimeValue);
  const [merchant, setMerchant] = useState("");
  const [description, setDescription] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("upi");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState<TransactionStatus>("posted");
  const [adjustBalance, setAdjustBalance] = useState(true);
  const [normPreview, setNormPreview] = useState<NormalizedTransactionResult | null>(null);

  const selectedAccountId = accountId || accounts[0]?.id || "";

  const accountOptions: DropdownOption<string>[] = accounts.map((a) => ({
    value: a.id,
    label: a.name,
    description: `${a.account_type} · ${a.currency}`,
  }));

  const categoryOptions: DropdownOption<string>[] = [
    { value: "", label: "Auto-categorize automatically" },
    ...categoryNames.map((name) => ({ value: name, label: name })),
  ];

  const previewNormMutation = useMutation({
    mutationFn: () =>
      normalizePreview({
        description: description || null,
        merchant_name: merchant || null,
        amount: amount || null,
        currency: currency || "INR",
        direction,
        kind,
        payment_method: paymentMethod,
      }),
    onSuccess: (res) => setNormPreview(res),
    onError: (err) => {
      onError(err instanceof ApiClientError ? err.message : "Normalization preview failed.");
    },
  });

  const createMutation = useMutation({
    mutationFn: () =>
      createTransaction({
        account_id: selectedAccountId,
        direction,
        kind,
        amount: Number(amount),
        currency: currency.trim().toUpperCase() || "INR",
        occurred_at: new Date(occurredAt).toISOString(),
        merchant_name: merchant.trim() || null,
        description: description.trim(),
        category: category || null,
        payment_method: paymentMethod,
        status,
        adjust_account_balance: adjustBalance,
      }),
    onSuccess: (res) => {
      setAmount("");
      setMerchant("");
      setDescription("");
      setNormPreview(null);
      const dupMsg =
        res.potential_duplicate_ids.length > 0
          ? ` (${res.potential_duplicate_ids.length} potential duplicate hint(s) detected.)`
          : "";
      onCreated(
        res.transaction,
        `${res.created ? "Created transaction" : "Replayed idempotent transaction"}${dupMsg}`,
      );
      onClose();
    },
    onError: (err) => {
      onError(err instanceof ApiClientError ? err.message : "Failed to create transaction.");
    },
  });

  return (
    <SlideOver
      open={open}
      onClose={onClose}
      title="Record Transaction"
      description="Add a manual expense, income, or refund entry and preview normalization before saving."
    >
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
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="tx-account">Account</Label>
            <Dropdown
              id="tx-account"
              value={selectedAccountId}
              onChange={setAccountId}
              options={accountOptions}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="tx-dir">Flow</Label>
              <Dropdown
                id="tx-dir"
                value={direction}
                onChange={setDirection}
                options={DIRECTION_OPTIONS}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tx-kind">Type</Label>
              <Dropdown
                id="tx-kind"
                value={kind}
                onChange={setKind}
                options={KIND_OPTIONS}
              />
            </div>
          </div>

          <div className="grid grid-cols-[1fr_92px] gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="tx-amt">Amount</Label>
              <Input
                id="tx-amt"
                type="number"
                step="0.01"
                placeholder="450.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tx-curr">Currency</Label>
              <Input
                id="tx-curr"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tx-dt">Date &amp; Time</Label>
            <Input
              id="tx-dt"
              type="datetime-local"
              value={occurredAt}
              onChange={(e) => setOccurredAt(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tx-merch">Merchant / Payee</Label>
            <Input
              id="tx-merch"
              placeholder="Swiggy, Amazon, Uber..."
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tx-desc">Description / Raw Note</Label>
            <Input
              id="tx-desc"
              placeholder="UPI-SWIGGY-ORDER-8342-HDFC"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="tx-method">Payment Method</Label>
              <Dropdown
                id="tx-method"
                value={paymentMethod}
                onChange={setPaymentMethod}
                options={METHOD_OPTIONS}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tx-status">Status</Label>
              <Dropdown
                id="tx-status"
                value={status}
                onChange={setStatus}
                options={STATUS_OPTIONS}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tx-cat">Category (Optional)</Label>
            <Dropdown
              id="tx-cat"
              value={category}
              onChange={setCategory}
              options={categoryOptions}
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={adjustBalance}
              onChange={(e) => setAdjustBalance(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600"
            />
            Update linked account balance automatically
          </label>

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
                      setMerchant(normPreview.cleaned_merchant_name);
                    }
                    if (normPreview.normalized_description) {
                      setDescription(normPreview.normalized_description);
                    }
                    if (normPreview.payment_method) {
                      setPaymentMethod(normPreview.payment_method);
                    }
                  }}
                >
                  Apply
                </Button>
              </div>
              <p className="mt-1 text-slate-600">
                Merchant: <span className="font-medium">{normPreview.cleaned_merchant_name ?? "—"}</span>{" "}
                · Ref: <span className="font-mono">{normPreview.reference_number ?? "—"}</span>
              </p>
            </div>
          ) : null}

          <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-4">
            <Button
              variant="outline"
              size="sm"
              loading={previewNormMutation.isPending}
              disabled={!description.trim() && !merchant.trim()}
              onClick={() => previewNormMutation.mutate()}
            >
              <Wand2 className="h-3.5 w-3.5 text-indigo-600" />
              Preview Clean
            </Button>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button
                size="sm"
                loading={createMutation.isPending}
                disabled={!amount || Number(amount) <= 0 || !selectedAccountId}
                onClick={() => createMutation.mutate()}
              >
                Save Transaction
              </Button>
            </div>
          </div>
        </div>
      )}
    </SlideOver>
  );
}

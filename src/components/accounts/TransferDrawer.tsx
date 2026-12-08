"use client";

import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { SlideOver } from "@/components/ui/drawer";
import { Dropdown, type DropdownOption } from "@/components/ui/dropdown";
import { Input, Label } from "@/components/ui/input";
import { ApiClientError, createTransfer } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import type { CreditCardItem, FinancialAccountItem, TransferType } from "@/types/api";

const TRANSFER_TYPE_OPTIONS: readonly DropdownOption<TransferType>[] = [
  { value: "self_transfer", label: "Self Transfer", description: "Move between your own accounts" },
  {
    value: "card_bill_payment",
    label: "Credit Card Bill Payment",
    description: "Settle card dues without adding fake expense",
  },
  { value: "cash_withdrawal", label: "ATM / Cash Withdrawal" },
  { value: "cash_deposit", label: "Cash Deposit to Bank" },
];

function defaultDatetimeLocal(): string {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 16);
}

interface TransferDrawerProps {
  open: boolean;
  activeAccounts: FinancialAccountItem[];
  prefillCard: CreditCardItem | null;
  defaultCurrency: string;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

export function TransferDrawer({
  open,
  activeAccounts,
  prefillCard,
  defaultCurrency,
  onClose,
  onSuccess,
  onError,
}: TransferDrawerProps) {
  const [fromId, setFromId] = useState("");
  const [toId, setToId] = useState("");
  const [transferType, setTransferType] = useState<TransferType>("self_transfer");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState(defaultCurrency);
  const [when, setWhen] = useState(defaultDatetimeLocal);
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open) return;
    const firstBank = activeAccounts.find((a) => a.account_type !== "credit_card");
    setFromId(firstBank?.id ?? activeAccounts[0]?.id ?? "");
    if (prefillCard) {
      setToId(prefillCard.account_id);
      setTransferType("card_bill_payment");
      const due = Number(prefillCard.account?.current_balance ?? 0);
      setAmount(due > 0 ? String(due) : "");
      setNotes(`Bill payment for ${prefillCard.account?.name ?? "Credit Card"}`);
    } else {
      const alt = activeAccounts.find((a) => a.id !== (firstBank?.id ?? activeAccounts[0]?.id));
      setToId(alt?.id ?? "");
      setTransferType("self_transfer");
      setAmount("");
      setNotes("");
    }
    setCurrency(defaultCurrency);
    setWhen(defaultDatetimeLocal());
  }, [open, activeAccounts, prefillCard, defaultCurrency]);

  const accountOptions: DropdownOption[] = activeAccounts.map((a) => ({
    value: a.id,
    label: `${a.name} (${formatCurrency(a.current_balance, a.currency)})`,
    description: a.account_type === "credit_card" ? "Credit Card" : a.account_type,
  }));

  const saveMutation = useMutation({
    mutationFn: () =>
      createTransfer({
        from_account_id: fromId,
        to_account_id: toId,
        transfer_type: transferType,
        amount: Number(amount),
        currency: currency.trim().toUpperCase() || defaultCurrency,
        occurred_at: new Date(when).toISOString(),
        notes: notes.trim() || null,
      }),
    onSuccess: () => {
      onSuccess("Recorded paired transfer without inflating expense metrics.");
      onClose();
    },
    onError: (err) => {
      onError(err instanceof ApiClientError ? err.message : "Transfer failed.");
    },
  });

  return (
    <SlideOver
      open={open}
      onClose={onClose}
      title="Transfer or Pay Card Bill"
      description="Records paired debit & credit entries so expenses and income stay accurate."
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            size="sm"
            loading={saveMutation.isPending}
            disabled={!amount || Number(amount) <= 0 || !fromId || !toId || fromId === toId}
            onClick={() => saveMutation.mutate()}
          >
            <CheckCircle2 className="h-4 w-4" />
            Confirm Transfer
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="tr-from-dd">From Account</Label>
          <Dropdown
            id="tr-from-dd"
            value={fromId}
            onChange={setFromId}
            options={accountOptions}
            placeholder="Select source account"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tr-to-dd">To Account</Label>
          <Dropdown
            id="tr-to-dd"
            value={toId}
            onChange={setToId}
            options={accountOptions}
            placeholder="Select destination account"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tr-type-dd">Transfer Type</Label>
          <Dropdown
            id="tr-type-dd"
            value={transferType}
            onChange={setTransferType}
            options={TRANSFER_TYPE_OPTIONS}
          />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2 space-y-1.5">
            <Label htmlFor="tr-amt-input">Amount</Label>
            <Input
              id="tr-amt-input"
              type="number"
              step="0.01"
              placeholder="5000"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tr-cur-input">Currency</Label>
            <Input
              id="tr-cur-input"
              maxLength={3}
              value={currency}
              onChange={(e) => setCurrency(e.target.value.toUpperCase())}
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tr-when-input">Date &amp; Time</Label>
          <Input
            id="tr-when-input"
            type="datetime-local"
            value={when}
            onChange={(e) => setWhen(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tr-notes-input">Notes (Optional)</Label>
          <Input
            id="tr-notes-input"
            placeholder="Monthly card settlement"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </div>
    </SlideOver>
  );
}

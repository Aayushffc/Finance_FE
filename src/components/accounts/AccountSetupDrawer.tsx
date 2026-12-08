"use client";

import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { SlideOver } from "@/components/ui/drawer";
import { Dropdown, type DropdownOption } from "@/components/ui/dropdown";
import { Input, Label } from "@/components/ui/input";
import { ApiClientError, createAccount, updateAccount } from "@/lib/api";
import type {
  AccountType,
  DiscoveredAccountHint,
  FinancialAccountItem,
} from "@/types/api";

type AccountKindChoice = "savings" | "current" | "wallet" | "cash";

const ACCOUNT_KIND_OPTIONS: readonly DropdownOption<AccountKindChoice>[] = [
  { value: "savings", label: "Savings Account", description: "Personal bank savings account" },
  {
    value: "current",
    label: "Current / Salary Account",
    description: "Checking, salary, or business bank account",
  },
  { value: "wallet", label: "Digital Wallet / UPI", description: "Paytm, Amazon Pay, etc." },
  { value: "cash", label: "Cash", description: "Physical cash in hand" },
];

const QUICK_BANK_PRESETS = ["HDFC Savings", "ICICI Savings", "SBI Savings", "Axis Bank", "Kotak"];

function toBackendType(choice: AccountKindChoice): AccountType {
  if (choice === "savings" || choice === "current") return "bank";
  return choice;
}

function extractLast4(raw: string | null | undefined): string {
  if (!raw) return "";
  const match = /(\d{4})$/.exec(raw.trim());
  return match ? match[1] : raw.replace(/\D/g, "").slice(-4);
}

interface AccountSetupDrawerProps {
  open: boolean;
  editingAccount: FinancialAccountItem | null;
  prefillHint: DiscoveredAccountHint | null;
  defaultCurrency: string;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

export function AccountSetupDrawer({
  open,
  editingAccount,
  prefillHint,
  defaultCurrency,
  onClose,
  onSuccess,
  onError,
}: AccountSetupDrawerProps) {
  const [name, setName] = useState("");
  const [kindChoice, setKindChoice] = useState<AccountKindChoice>("savings");
  const [last4, setLast4] = useState("");
  const [currency, setCurrency] = useState(defaultCurrency);
  const [balance, setBalance] = useState("0");
  const [isActive, setIsActive] = useState(true);

  useEffect(() => {
    if (!open) return;
    if (editingAccount) {
      setName(editingAccount.name);
      setKindChoice(
        editingAccount.account_type === "wallet"
          ? "wallet"
          : editingAccount.account_type === "cash"
            ? "cash"
            : editingAccount.name.toLowerCase().includes("current")
              ? "current"
              : "savings",
      );
      setLast4(extractLast4(editingAccount.masked_number));
      setCurrency(editingAccount.currency);
      setBalance(editingAccount.current_balance);
      setIsActive(editingAccount.is_active);
      return;
    }

    if (prefillHint) {
      setName(prefillHint.suggested_name);
      setKindChoice("savings");
      setLast4(prefillHint.account_hint);
      setCurrency(prefillHint.suggested_currency || defaultCurrency);
      setBalance(prefillHint.latest_available_balance ?? "0");
      setIsActive(true);
      return;
    }

    setName("");
    setKindChoice("savings");
    setLast4("");
    setCurrency(defaultCurrency);
    setBalance("0");
    setIsActive(true);
  }, [open, editingAccount, prefillHint, defaultCurrency]);

  const cleanLast4 = last4.replace(/\D/g, "").slice(0, 4);
  const maskedValue = cleanLast4.length === 4 ? `XX${cleanLast4}` : null;

  const saveMutation = useMutation({
    mutationFn: () => {
      if (editingAccount) {
        return updateAccount(editingAccount.id, {
          name: name.trim(),
          masked_number: maskedValue,
          currency: currency.trim().toUpperCase() || defaultCurrency,
          current_balance: Number(balance || 0),
          is_active: isActive,
        });
      }
      return createAccount({
        name: name.trim(),
        account_type: toBackendType(kindChoice),
        institution: prefillHint?.suggested_institution ?? null,
        masked_number: maskedValue,
        currency: currency.trim().toUpperCase() || defaultCurrency,
        current_balance: Number(balance || 0),
      });
    },
    onSuccess: (saved) => {
      onSuccess(
        editingAccount ? `Updated account "${saved.name}".` : `Added account "${saved.name}".`,
      );
      onClose();
    },
    onError: (err) => {
      onError(err instanceof ApiClientError ? err.message : "Could not save account.");
    },
  });

  const isEditingCardAccount = editingAccount?.account_type === "credit_card";

  return (
    <SlideOver
      open={open}
      onClose={onClose}
      title={editingAccount ? "Edit Account" : "Add Bank or Cash Account"}
      description={
        editingAccount
          ? "Update your account name, email-matching digits, or current balance."
          : "Credit cards have their own dedicated tab under Credit Cards & Cycles."
      }
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            size="sm"
            loading={saveMutation.isPending}
            disabled={!name.trim()}
            onClick={() => saveMutation.mutate()}
          >
            {editingAccount ? "Save Changes" : "Save Account"}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {!editingAccount && !prefillHint ? (
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-slate-500">Quick fill</p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_BANK_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setName(preset)}
                  className="cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {!editingAccount ? (
          <div className="space-y-1.5">
            <Label htmlFor="acc-kind-dropdown">Account Kind</Label>
            <Dropdown
              id="acc-kind-dropdown"
              value={kindChoice}
              onChange={setKindChoice}
              options={ACCOUNT_KIND_OPTIONS}
            />
          </div>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor="acc-name-input">Account Name</Label>
          <Input
            id="acc-name-input"
            placeholder={kindChoice === "cash" ? "Wallet Cash" : "e.g. HDFC Savings"}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        {!isEditingCardAccount && kindChoice !== "cash" ? (
          <div className="space-y-1.5">
            <Label htmlFor="acc-last4-input">Last 4 Digits (Optional)</Label>
            <Input
              id="acc-last4-input"
              maxLength={4}
              inputMode="numeric"
              placeholder="e.g. 4321"
              value={last4}
              onChange={(e) => setLast4(e.target.value.replace(/\D/g, "").slice(0, 4))}
            />
            <p className="text-[11px] text-slate-400">
              Lets FinSight automatically link bank/UPI email alerts ending in XX
              {cleanLast4 || "1234"}.
            </p>
          </div>
        ) : null}

        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2 space-y-1.5">
            <Label htmlFor="acc-bal-input">Current Balance</Label>
            <Input
              id="acc-bal-input"
              type="number"
              step="0.01"
              value={balance}
              onChange={(e) => setBalance(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="acc-cur-input">Currency</Label>
            <Input
              id="acc-cur-input"
              maxLength={3}
              value={currency}
              onChange={(e) => setCurrency(e.target.value.toUpperCase())}
            />
          </div>
        </div>

        {editingAccount ? (
          <label className="flex cursor-pointer items-center gap-2 pt-1 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            Account is active
          </label>
        ) : null}
      </div>
    </SlideOver>
  );
}

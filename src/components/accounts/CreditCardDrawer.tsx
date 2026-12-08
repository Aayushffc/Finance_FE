"use client";

import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { SlideOver } from "@/components/ui/drawer";
import { Dropdown, type DropdownOption } from "@/components/ui/dropdown";
import { Input, Label } from "@/components/ui/input";
import { ApiClientError, createCreditCard, updateCreditCard } from "@/lib/api";
import type { CardNetwork, CreditCardItem, DiscoveredAccountHint } from "@/types/api";

const CARD_NETWORK_OPTIONS: readonly DropdownOption<CardNetwork>[] = [
  { value: "visa", label: "Visa" },
  { value: "mastercard", label: "Mastercard" },
  { value: "rupay", label: "RuPay" },
  { value: "amex", label: "American Express" },
  { value: "diners", label: "Diners Club" },
  { value: "other", label: "Other" },
];

interface CreditCardDrawerProps {
  open: boolean;
  editingCard: CreditCardItem | null;
  prefillHint: DiscoveredAccountHint | null;
  defaultCurrency: string;
  onClose: () => void;
  onSuccess: (message: string, createdId?: string) => void;
  onError: (message: string) => void;
}

export function CreditCardDrawer({
  open,
  editingCard,
  prefillHint,
  defaultCurrency,
  onClose,
  onSuccess,
  onError,
}: CreditCardDrawerProps) {
  const [cardName, setCardName] = useState("");
  const [network, setNetwork] = useState<CardNetwork>("visa");
  const [last4, setLast4] = useState("");
  const [creditLimit, setCreditLimit] = useState("100000");
  const [outstanding, setOutstanding] = useState("0");
  const [statementDay, setStatementDay] = useState("15");
  const [dueDay, setDueDay] = useState("5");
  const [isActive, setIsActive] = useState(true);

  useEffect(() => {
    if (!open) return;
    if (editingCard) {
      setCardName(editingCard.account?.name ?? "");
      setNetwork(editingCard.card_network);
      setLast4(editingCard.last_four_digits);
      setCreditLimit(editingCard.credit_limit);
      setStatementDay(String(editingCard.statement_day));
      setDueDay(String(editingCard.payment_due_day));
      setIsActive(editingCard.is_active);
      return;
    }

    if (prefillHint) {
      setCardName(prefillHint.suggested_name);
      setLast4(prefillHint.account_hint);
    } else {
      setCardName("");
      setLast4("");
    }
    setNetwork("visa");
    setCreditLimit("100000");
    setOutstanding("0");
    setStatementDay("15");
    setDueDay("5");
    setIsActive(true);
  }, [open, editingCard, prefillHint]);

  const cleanLast4 = last4.replace(/\D/g, "").slice(0, 4);

  const saveMutation = useMutation({
    mutationFn: () => {
      if (editingCard) {
        return updateCreditCard(editingCard.id, {
          card_network: network,
          last_four_digits: cleanLast4,
          credit_limit: Number(creditLimit),
          statement_day: Number(statementDay),
          payment_due_day: Number(dueDay),
          is_active: isActive,
        });
      }
      return createCreditCard({
        account_name: cardName.trim(),
        institution: prefillHint?.suggested_institution ?? null,
        currency: prefillHint?.suggested_currency || defaultCurrency,
        current_balance: Number(outstanding || 0),
        card_network: network,
        last_four_digits: cleanLast4,
        credit_limit: Number(creditLimit),
        statement_day: Number(statementDay),
        payment_due_day: Number(dueDay),
      });
    },
    onSuccess: (saved) => {
      onSuccess(
        editingCard
          ? `Updated card •••• ${saved.last_four_digits}.`
          : `Added ${saved.card_network.toUpperCase()} card •••• ${saved.last_four_digits}.`,
        saved.id,
      );
      onClose();
    },
    onError: (err) => {
      onError(err instanceof ApiClientError ? err.message : "Could not save credit card.");
    },
  });

  return (
    <SlideOver
      open={open}
      onClose={onClose}
      title={editingCard ? "Edit Credit Card" : "Add Credit Card"}
      description="Only the last 4 digits are stored for statement matching — never full card numbers or CVV."
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            size="sm"
            loading={saveMutation.isPending}
            disabled={(!editingCard && !cardName.trim()) || cleanLast4.length !== 4}
            onClick={() => saveMutation.mutate()}
          >
            {editingCard ? "Save Card Changes" : "Add Credit Card"}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {!editingCard ? (
          <div className="space-y-1.5">
            <Label htmlFor="cc-name-input">Card Name</Label>
            <Input
              id="cc-name-input"
              placeholder="e.g. HDFC Millennia or ICICI Amazon Pay"
              value={cardName}
              onChange={(e) => setCardName(e.target.value)}
            />
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="cc-net-dropdown">Card Network</Label>
            <Dropdown
              id="cc-net-dropdown"
              value={network}
              onChange={setNetwork}
              options={CARD_NETWORK_OPTIONS}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cc-last4-input">Last 4 Digits</Label>
            <Input
              id="cc-last4-input"
              maxLength={4}
              inputMode="numeric"
              placeholder="9876"
              value={cleanLast4}
              onChange={(e) => setLast4(e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="cc-limit-input">Credit Limit</Label>
            <Input
              id="cc-limit-input"
              type="number"
              value={creditLimit}
              onChange={(e) => setCreditLimit(e.target.value)}
            />
          </div>
          {!editingCard ? (
            <div className="space-y-1.5">
              <Label htmlFor="cc-out-input">Current Amount Due</Label>
              <Input
                id="cc-out-input"
                type="number"
                value={outstanding}
                onChange={(e) => setOutstanding(e.target.value)}
              />
            </div>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="cc-stmt-input">Statement Day (1–31)</Label>
            <Input
              id="cc-stmt-input"
              type="number"
              min={1}
              max={31}
              value={statementDay}
              onChange={(e) => setStatementDay(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cc-due-input">Payment Due Day (1–31)</Label>
            <Input
              id="cc-due-input"
              type="number"
              min={1}
              max={31}
              value={dueDay}
              onChange={(e) => setDueDay(e.target.value)}
            />
          </div>
        </div>

        {editingCard ? (
          <label className="flex cursor-pointer items-center gap-2 pt-1 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            Card is active
          </label>
        ) : null}
      </div>
    </SlideOver>
  );
}

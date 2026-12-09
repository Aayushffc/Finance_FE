"use client";

import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Sparkles, Store, Trash2, Wand2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SlideOver } from "@/components/ui/drawer";
import { Dropdown, type DropdownOption } from "@/components/ui/dropdown";
import { Input, Label } from "@/components/ui/input";
import {
  ApiClientError,
  categorizeTransaction,
  deleteTransaction,
  normalizeExistingTransaction,
  overrideTransactionCategory,
  resolveTransactionMerchant,
} from "@/lib/api";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import type { TransactionDetailResponse } from "@/types/api";

interface TransactionInspectorDrawerProps {
  transaction: TransactionDetailResponse | null;
  categoryNames: string[];
  onClose: () => void;
  onUpdated: (tx: TransactionDetailResponse | null, msg: string, invalidateMerchants?: boolean) => void;
  onError: (msg: string) => void;
}

export function TransactionInspectorDrawer({
  transaction,
  categoryNames,
  onClose,
  onUpdated,
  onError,
}: TransactionInspectorDrawerProps) {
  const [overrideCategory, setOverrideCategory] = useState("");
  const [overrideSubcategory, setOverrideSubcategory] = useState("");
  const [learnMerchant, setLearnMerchant] = useState(true);

  useEffect(() => {
    if (transaction) {
      setOverrideCategory(transaction.category ?? categoryNames[0] ?? "");
      setOverrideSubcategory(transaction.subcategory ?? "");
    }
  }, [transaction, categoryNames]);

  const categoryOptions: DropdownOption<string>[] = categoryNames.map((c) => ({
    value: c,
    label: c,
  }));

  const normalizeRowMutation = useMutation({
    mutationFn: (txId: string) => normalizeExistingTransaction(txId),
    onSuccess: (updated) => {
      onUpdated(updated, "Transaction text normalized with raw description preserved.");
    },
    onError: (err) => {
      onError(err instanceof ApiClientError ? err.message : "Normalization failed.");
    },
  });

  const resolveMerchantRowMutation = useMutation({
    mutationFn: (txId: string) => resolveTransactionMerchant(txId, true),
    onSuccess: (updated) => {
      onUpdated(
        updated,
        `Resolved canonical merchant -> ${updated.merchant_name ?? "updated"}.`,
        true,
      );
    },
    onError: (err) => {
      onError(err instanceof ApiClientError ? err.message : "Merchant resolution failed.");
    },
  });

  const categorizeRowMutation = useMutation({
    mutationFn: (txId: string) => categorizeTransaction(txId, { overwrite: true }),
    onSuccess: (res) => {
      setOverrideCategory(res.categorization.category);
      setOverrideSubcategory(res.categorization.subcategory ?? "");
      onUpdated(
        res.transaction,
        `Categorized as ${res.categorization.category} (${Math.round(Number(res.categorization.confidence) * 100)}% via ${res.categorization.provenance}).`,
      );
    },
    onError: (err) => {
      onError(err instanceof ApiClientError ? err.message : "Categorization failed.");
    },
  });

  const overrideCategoryMutation = useMutation({
    mutationFn: (txId: string) =>
      overrideTransactionCategory(txId, {
        category: overrideCategory,
        subcategory: overrideSubcategory.trim() || null,
        learn_for_merchant: learnMerchant,
      }),
    onSuccess: (res) => {
      onUpdated(
        res.transaction,
        `Updated category to ${res.categorization.category}${learnMerchant ? " and taught merchant mapping" : ""}.`,
        true,
      );
    },
    onError: (err) => {
      onError(err instanceof ApiClientError ? err.message : "Category override failed.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (txId: string) => deleteTransaction(txId),
    onSuccess: () => {
      onUpdated(null, "Transaction deleted from ledger.");
      onClose();
    },
    onError: (err) => {
      onError(err instanceof ApiClientError ? err.message : "Delete failed.");
    },
  });

  return (
    <SlideOver
      open={Boolean(transaction)}
      onClose={onClose}
      title={transaction ? transaction.merchant_name || transaction.description || "Transaction" : ""}
      description={
        transaction
          ? `${formatCurrency(transaction.amount, transaction.currency)} · ${transaction.direction} · ${formatDateTime(transaction.occurred_at)}`
          : undefined
      }
    >
      {transaction ? (
        <div className="space-y-5 text-xs">
          {/* Amount & Metadata summary */}
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div>
              <p className="text-[11px] text-slate-400">Amount</p>
              <p
                className={`mt-0.5 text-base font-bold tabular-nums ${
                  transaction.direction === "credit" ? "text-emerald-600" : "text-slate-900"
                }`}
              >
                {transaction.direction === "credit" ? "+" : "-"}
                {formatCurrency(transaction.amount, transaction.currency)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Account &amp; Method</p>
              <p className="mt-0.5 font-semibold text-slate-800">
                {transaction.account?.name ?? "Account"}
              </p>
              <p className="text-[11px] text-slate-500">
                {transaction.kind} · {transaction.payment_method}
              </p>
            </div>
          </div>

          {/* Quick Intelligence Actions */}
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              loading={normalizeRowMutation.isPending}
              onClick={() => normalizeRowMutation.mutate(transaction.id)}
            >
              <Wand2 className="h-3.5 w-3.5 text-indigo-600" />
              Normalize
            </Button>
            <Button
              size="sm"
              variant="outline"
              loading={resolveMerchantRowMutation.isPending}
              onClick={() => resolveMerchantRowMutation.mutate(transaction.id)}
            >
              <Store className="h-3.5 w-3.5 text-emerald-600" />
              Resolve Merchant
            </Button>
            <Button
              size="sm"
              variant="outline"
              loading={categorizeRowMutation.isPending}
              onClick={() => categorizeRowMutation.mutate(transaction.id)}
            >
              <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
              Auto-Categorize
            </Button>
            <Button
              size="sm"
              variant="danger"
              loading={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate(transaction.id)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </Button>
          </div>

          {/* Category Override */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="font-semibold text-slate-900">Category Assignment</p>
            <div className="space-y-2">
              <div>
                <Label htmlFor="override-cat" className="mb-1 block">
                  Category
                </Label>
                <Dropdown
                  id="override-cat"
                  value={overrideCategory}
                  onChange={setOverrideCategory}
                  options={categoryOptions}
                />
              </div>
              <div className="flex gap-2">
                <Input
                  placeholder="Subcategory (optional)"
                  value={overrideSubcategory}
                  onChange={(e) => setOverrideSubcategory(e.target.value)}
                />
                <Button
                  size="sm"
                  loading={overrideCategoryMutation.isPending}
                  disabled={!overrideCategory}
                  onClick={() => overrideCategoryMutation.mutate(transaction.id)}
                >
                  Apply
                </Button>
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-slate-600">
              <input
                type="checkbox"
                checked={learnMerchant}
                onChange={(e) => setLearnMerchant(e.target.checked)}
                className="rounded border-slate-300"
              />
              Remember this category for this merchant
            </label>
          </div>

          {transaction.notes ? (
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[11px] font-semibold uppercase text-slate-400">
                Ledger Notes / Raw History
              </p>
              <p className="mt-1 whitespace-pre-wrap text-slate-700">{transaction.notes}</p>
            </div>
          ) : null}

          {/* Provenance Sources */}
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase text-slate-500">
              Provenance Sources ({transaction.sources.length})
            </p>
            {transaction.sources.length === 0 ? (
              <p className="text-slate-400">No source provenance rows linked.</p>
            ) : (
              <div className="space-y-2">
                {transaction.sources.map((src) => (
                  <div
                    key={src.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge tone={src.is_primary ? "emerald" : "neutral"}>
                          {src.source_type}
                        </Badge>
                        <span className="truncate font-mono text-[11px] text-slate-700">
                          {src.external_ref}
                        </span>
                      </div>
                      {src.confidence ? (
                        <span className="text-slate-500">
                          {Math.round(Number(src.confidence) * 100)}% conf
                        </span>
                      ) : null}
                    </div>
                    {src.raw_text ? <p className="mt-1.5 text-slate-600">{src.raw_text}</p> : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </SlideOver>
  );
}

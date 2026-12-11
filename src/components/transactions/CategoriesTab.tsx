"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { FlaskConical, Tags } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { ErrorAlert, LoadingSkeleton } from "@/components/ui/state-views";
import { ApiClientError, classifyTransactionPreview, listCategoryTaxonomy } from "@/lib/api";
import type { TransactionCategorizationResult, TransactionKind } from "@/types/api";

const TRANSACTION_KINDS: { value: TransactionKind; label: string }[] = [
  { value: "expense", label: "Expense" },
  { value: "income", label: "Income" },
  { value: "refund", label: "Refund" },
  { value: "transfer", label: "Transfer" },
  { value: "card_payment", label: "Card payment" },
];

function directionForKind(kind: TransactionKind): "debit" | "credit" | null {
  if (kind === "income" || kind === "refund") return "credit";
  if (kind === "transfer") return null;
  return "debit";
}

export function CategoriesTab() {
  const [merchantName, setMerchantName] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [kind, setKind] = useState<TransactionKind>("expense");
  const [useLlm, setUseLlm] = useState(false);
  const [previewResult, setPreviewResult] = useState<TransactionCategorizationResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const taxonomyQuery = useQuery({
    queryKey: ["categories-taxonomy"],
    queryFn: () => listCategoryTaxonomy(),
  });

  const classifyMutation = useMutation({
    mutationFn: () =>
      classifyTransactionPreview({
        merchant_name: merchantName.trim() || null,
        description: description.trim(),
        amount: amount ? Number(amount) : null,
        direction: directionForKind(kind),
        kind,
        use_llm_fallback: useLlm,
      }),
    onSuccess: (res) => {
      setErrorMsg(null);
      setPreviewResult(res);
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiClientError ? err.message : "Classification failed.");
    },
  });

  const categories = taxonomyQuery.data?.categories ?? [];

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Tags className="h-4 w-4 text-emerald-600" />
            Categories ({categories.length})
          </CardTitle>
          <CardDescription>
            Ledger-wide transaction counts by category. Uncategorized transactions are listed separately.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {taxonomyQuery.isLoading ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <LoadingSkeleton className="h-36" />
              <LoadingSkeleton className="h-36" />
              <LoadingSkeleton className="h-36" />
            </div>
          ) : taxonomyQuery.isError ? (
            <ErrorAlert
              message={
                taxonomyQuery.error instanceof ApiClientError
                  ? taxonomyQuery.error.message
                  : "Failed to load categories."
              }
            />
          ) : (
            <>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900">Uncategorized</p>
                  <p className="text-xs text-slate-600">Transactions still needing a category</p>
                </div>
                <Badge tone={taxonomyQuery.data?.uncategorized_transaction_count ? "amber" : "emerald"}>
                  {taxonomyQuery.data?.uncategorized_transaction_count ?? 0} transactions
                </Badge>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {categories.map((cat) => (
                  <div key={cat.name} className="rounded-xl border border-slate-200 bg-white p-4">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900">{cat.name}</p>
                      <Badge tone="neutral">{cat.transaction_count} tx</Badge>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{cat.description}</p>
                    {cat.subcategories.length ? (
                      <details className="mt-3">
                        <summary className="cursor-pointer text-[11px] font-medium text-emerald-700">
                          {cat.subcategories.length} subcategories
                        </summary>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {cat.subcategories.map((sub) => (
                            <span key={sub} className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600">
                              {sub}
                            </span>
                          ))}
                        </div>
                      </details>
                    ) : null}
                  </div>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <details className="group rounded-2xl border border-slate-200 bg-white shadow-xs">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-4">
          <FlaskConical className="h-4 w-4 text-indigo-600" />
          <span className="text-sm font-semibold text-slate-900">Try a classification</span>
          <span className="ml-auto text-xs text-slate-500">Optional preview</span>
        </summary>
        <div className="border-t border-slate-100 px-5 py-4">
          <p className="mb-4 text-xs text-slate-500">
            Preview how a transaction would be categorized. This does not change your ledger.
          </p>
          {errorMsg ? <ErrorAlert message={errorMsg} /> : null}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <Label htmlFor="cat-merchant">Merchant</Label>
              <Input id="cat-merchant" placeholder="e.g. Uber India" value={merchantName} onChange={(e) => setMerchantName(e.target.value)} />
            </div>
            <div className="space-y-1 lg:col-span-2">
              <Label htmlFor="cat-desc">Description</Label>
              <Input id="cat-desc" placeholder="e.g. Ride to airport" value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cat-amt">Amount (optional)</Label>
              <Input id="cat-amt" type="number" placeholder="480" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cat-kind">Transaction type</Label>
              <Select id="cat-kind" value={kind} onChange={(e) => setKind(e.target.value as TransactionKind)}>
                {TRANSACTION_KINDS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </Select>
              <p className="text-[11px] text-slate-500">
                {directionForKind(kind)
                  ? `Treated as money ${directionForKind(kind) === "credit" ? "in" : "out"}.`
                  : "A transfer can be money in or out, depending on the account."}
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" checked={useLlm} onChange={(e) => setUseLlm(e.target.checked)} />
              Use AI fallback if rules are unsure
            </label>
            <Button
              variant="secondary"
              loading={classifyMutation.isPending}
              disabled={!merchantName.trim() && !description.trim()}
              onClick={() => classifyMutation.mutate()}
            >
              Preview category
            </Button>
          </div>
          {previewResult ? (
            <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">{previewResult.category}</span>
                  {previewResult.subcategory ? <Badge tone="indigo">{previewResult.subcategory}</Badge> : null}
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone="emerald">{Math.round(Number(previewResult.confidence) * 100)}% confidence</Badge>
                  <Badge tone="neutral">{previewResult.provenance}</Badge>
                  {previewResult.llm_used ? <Badge tone="indigo">AI fallback</Badge> : null}
                </div>
              </div>
              <p className="mt-2 text-slate-600">
                Matched rule: <span className="font-mono">{previewResult.matched_rule ?? "none"}</span>
                {previewResult.canonical_merchant_name ? ` · Merchant: ${previewResult.canonical_merchant_name}` : ""}
              </p>
            </div>
          ) : null}
        </div>
      </details>
    </div>
  );
}

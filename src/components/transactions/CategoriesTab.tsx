"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Sparkles, Tags } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { ErrorAlert, LoadingSkeleton } from "@/components/ui/state-views";
import { ApiClientError, classifyTransactionPreview, listCategoryTaxonomy } from "@/lib/api";
import type {
  TransactionCategorizationResult,
  TransactionDirection,
  TransactionKind,
} from "@/types/api";

export function CategoriesTab() {
  const [merchantName, setMerchantName] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [direction, setDirection] = useState<TransactionDirection>("debit");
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
        direction,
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
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-600" />
            Classification Sandbox
          </CardTitle>
          <CardDescription>
            Test deterministic rules, learned merchant mappings, and optional Groq LLM fallback.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {errorMsg ? <ErrorAlert message={errorMsg} /> : null}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1">
              <Label htmlFor="cat-merchant">Merchant Name</Label>
              <Input
                id="cat-merchant"
                placeholder="e.g. Uber India"
                value={merchantName}
                onChange={(e) => setMerchantName(e.target.value)}
              />
            </div>
            <div className="space-y-1 lg:col-span-2">
              <Label htmlFor="cat-desc">Description</Label>
              <Input
                id="cat-desc"
                placeholder="e.g. Ride to airport terminal"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cat-amt">Amount</Label>
              <Input
                id="cat-amt"
                type="number"
                placeholder="480"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cat-dir">Direction / Kind</Label>
              <div className="flex gap-1.5">
                <Select
                  id="cat-dir"
                  value={direction}
                  onChange={(e) => setDirection(e.target.value as TransactionDirection)}
                >
                  <option value="debit">debit</option>
                  <option value="credit">credit</option>
                </Select>
                <Select
                  value={kind}
                  onChange={(e) => setKind(e.target.value as TransactionKind)}
                >
                  <option value="expense">expense</option>
                  <option value="income">income</option>
                  <option value="refund">refund</option>
                  <option value="transfer">transfer</option>
                  <option value="card_payment">card_payment</option>
                </Select>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={useLlm}
                onChange={(e) => setUseLlm(e.target.checked)}
                className="rounded border-slate-300"
              />
              Enable Groq LLM fallback when deterministic rules are unsure
            </label>
            <Button
              variant="secondary"
              loading={classifyMutation.isPending}
              disabled={!merchantName.trim() && !description.trim()}
              onClick={() => classifyMutation.mutate()}
            >
              Classify Preview
            </Button>
          </div>

          {previewResult ? (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">{previewResult.category}</span>
                  {previewResult.subcategory ? (
                    <Badge tone="indigo">{previewResult.subcategory}</Badge>
                  ) : null}
                  {previewResult.meal_context ? (
                    <Badge tone="amber">{previewResult.meal_context}</Badge>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone="emerald">
                    {Math.round(Number(previewResult.confidence) * 100)}% confidence
                  </Badge>
                  <Badge tone="neutral">{previewResult.provenance}</Badge>
                  {previewResult.llm_used ? <Badge tone="indigo">Groq LLM</Badge> : null}
                </div>
              </div>
              <p className="mt-2 text-slate-600">
                Rule: <span className="font-mono">{previewResult.matched_rule ?? "none"}</span> ·
                Canonical Merchant:{" "}
                <span className="font-medium text-slate-900">
                  {previewResult.canonical_merchant_name ?? "—"}
                </span>
              </p>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Tags className="h-4 w-4 text-emerald-600" />
            Canonical Category Taxonomy ({categories.length})
          </CardTitle>
          <CardDescription>
            Standard FinSight spending, income, and settlement categories used across ledger
            entries and AI tool analytics.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {taxonomyQuery.isLoading ? (
            <LoadingSkeleton className="h-48 w-full" />
          ) : taxonomyQuery.isError ? (
            <ErrorAlert
              message={
                taxonomyQuery.error instanceof ApiClientError
                  ? taxonomyQuery.error.message
                  : "Failed to load categories."
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map((cat) => (
                <div
                  key={cat.name}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                >
                  <p className="text-sm font-semibold text-slate-900">{cat.name}</p>
                  <p className="mt-1 text-xs text-slate-500">{cat.description}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {cat.subcategories.map((sub) => (
                      <span
                        key={sub}
                        className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-700"
                      >
                        {sub}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

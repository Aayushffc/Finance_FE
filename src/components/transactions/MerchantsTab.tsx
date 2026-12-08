"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GitMerge, Plus, Search, Sparkles, Store, Tag } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { EmptyState, ErrorAlert, LoadingSkeleton } from "@/components/ui/state-views";
import {
  ApiClientError,
  addMerchantAlias,
  createMerchant,
  listCategoryTaxonomy,
  listMerchants,
  mergeMerchants,
  resolveMerchantText,
  updateMerchant,
} from "@/lib/api";
import type { MerchantItem, MerchantResolutionResponse } from "@/types/api";

export function MerchantsTab() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [banner, setBanner] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  // Create merchant state
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [newAliases, setNewAliases] = useState("");

  // Resolve tester state
  const [rawTestText, setRawTestText] = useState("");
  const [resolveResult, setResolveResult] = useState<MerchantResolutionResponse | null>(null);

  // Row alias / category / merge states
  const [aliasDrafts, setAliasDrafts] = useState<Record<string, string>>({});
  const [editingMerchant, setEditingMerchant] = useState<MerchantItem | null>(null);
  const [editCategory, setEditCategory] = useState("");
  const [editSubcategory, setEditSubcategory] = useState("");
  const [mergeTargetBySource, setMergeTargetBySource] = useState<Record<string, string>>({});

  const taxonomyQuery = useQuery({
    queryKey: ["categories-taxonomy"],
    queryFn: () => listCategoryTaxonomy(),
  });

  const merchantsQuery = useQuery({
    queryKey: ["merchants", search, categoryFilter],
    queryFn: () =>
      listMerchants({
        search: search.trim() || undefined,
        category: categoryFilter || undefined,
        limit: 100,
      }),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      createMerchant({
        canonical_name: newName.trim(),
        default_category: newCategory || null,
        aliases: newAliases
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      }),
    onSuccess: (created) => {
      setNewName("");
      setNewCategory("");
      setNewAliases("");
      setBanner({ tone: "ok", text: `Created canonical merchant "${created.canonical_name}".` });
      void queryClient.invalidateQueries({ queryKey: ["merchants"] });
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Failed to create merchant.",
      });
    },
  });

  const resolveMutation = useMutation({
    mutationFn: () =>
      resolveMerchantText({
        raw_merchant_name: rawTestText.trim() || undefined,
        description: rawTestText.trim() || undefined,
        auto_create: false,
      }),
    onSuccess: (res) => {
      setResolveResult(res);
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Merchant resolution failed.",
      });
    },
  });

  const addAliasMutation = useMutation({
    mutationFn: ({ merchantId, pattern }: { merchantId: string; pattern: string }) =>
      addMerchantAlias(merchantId, pattern),
    onSuccess: (_, vars) => {
      setAliasDrafts((prev) => ({ ...prev, [vars.merchantId]: "" }));
      setBanner({ tone: "ok", text: `Added alias "${vars.pattern}".` });
      void queryClient.invalidateQueries({ queryKey: ["merchants"] });
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Failed to add alias.",
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      updateMerchant(editingMerchant!.id, {
        default_category: editCategory || null,
        default_subcategory: editSubcategory.trim() || null,
        is_user_confirmed: true,
      }),
    onSuccess: (updated) => {
      setEditingMerchant(null);
      setBanner({
        tone: "ok",
        text: `Updated default category for "${updated.canonical_name}".`,
      });
      void queryClient.invalidateQueries({ queryKey: ["merchants"] });
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Failed to update merchant.",
      });
    },
  });

  const mergeMutation = useMutation({
    mutationFn: ({ sourceId, targetId }: { sourceId: string; targetId: string }) =>
      mergeMerchants(targetId, sourceId),
    onSuccess: (merged) => {
      setBanner({
        tone: "ok",
        text: `Merged duplicate merchant into "${merged.canonical_name}".`,
      });
      void queryClient.invalidateQueries({ queryKey: ["merchants"] });
      void queryClient.invalidateQueries({ queryKey: ["transactions"] });
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Merchant merge failed.",
      });
    },
  });

  const categories = taxonomyQuery.data?.categories ?? [];
  const merchants = merchantsQuery.data?.items ?? [];

  return (
    <div className="space-y-6">
      {banner ? (
        banner.tone === "err" ? (
          <ErrorAlert message={banner.text} />
        ) : (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
            {banner.text}
          </div>
        )
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Merchant Resolution Sandbox */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              Test Merchant Resolution
            </CardTitle>
            <CardDescription>
              Preview how noisy UPI strings, card descriptors, or email text map to a canonical
              merchant without modifying ledger data.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-2">
              <Input
                placeholder="e.g. UPI/DR/42891/SWIGGY@OKAXIS"
                value={rawTestText}
                onChange={(e) => setRawTestText(e.target.value)}
              />
              <Button
                variant="secondary"
                loading={resolveMutation.isPending}
                disabled={!rawTestText.trim()}
                onClick={() => resolveMutation.mutate()}
              >
                Resolve
              </Button>
            </div>
            {resolveResult ? (
              <div className="space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">
                    {resolveResult.canonical_name || resolveResult.cleaned_name || "Unmatched"}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Badge tone="indigo">{resolveResult.match_source}</Badge>
                    <Badge tone="emerald">
                      {Math.round(Number(resolveResult.confidence) * 100)}% conf
                    </Badge>
                  </div>
                </div>
                <p className="text-slate-600">
                  Key: <span className="font-mono">{resolveResult.normalized_key ?? "—"}</span> ·
                  Suggested category:{" "}
                  <span className="font-medium text-slate-900">
                    {resolveResult.suggested_category ?? "None"}
                  </span>
                </p>
              </div>
            ) : null}
          </CardContent>
        </Card>

        {/* Create Canonical Merchant */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plus className="h-4 w-4 text-emerald-600" />
              Create Canonical Merchant
            </CardTitle>
            <CardDescription>
              Define a canonical merchant with default category and raw alias patterns.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="m-name">Canonical Name</Label>
                <Input
                  id="m-name"
                  placeholder="Swiggy"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="m-cat">Default Category</Label>
                <Select
                  id="m-cat"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                >
                  <option value="">Auto / Unassigned</option>
                  {categories.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="flex gap-2">
              <Input
                placeholder="Comma-separated aliases (e.g. BUNDL TECHNOLOGIES, SWIGGY UPI)"
                value={newAliases}
                onChange={(e) => setNewAliases(e.target.value)}
              />
              <Button
                loading={createMutation.isPending}
                disabled={!newName.trim()}
                onClick={() => createMutation.mutate()}
              >
                Create
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Merchant Directory & Aliases */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Canonical Merchants ({merchantsQuery.data?.total ?? 0})</CardTitle>
              <CardDescription>
                Manage learned merchant aliases, default category overrides, and duplicate merges.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-slate-400" />
                <Input
                  className="w-52 pl-8"
                  placeholder="Search merchant or alias..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <Select
                className="w-44"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {editingMerchant ? (
            <div className="mb-4 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 text-xs">
              <p className="font-semibold text-slate-900">
                Edit category mapping for {editingMerchant.canonical_name}
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <Select value={editCategory} onChange={(e) => setEditCategory(e.target.value)}>
                  <option value="">Uncategorized</option>
                  {categories.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </Select>
                <Input
                  placeholder="Subcategory (optional)"
                  value={editSubcategory}
                  onChange={(e) => setEditSubcategory(e.target.value)}
                />
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    loading={updateMutation.isPending}
                    onClick={() => updateMutation.mutate()}
                  >
                    Save
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setEditingMerchant(null)}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            </div>
          ) : null}

          {merchantsQuery.isLoading ? (
            <LoadingSkeleton className="h-44 w-full" />
          ) : merchantsQuery.isError ? (
            <ErrorAlert
              message={
                merchantsQuery.error instanceof ApiClientError
                  ? merchantsQuery.error.message
                  : "Unable to load merchants."
              }
            />
          ) : merchants.length === 0 ? (
            <EmptyState
              icon={<Store className="h-5 w-5" />}
              title="No canonical merchants yet"
              description="Merchants are created automatically when transactions are resolved, or you can create one above."
            />
          ) : (
            <div className="space-y-3">
              {merchants.map((merchant) => {
                const aliasDraft = aliasDrafts[merchant.id] ?? "";
                const targetId = mergeTargetBySource[merchant.id] ?? "";
                return (
                  <div
                    key={merchant.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 text-xs"
                  >
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">
                            {merchant.canonical_name}
                          </span>
                          <Badge tone={merchant.is_user_confirmed ? "emerald" : "neutral"}>
                            {merchant.is_user_confirmed ? "Confirmed" : "Auto-learned"}
                          </Badge>
                          {merchant.default_category ? (
                            <Badge tone="indigo">
                              <Tag className="h-3 w-3" />
                              {merchant.default_category}
                              {merchant.default_subcategory ? ` / ${merchant.default_subcategory}` : ""}
                            </Badge>
                          ) : null}
                          <span className="text-[11px] text-slate-500">
                            {merchant.transaction_count} txns
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {merchant.aliases.length === 0 ? (
                            <span className="text-[11px] text-slate-400">No aliases yet</span>
                          ) : (
                            merchant.aliases.map((alias) => (
                              <span
                                key={alias.id}
                                className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] text-slate-700"
                              >
                                {alias.raw_pattern} ({alias.match_count})
                              </span>
                            ))
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditingMerchant(merchant);
                            setEditCategory(merchant.default_category ?? "");
                            setEditSubcategory(merchant.default_subcategory ?? "");
                          }}
                        >
                          Edit Category
                        </Button>
                        <div className="flex items-center gap-1">
                          <Input
                            className="h-8 w-36 text-xs"
                            placeholder="Add alias..."
                            value={aliasDraft}
                            onChange={(e) =>
                              setAliasDrafts((prev) => ({
                                ...prev,
                                [merchant.id]: e.target.value,
                              }))
                            }
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={!aliasDraft.trim()}
                            loading={addAliasMutation.isPending}
                            onClick={() =>
                              addAliasMutation.mutate({
                                merchantId: merchant.id,
                                pattern: aliasDraft.trim(),
                              })
                            }
                          >
                            + Alias
                          </Button>
                        </div>

                        {merchants.length > 1 ? (
                          <div className="flex items-center gap-1">
                            <Select
                              className="h-8 w-36 text-xs"
                              value={targetId}
                              onChange={(e) =>
                                setMergeTargetBySource((prev) => ({
                                  ...prev,
                                  [merchant.id]: e.target.value,
                                }))
                              }
                            >
                              <option value="">Merge into...</option>
                              {merchants
                                .filter((m) => m.id !== merchant.id)
                                .map((m) => (
                                  <option key={m.id} value={m.id}>
                                    {m.canonical_name}
                                  </option>
                                ))}
                            </Select>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={!targetId}
                              loading={mergeMutation.isPending}
                              onClick={() =>
                                mergeMutation.mutate({ sourceId: merchant.id, targetId })
                              }
                            >
                              <GitMerge className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

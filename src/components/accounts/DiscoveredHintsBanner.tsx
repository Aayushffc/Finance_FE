"use client";

import { useEffect, useState } from "react";
import { Sparkles, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency } from "@/lib/utils";
import type { DiscoveredAccountHint } from "@/types/api";

interface DiscoveredHintsBannerProps {
  userId?: string;
  hints: DiscoveredAccountHint[];
  onAddBank: (hint: DiscoveredAccountHint) => void;
  onAddCard: (hint: DiscoveredAccountHint) => void;
}

export function DiscoveredHintsBanner({
  userId,
  hints,
  onAddBank,
  onAddCard,
}: DiscoveredHintsBannerProps) {
  const storageKey = `finsight:dismissed-hints:${userId ?? "anon"}`;
  const [dismissed, setDismissed] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setDismissed(parsed.filter((v): v is string => typeof v === "string"));
        }
      }
    } catch {
      // Ignore storage errors in private browsing.
    }
  }, [storageKey]);

  const saveDismissed = (next: string[]) => {
    setDismissed(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Ignore storage errors.
    }
  };

  const dismissHint = (digits: string) => {
    if (!dismissed.includes(digits)) {
      saveDismissed([...dismissed, digits]);
    }
  };

  const visibleHints = hints.filter((h) => !dismissed.includes(h.account_hint));
  const hiddenCount = hints.length - visibleHints.length;

  if (hints.length === 0) return null;

  return (
    <Card className="border-indigo-200 bg-gradient-to-br from-indigo-50/50 to-white">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-600" />
            Detected from Your Synced Emails ({visibleHints.length} unlinked)
          </CardTitle>
          <CardDescription>
            Found in your Gmail alerts. Confirm real bank accounts or credit cards, or dismiss
            unrelated emails with ×.
          </CardDescription>
        </div>
        {hiddenCount > 0 ? (
          <button
            type="button"
            onClick={() => saveDismissed([])}
            className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50"
          >
            Show {hiddenCount} dismissed
          </button>
        ) : null}
      </CardHeader>
      {visibleHints.length > 0 ? (
        <CardContent>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {visibleHints.map((hint) => {
              const isCard = hint.suggested_account_type === "credit_card";
              return (
                <div
                  key={hint.account_hint}
                  className="flex flex-col justify-between rounded-xl border border-indigo-200/80 bg-white p-4 text-xs shadow-2xs"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {hint.suggested_name}
                      </span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Badge tone={isCard ? "rose" : "emerald"}>
                          {isCard ? "Credit Card" : "Bank"}
                        </Badge>
                        <button
                          type="button"
                          onClick={() => dismissHint(hint.account_hint)}
                          aria-label={`Dismiss ${hint.suggested_name}`}
                          title="Dismiss this suggestion"
                          className="cursor-pointer rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {hint.record_count} alert{hint.record_count === 1 ? "" : "s"} · ending in{" "}
                      <span className="font-mono font-semibold text-slate-700">
                        {hint.account_hint}
                      </span>
                    </p>
                    {hint.latest_available_balance ? (
                      <p className="text-[11px] text-emerald-700">
                        Latest detected balance:{" "}
                        <span className="font-semibold">
                          {formatCurrency(hint.latest_available_balance, hint.suggested_currency)}
                        </span>
                      </p>
                    ) : null}
                    {hint.sample_subjects[0] ? (
                      <p
                        className="line-clamp-1 rounded bg-slate-50 px-2 py-1 text-[11px] text-slate-500"
                        title={hint.sample_subjects[0]}
                      >
                        “{hint.sample_subjects[0]}”
                      </p>
                    ) : null}
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <Button
                      size="sm"
                      variant={isCard ? "secondary" : "primary"}
                      className="flex-1"
                      onClick={() => (isCard ? onAddCard(hint) : onAddBank(hint))}
                    >
                      {isCard ? "Add Credit Card" : "Add Bank Account"}
                    </Button>
                    <button
                      type="button"
                      onClick={() => (isCard ? onAddBank(hint) : onAddCard(hint))}
                      className="cursor-pointer px-1.5 text-[11px] font-medium text-slate-500 transition hover:text-slate-900"
                    >
                      {isCard ? "Bank?" : "Card?"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      ) : null}
    </Card>
  );
}

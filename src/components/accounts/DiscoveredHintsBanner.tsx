"use client";

import { Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency } from "@/lib/utils";
import type { DiscoveredAccountHint } from "@/types/api";

interface DiscoveredHintsBannerProps {
  hints: DiscoveredAccountHint[];
  onAddBank: (hint: DiscoveredAccountHint) => void;
  onAddCard: (hint: DiscoveredAccountHint) => void;
}

export function DiscoveredHintsBanner({
  hints,
  onAddBank,
  onAddCard,
}: DiscoveredHintsBannerProps) {
  if (hints.length === 0) return null;

  return (
    <Card className="border-indigo-200 bg-gradient-to-br from-indigo-50/50 to-white">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-indigo-600" />
          Detected from Your Synced Emails ({hints.length} unlinked)
        </CardTitle>
        <CardDescription>
          Found directly in your Gmail transaction alerts. Add them in 1 click so incoming alerts
          auto-link cleanly.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {hints.map((hint) => (
            <div
              key={hint.account_hint}
              className="flex flex-col justify-between rounded-xl border border-indigo-200/80 bg-white p-4 text-xs shadow-2xs"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    {hint.suggested_name}
                  </span>
                  <Badge tone={hint.suggested_account_type === "credit_card" ? "rose" : "emerald"}>
                    {hint.suggested_account_type === "credit_card" ? "Credit Card" : "Bank"}
                  </Badge>
                </div>
                <p className="text-[11px] text-slate-500">
                  {hint.record_count} alert{hint.record_count === 1 ? "" : "s"} · ending in{" "}
                  <span className="font-mono font-semibold text-slate-700">{hint.account_hint}</span>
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
                  <p className="line-clamp-1 rounded bg-slate-50 px-2 py-1 text-[11px] text-slate-500">
                    “{hint.sample_subjects[0]}”
                  </p>
                ) : null}
              </div>

              <div className="mt-3 flex gap-2 border-t border-slate-100 pt-3">
                <Button
                  size="sm"
                  variant={hint.suggested_account_type === "credit_card" ? "outline" : "primary"}
                  className="flex-1"
                  onClick={() => onAddBank(hint)}
                >
                  Add Bank
                </Button>
                <Button
                  size="sm"
                  variant={hint.suggested_account_type === "credit_card" ? "secondary" : "outline"}
                  className="flex-1"
                  onClick={() => onAddCard(hint)}
                >
                  Add Card
                </Button>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

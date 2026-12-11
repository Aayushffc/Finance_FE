"use client";

import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Activity, CheckCircle2, Database, Server, ShieldAlert } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/providers/AppProviders";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { ErrorAlert } from "@/components/ui/state-views";
import { ApiClientError, fetchDbHealth, fetchHealth, getAIMetrics, updateMe } from "@/lib/api";

const profileSchema = z.object({
  full_name: z.string().max(150).optional(),
  default_currency: z.enum(["INR", "USD", "EUR", "GBP"]),
  timezone: z.string().min(2),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

export default function SettingsPage() {
  const { user, refreshUser } = useAuth();
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      full_name: user?.full_name ?? "",
      default_currency: (user?.default_currency as "INR" | "USD" | "EUR" | "GBP") ?? "INR",
      timezone: user?.timezone ?? "Asia/Kolkata",
    },
  });

  useEffect(() => {
    if (user) {
      form.reset({
        full_name: user.full_name ?? "",
        default_currency: (user.default_currency as "INR" | "USD" | "EUR" | "GBP") ?? "INR",
        timezone: user.timezone,
      });
    }
  }, [user, form]);

  const updateMutation = useMutation({
    mutationFn: (values: ProfileFormValues) =>
      updateMe({
        full_name: values.full_name?.trim() || null,
        default_currency: values.default_currency,
        timezone: values.timezone,
      }),
    onSuccess: async () => {
      setErrorMsg(null);
      await refreshUser();
      setSavedBanner("Profile preferences saved cleanly.");
    },
    onError: (err) => {
      setSavedBanner(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : "Failed to save profile.");
    },
  });

  const healthQuery = useQuery({ queryKey: ["health"], queryFn: fetchHealth });
  const dbQuery = useQuery({ queryKey: ["health-db"], queryFn: fetchDbHealth });
  const metricsQuery = useQuery({ queryKey: ["ai-metrics"], queryFn: getAIMetrics });

  return (
    <AppShell
      title="Settings &amp; Diagnostics"
      subtitle="Manage user preferences, currency/timezone defaults, and live AI backend health."
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Profile Preferences</CardTitle>
            <CardDescription>
              Used as defaults across dashboard summaries, charts, and ledger reporting.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {savedBanner ? (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                {savedBanner}
              </div>
            ) : null}
            {errorMsg ? <ErrorAlert message={errorMsg} /> : null}

            <form
              onSubmit={form.handleSubmit((vals) => updateMutation.mutate(vals))}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <Label>Account Email</Label>
                <Input value={user?.email ?? ""} disabled />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="full-name">Full Name</Label>
                <Input id="full-name" {...form.register("full_name")} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="pref-currency">Default Currency</Label>
                  <Select id="pref-currency" {...form.register("default_currency")}>
                    <option value="INR">INR</option>
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                    <option value="GBP">GBP</option>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pref-tz">Timezone</Label>
                  <Select id="pref-tz" {...form.register("timezone")}>
                    <option value="Asia/Kolkata">Asia/Kolkata</option>
                    <option value="UTC">UTC</option>
                    <option value="America/New_York">America/New_York</option>
                    <option value="Europe/London">Europe/London</option>
                  </Select>
                </div>
              </div>

              <Button type="submit" loading={updateMutation.isPending}>
                Save Preferences
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>System Health &amp; AI Observability</CardTitle>
            <CardDescription>
              Live FastAPI readiness, Neon PostgreSQL status, and Batch 9 guardrail counters.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <Server className="h-3.5 w-3.5 text-slate-400" />
                    API Service
                  </span>
                  <Badge tone={healthQuery.data?.status === "ok" ? "emerald" : "amber"}>
                    {healthQuery.data?.status ?? "..."}
                  </Badge>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  v{healthQuery.data?.version ?? "—"}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <Database className="h-3.5 w-3.5 text-slate-400" />
                    PostgreSQL
                  </span>
                  <Badge tone={dbQuery.data?.database === "connected" ? "emerald" : "rose"}>
                    {dbQuery.data?.database ?? "..."}
                  </Badge>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">pgvector + SQL Ledger</p>
              </div>
            </div>

            {metricsQuery.data ? (
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <Activity className="h-3.5 w-3.5 text-indigo-600" />
                    AI Activity on This Server
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {metricsQuery.data.total_agent_runs > 0
                      ? `Avg ${metricsQuery.data.mean_latency_ms} ms`
                      : "No completed runs yet"}
                  </span>
                </div>
                <p className="mb-3 text-[11px] text-slate-500">
                  These are in-memory totals for requests handled by this API process across all users. They reset on restart and each API worker has separate counters.
                </p>
                <dl className="grid grid-cols-3 gap-3 text-xs">
                  <div>
                    <dt className="text-[11px] text-slate-400">Agent Runs</dt>
                    <dd className="font-semibold text-slate-900">
                      {metricsQuery.data.total_agent_runs}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-400">Tool Calls</dt>
                    <dd className="font-semibold text-slate-900">
                      {metricsQuery.data.total_tool_calls}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                      <ShieldAlert className="h-3 w-3 text-amber-500" />
                      Blocked Inputs
                    </dt>
                    <dd className="font-semibold text-slate-900">
                      {metricsQuery.data.prompt_injections_blocked}
                    </dd>
                  </div>
                </dl>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}

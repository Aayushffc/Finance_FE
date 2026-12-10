"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FileSpreadsheet,
  GitCompareArrows,
  Landmark,
  Mail,
  Scale,
  UploadCloud,
  X,
} from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/providers/AppProviders";
import { GmailStatementsPanel } from "@/components/statements/GmailStatementsPanel";
import { StatementImportWizard } from "@/components/statements/StatementImportWizard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorAlert, LoadingSkeleton } from "@/components/ui/state-views";
import {
  ApiClientError,
  listAccounts,
  listEmailAttachments,
  listStatements,
  reconcileStatement,
  reconcileStatementLines,
} from "@/lib/api";
import { formatCurrency, formatDateOnly } from "@/lib/utils";
import type {
  StatementImportPreviewResponse,
  StatementItem,
  StatementLineInput,
  StatementReconcileLinesResponse,
} from "@/types/api";

type StatementsTab = "import" | "gmail" | "history";

function parseStatementLinesInput(rawText: string, defaultCurrency: string): StatementLineInput[] {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error("Paste JSON or CSV statement lines first.");
  }
  if (trimmed.startsWith("[")) {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) {
      throw new Error("JSON must be a non-empty array of statement line objects.");
    }
    return parsed as StatementLineInput[];
  }

  const rows = trimmed
    .split(/\r?\n/)
    .map((r) => r.trim())
    .filter((r) => r && !r.toLowerCase().startsWith("date,"));
  if (rows.length === 0) {
    throw new Error("No CSV rows found.");
  }

  return rows.map((row, idx) => {
    const parts = row.split(",").map((p) => p.trim());
    if (parts.length < 4) {
      throw new Error(
        `CSV line ${idx + 1} needs at least: YYYY-MM-DD,amount,debit|credit,merchant`,
      );
    }
    const [dateStr, amtStr, dirStr, merchant, ref] = parts;
    const direction = dirStr.toLowerCase() === "credit" ? "credit" : "debit";
    return {
      external_ref: ref || `stmt-line-${dateStr}-${idx + 1}`,
      amount: Number(amtStr),
      currency: defaultCurrency,
      direction,
      occurred_at: new Date(`${dateStr}T12:00:00Z`).toISOString(),
      merchant_name: merchant || null,
      description: merchant || "Statement line",
      reference_number: ref || null,
    };
  });
}

function statusTone(status: string): "emerald" | "indigo" | "amber" | "rose" | "neutral" {
  switch (status) {
    case "completed":
      return "emerald";
    case "processing":
      return "indigo";
    case "uploaded":
    case "partial_success":
      return "amber";
    case "failed":
      return "rose";
    default:
      return "neutral";
  }
}

export default function StatementsPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const currency = user?.default_currency ?? "INR";

  const [activeTab, setActiveTab] = useState<StatementsTab>("import");
  const [banner, setBanner] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [stmtOffset, setStmtOffset] = useState(0);
  const stmtLimit = 15;
  const [externalPreview, setExternalPreview] = useState<{
    preview: StatementImportPreviewResponse;
    password?: string;
  } | null>(null);

  const [selectedStmt, setSelectedStmt] = useState<StatementItem | null>(null);
  const [showManualMatcher, setShowManualMatcher] = useState(false);
  const [linesInput, setLinesInput] = useState("");
  const [createMissing, setCreateMissing] = useState(false);
  const [lineReconcileResult, setLineReconcileResult] =
    useState<StatementReconcileLinesResponse | null>(null);

  const accountsQuery = useQuery({
    queryKey: ["accounts-list", user?.id],
    queryFn: () => listAccounts({ active_only: false }),
  });

  const statementsQuery = useQuery({
    queryKey: ["statements-list", user?.id, stmtOffset],
    queryFn: () => listStatements({ limit: stmtLimit, offset: stmtOffset }),
  });

  const attachmentsCountQuery = useQuery({
    queryKey: ["email-attachments-count", user?.id],
    queryFn: () => listEmailAttachments({ limit: 1, offset: 0 }),
  });

  const reconcileQuery = useQuery({
    queryKey: ["statement-reconcile", selectedStmt?.id],
    queryFn: () => reconcileStatement(selectedStmt!.id),
    enabled: Boolean(selectedStmt?.id),
  });

  const reconcileLinesMutation = useMutation({
    mutationFn: async () => {
      if (!selectedStmt) {
        throw new Error("Select a statement first.");
      }
      const parsedLines = parseStatementLinesInput(linesInput, currency);
      return reconcileStatementLines(selectedStmt.id, parsedLines, createMissing);
    },
    onSuccess: (res) => {
      setLineReconcileResult(res);
      setBanner({
        tone: "ok",
        text: `Line reconciliation processed ${res.total_lines} lines: ${res.matched_auto} auto-matched, ${res.suggested} suggested, ${res.created_transactions} created.`,
      });
      void queryClient.invalidateQueries({ queryKey: ["statement-reconcile"] });
      void queryClient.invalidateQueries({ queryKey: ["transactions"] });
      void queryClient.invalidateQueries({ queryKey: ["match-review-queue"] });
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text:
          err instanceof ApiClientError || err instanceof Error
            ? err.message
            : "Line reconciliation failed.",
      });
    },
  });

  const accounts = accountsQuery.data?.items ?? [];
  const statements = statementsQuery.data?.items ?? [];
  const totalStatements = statementsQuery.data?.total ?? 0;
  const totalGmailAttachments = attachmentsCountQuery.data?.total ?? 0;
  const balanceRec = reconcileQuery.data;

  const tabs: Array<{ id: StatementsTab; label: string; count?: number; icon: typeof UploadCloud }> =
    [
      { id: "import", label: "Upload CSV / PDF", icon: UploadCloud },
      { id: "gmail", label: "Gmail Statement PDFs", count: totalGmailAttachments, icon: Mail },
      { id: "history", label: "Imported Statements", count: totalStatements, icon: Landmark },
    ];

  return (
    <AppShell
      title="Statements"
      subtitle="Upload bank or credit card CSV/PDF statements as your primary source of truth — auto-detect accounts, verify balances, and merge Gmail alerts."
      actions={
        <div className="flex gap-2">
          <Link href="/transactions">
            <Button variant="outline" size="sm">
              View Ledger
            </Button>
          </Link>
          <Link href="/accounts">
            <Button variant="outline" size="sm">
              Accounts
            </Button>
          </Link>
        </div>
      }
    >
      <div className="space-y-6">
        {banner ? (
          banner.tone === "err" ? (
            <ErrorAlert message={banner.text} />
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
              <span>{banner.text}</span>
              <button
                onClick={() => setBanner(null)}
                className="cursor-pointer text-emerald-700 hover:text-emerald-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )
        ) : null}

        {/* Clean 3-Tab Switcher */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                  active
                    ? "bg-slate-900 text-white shadow-xs"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
                {tab.count !== undefined ? (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                      active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {tab.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Tab 1: Interactive Statement Import Wizard */}
        {activeTab === "import" ? (
          <StatementImportWizard
            userId={user?.id}
            accounts={accounts}
            defaultCurrency={currency}
            externalPreview={externalPreview}
            onClearExternalPreview={() => setExternalPreview(null)}
            onCommitted={(res) => {
              setSelectedStmt(res.statement);
              setActiveTab("history");
              setBanner({
                tone: "ok",
                text: `Imported "${res.statement.file_name}": ${res.created_transactions} created, ${res.matched_email_transactions} merged with Gmail, ${res.skipped_already_imported} skipped${res.account_created ? " · Created new account!" : ""}${res.rag_document_id ? ` · ${res.embedded_chunks} RAG chunks indexed` : ""}.`,
              });
            }}
          />
        ) : null}

        {/* Tab 2: Synced Gmail Statement PDFs */}
        {activeTab === "gmail" ? (
          <GmailStatementsPanel
            userId={user?.id}
            accounts={accounts}
            onPreviewLoaded={(preview, usedPwd) => {
              setExternalPreview({ preview, password: usedPwd });
              setActiveTab("import");
            }}
            onError={(msg) => setBanner({ tone: "err", text: msg })}
          />
        ) : null}

        {/* Tab 3: Imported Statements History & Balance Check */}
        {activeTab === "history" ? (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Landmark className="h-4 w-4 text-indigo-600" />
                  Imported Statements ({totalStatements})
                </CardTitle>
                <CardDescription>
                  Select any statement to verify opening/closing balances against posted ledger
                  transactions.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {statementsQuery.isLoading ? (
                  <LoadingSkeleton className="h-40 w-full" />
                ) : statements.length === 0 ? (
                  <EmptyState
                    icon={<FileSpreadsheet className="h-5 w-5" />}
                    title="No statements imported yet"
                    description="Switch to Upload CSV / PDF to import your first bank or credit card statement."
                    action={
                      <Button size="sm" onClick={() => setActiveTab("import")}>
                        Import Statement
                      </Button>
                    }
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                        <tr>
                          <th className="py-2.5 pr-4">File</th>
                          <th className="py-2.5 pr-4">Account</th>
                          <th className="py-2.5 pr-4">Period</th>
                          <th className="py-2.5 pr-4">Opening &rarr; Closing</th>
                          <th className="py-2.5 pr-4">Status</th>
                          <th className="py-2.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {statements.map((st) => {
                          const active = selectedStmt?.id === st.id;
                          return (
                            <tr
                              key={st.id}
                              className={active ? "bg-indigo-50/50" : "hover:bg-slate-50"}
                            >
                              <td className="py-2.5 pr-4 font-semibold text-slate-900">
                                <p>{st.file_name}</p>
                                <p className="font-mono text-[10px] font-normal text-slate-400">
                                  {st.file_hash.slice(0, 12)}…
                                </p>
                              </td>
                              <td className="py-2.5 pr-4 text-slate-600">
                                {st.account?.name ?? st.statement_type}
                              </td>
                              <td className="py-2.5 pr-4 text-slate-500">
                                {st.statement_period_start
                                  ? `${formatDateOnly(st.statement_period_start)} – ${formatDateOnly(st.statement_period_end)}`
                                  : "Unspecified"}
                              </td>
                              <td className="py-2.5 pr-4 tabular-nums text-slate-700">
                                {st.opening_balance !== null
                                  ? `${formatCurrency(st.opening_balance, st.account?.currency ?? currency)} → ${formatCurrency(st.closing_balance, st.account?.currency ?? currency)}`
                                  : st.closing_balance !== null
                                    ? formatCurrency(
                                        st.closing_balance,
                                        st.account?.currency ?? currency,
                                      )
                                    : "—"}
                              </td>
                              <td className="py-2.5 pr-4">
                                <Badge tone={statusTone(st.processing_status)}>
                                  {st.processing_status}
                                </Badge>
                              </td>
                              <td className="py-2.5 text-right">
                                <Button
                                  size="sm"
                                  variant={active ? "secondary" : "outline"}
                                  onClick={() => {
                                    setSelectedStmt(active ? null : st);
                                    setLineReconcileResult(null);
                                  }}
                                >
                                  <Scale className="h-3.5 w-3.5" />
                                  {active ? "Close" : "Check Balance"}
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>

                    {totalStatements > stmtLimit ? (
                      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                        <span className="tabular-nums">
                          Showing {stmtOffset + 1}&ndash;
                          {Math.min(stmtOffset + statements.length, totalStatements)} of{" "}
                          {totalStatements}
                        </span>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={stmtOffset === 0}
                            onClick={() => setStmtOffset((o) => Math.max(0, o - stmtLimit))}
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                            Previous
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={stmtOffset + statements.length >= totalStatements}
                            onClick={() => setStmtOffset((o) => o + stmtLimit)}
                          >
                            Next
                            <ChevronRight className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                )}
              </CardContent>
            </Card>

            {selectedStmt ? (
              <Card className="border-indigo-200">
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle>Balance Reconciliation — {selectedStmt.file_name}</CardTitle>
                      <CardDescription>
                        Compares statement totals against linked ledger transactions.
                      </CardDescription>
                    </div>
                    <div className="flex items-center gap-2">
                      {balanceRec ? (
                        <Badge tone={balanceRec.is_balanced ? "emerald" : "amber"}>
                          <CheckCircle2 className="h-3 w-3" />
                          {balanceRec.is_balanced ? "Balanced" : "Discrepancy detected"}
                        </Badge>
                      ) : null}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setShowManualMatcher((p) => !p)}
                      >
                        <GitCompareArrows className="h-3.5 w-3.5" />
                        Manual Line Match
                        {showManualMatcher ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4 text-xs">
                  {reconcileQuery.isLoading ? (
                    <LoadingSkeleton className="h-28 w-full" />
                  ) : balanceRec ? (
                    <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3 lg:grid-cols-6">
                      <div>
                        <dt className="text-slate-500">Opening</dt>
                        <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
                          {balanceRec.opening_balance !== null
                            ? formatCurrency(balanceRec.opening_balance, currency)
                            : "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Closing</dt>
                        <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
                          {balanceRec.closing_balance !== null
                            ? formatCurrency(balanceRec.closing_balance, currency)
                            : "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">
                          Debits ({balanceRec.ledger_transaction_count})
                        </dt>
                        <dd className="mt-0.5 font-semibold tabular-nums text-rose-600">
                          {formatCurrency(balanceRec.ledger_debits, currency)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Credits</dt>
                        <dd className="mt-0.5 font-semibold tabular-nums text-emerald-600">
                          {formatCurrency(balanceRec.ledger_credits, currency)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Computed Closing</dt>
                        <dd className="mt-0.5 font-bold tabular-nums text-slate-900">
                          {balanceRec.ledger_computed_closing !== null
                            ? formatCurrency(balanceRec.ledger_computed_closing, currency)
                            : "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Discrepancy</dt>
                        <dd
                          className={`mt-0.5 font-bold tabular-nums ${
                            Number(balanceRec.ledger_vs_closing_discrepancy ?? 0) === 0
                              ? "text-emerald-600"
                              : "text-amber-700"
                          }`}
                        >
                          {balanceRec.ledger_vs_closing_discrepancy !== null
                            ? formatCurrency(balanceRec.ledger_vs_closing_discrepancy, currency)
                            : "—"}
                        </dd>
                      </div>
                    </dl>
                  ) : null}

                  {showManualMatcher ? (
                    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                      <p className="font-semibold text-slate-800">
                        Manual CSV/JSON Line Match (`YYYY-MM-DD,amount,debit|credit,merchant,ref`)
                      </p>
                      <textarea
                        rows={4}
                        className="w-full rounded-xl border border-slate-200 bg-white p-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                        placeholder="2026-12-05,450.00,debit,Swiggy,UTR428910"
                        value={linesInput}
                        onChange={(e) => setLinesInput(e.target.value)}
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="flex cursor-pointer items-center gap-2 text-slate-700">
                          <input
                            type="checkbox"
                            checked={createMissing}
                            onChange={(e) => setCreateMissing(e.target.checked)}
                          />
                          Create missing ledger transactions for unmatched lines
                        </label>
                        <Button
                          size="sm"
                          loading={reconcileLinesMutation.isPending}
                          disabled={!linesInput.trim()}
                          onClick={() => reconcileLinesMutation.mutate()}
                        >
                          Run Line Matcher
                        </Button>
                      </div>
                      {lineReconcileResult ? (
                        <div className="rounded-lg border border-slate-200 bg-white p-3">
                          <p className="font-semibold text-slate-900">
                            Matched: {lineReconcileResult.matched_auto} · Suggested:{" "}
                            {lineReconcileResult.suggested} · Created:{" "}
                            {lineReconcileResult.created_transactions} · Unmatched:{" "}
                            {lineReconcileResult.unmatched}
                          </p>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ) : null}
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}

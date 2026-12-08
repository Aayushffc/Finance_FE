"use client";

import { useState, type ChangeEvent } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  FileSpreadsheet,
  GitCompareArrows,
  Landmark,
  Scale,
  UploadCloud,
  X,
} from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/providers/AppProviders";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { EmptyState, ErrorAlert, LoadingSkeleton } from "@/components/ui/state-views";
import {
  ApiClientError,
  listAccounts,
  listStatements,
  reconcileStatement,
  reconcileStatementLines,
  uploadStatement,
} from "@/lib/api";
import { formatCurrency, formatDateOnly } from "@/lib/utils";
import type {
  StatementItem,
  StatementLineInput,
  StatementReconcileLinesResponse,
  StatementType,
} from "@/types/api";

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = res.indexOf(",");
      resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
    };
    reader.onerror = () => reject(new Error("Failed to read file bytes."));
    reader.readAsDataURL(file);
  });
}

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

  // CSV lines: YYYY-MM-DD,amount,debit|credit,merchant,external_ref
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

  const [banner, setBanner] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  // Upload state
  const [accountId, setAccountId] = useState("");
  const [statementType, setStatementType] = useState<StatementType>("bank");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [openingBalance, setOpeningBalance] = useState("");
  const [closingBalance, setClosingBalance] = useState("");

  // Selected statement for reconciliation
  const [selectedStmt, setSelectedStmt] = useState<StatementItem | null>(null);
  const [linesInput, setLinesInput] = useState("");
  const [createMissing, setCreateMissing] = useState(false);
  const [lineReconcileResult, setLineReconcileResult] =
    useState<StatementReconcileLinesResponse | null>(null);

  const accountsQuery = useQuery({
    queryKey: ["accounts-list", user?.id],
    queryFn: () => listAccounts({ active_only: false }),
  });

  const statementsQuery = useQuery({
    queryKey: ["statements-list", user?.id],
    queryFn: () => listStatements({ limit: 50 }),
  });

  const reconcileQuery = useQuery({
    queryKey: ["statement-reconcile", selectedStmt?.id],
    queryFn: () => reconcileStatement(selectedStmt!.id),
    enabled: Boolean(selectedStmt?.id),
  });

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!selectedFile) {
        throw new Error("Choose a PDF or CSV statement file to upload.");
      }
      const targetAccountId = accountId || accounts[0]?.id || "";
      if (!targetAccountId) {
        throw new Error("Create or select an account first.");
      }
      const contentBase64 = await fileToBase64(selectedFile);
      return uploadStatement({
        account_id: targetAccountId,
        statement_type: statementType,
        file_name: selectedFile.name,
        content_base64: contentBase64,
        statement_period_start: periodStart || null,
        statement_period_end: periodEnd || null,
        opening_balance: openingBalance ? Number(openingBalance) : null,
        closing_balance: closingBalance ? Number(closingBalance) : null,
      });
    },
    onSuccess: (res) => {
      setSelectedFile(null);
      setSelectedStmt(res.statement);
      setLineReconcileResult(null);
      setBanner({
        tone: "ok",
        text: res.duplicate_detected
          ? `Duplicate SHA-256 detected — returned existing statement "${res.statement.file_name}".`
          : `Uploaded statement "${res.statement.file_name}" cleanly.`,
      });
      void queryClient.invalidateQueries({ queryKey: ["statements-list"] });
      void queryClient.invalidateQueries({ queryKey: ["statement-reconcile"] });
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text:
          err instanceof ApiClientError || err instanceof Error
            ? err.message
            : "Statement upload failed.",
      });
    },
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
  const balanceRec = reconcileQuery.data;

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    setSelectedFile(f);
  }

  return (
    <AppShell
      title="Statements & Reconciliation"
      subtitle="Upload bank or credit card statements with SHA-256 deduplication and verify ledger balance alignment."
      actions={
        <Link href="/review-queue">
          <Button variant="outline" size="sm">
            Open Review Queue
          </Button>
        </Link>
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

        {/* Upload Statement Card */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UploadCloud className="h-4 w-4 text-emerald-600" />
              Register / Upload Statement
            </CardTitle>
            <CardDescription>
              Hashes file bytes with SHA-256 to prevent duplicate statement processing, and records
              opening/closing balances for ledger reconciliation.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {accounts.length === 0 ? (
              <ErrorAlert
                title="Create an account first"
                message="You need at least one bank or credit card account before uploading statements."
                action={
                  <Link href="/accounts">
                    <Button size="sm">Go to Accounts</Button>
                  </Link>
                }
              />
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="space-y-1">
                    <Label htmlFor="st-acc">Account</Label>
                    <Select
                      id="st-acc"
                      value={accountId || accounts[0]?.id || ""}
                      onChange={(e) => setAccountId(e.target.value)}
                    >
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.account_type})
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="st-type">Statement Type</Label>
                    <Select
                      id="st-type"
                      value={statementType}
                      onChange={(e) => setStatementType(e.target.value as StatementType)}
                    >
                      <option value="bank">bank</option>
                      <option value="credit_card">credit_card</option>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="st-file">Statement File (PDF / CSV)</Label>
                    <Input id="st-file" type="file" accept=".pdf,.csv,.txt" onChange={handleFileChange} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="st-start">Period Start</Label>
                    <Input
                      id="st-start"
                      type="date"
                      value={periodStart}
                      onChange={(e) => setPeriodStart(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="st-end">Period End</Label>
                    <Input
                      id="st-end"
                      type="date"
                      value={periodEnd}
                      onChange={(e) => setPeriodEnd(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="st-open">Opening / Closing Balance</Label>
                    <div className="flex gap-1.5">
                      <Input
                        id="st-open"
                        type="number"
                        step="0.01"
                        placeholder="Opening"
                        value={openingBalance}
                        onChange={(e) => setOpeningBalance(e.target.value)}
                      />
                      <Input
                        type="number"
                        step="0.01"
                        placeholder="Closing"
                        value={closingBalance}
                        onChange={(e) => setClosingBalance(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                <Button
                  size="sm"
                  loading={uploadMutation.isPending}
                  disabled={!selectedFile}
                  onClick={() => uploadMutation.mutate()}
                >
                  <UploadCloud className="h-4 w-4" />
                  Upload &amp; Deduplicate
                </Button>
              </>
            )}
          </CardContent>
        </Card>

        {/* Uploaded Statements List */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Landmark className="h-4 w-4 text-indigo-600" />
              Uploaded Statements ({statementsQuery.data?.total ?? 0})
            </CardTitle>
            <CardDescription>
              Select any statement to inspect balance discrepancies or match extracted lines against
              the canonical ledger.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {statementsQuery.isLoading ? (
              <LoadingSkeleton className="h-40 w-full" />
            ) : statements.length === 0 ? (
              <EmptyState
                icon={<FileSpreadsheet className="h-5 w-5" />}
                title="No statements uploaded yet"
                description="Upload a PDF or CSV statement above to begin balance and line-level reconciliation."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                    <tr>
                      <th className="py-2.5 pr-4">File</th>
                      <th className="py-2.5 pr-4">Account</th>
                      <th className="py-2.5 pr-4">Period</th>
                      <th className="py-2.5 pr-4">Balances</th>
                      <th className="py-2.5 pr-4">SHA-256</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {statements.map((st) => {
                      const active = selectedStmt?.id === st.id;
                      return (
                        <tr key={st.id} className={active ? "bg-indigo-50/50" : "hover:bg-slate-50"}>
                          <td className="py-2.5 pr-4 font-semibold text-slate-900">
                            {st.file_name}
                          </td>
                          <td className="py-2.5 pr-4 text-slate-600">
                            {st.account?.name ?? st.statement_type}
                          </td>
                          <td className="py-2.5 pr-4 text-slate-500">
                            {st.statement_period_start
                              ? `${formatDateOnly(st.statement_period_start)} – ${formatDateOnly(st.statement_period_end)}`
                              : "Unspecified"}
                          </td>
                          <td className="py-2.5 pr-4 text-slate-700">
                            {st.opening_balance !== null
                              ? `${formatCurrency(st.opening_balance, st.account?.currency ?? currency)} → ${formatCurrency(st.closing_balance, st.account?.currency ?? currency)}`
                              : "—"}
                          </td>
                          <td className="py-2.5 pr-4 font-mono text-slate-500">
                            {st.file_hash.slice(0, 12)}…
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
                              {active ? "Close" : "Reconcile"}
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Selected Statement Reconciliation Workspace */}
        {selectedStmt ? (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Balance Verification */}
            <Card className="border-indigo-200">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>Balance Reconciliation</CardTitle>
                    <CardDescription>{selectedStmt.file_name}</CardDescription>
                  </div>
                  {balanceRec ? (
                    <Badge tone={balanceRec.is_balanced ? "emerald" : "amber"}>
                      <CheckCircle2 className="h-3 w-3" />
                      {balanceRec.is_balanced ? "Balanced" : "Discrepancy detected"}
                    </Badge>
                  ) : null}
                </div>
              </CardHeader>
              <CardContent className="text-xs">
                {reconcileQuery.isLoading ? (
                  <LoadingSkeleton className="h-36 w-full" />
                ) : balanceRec ? (
                  <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div>
                      <dt className="text-slate-500">Opening Balance</dt>
                      <dd className="mt-0.5 font-semibold text-slate-900">
                        {balanceRec.opening_balance !== null
                          ? formatCurrency(balanceRec.opening_balance, currency)
                          : "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Closing Balance</dt>
                      <dd className="mt-0.5 font-semibold text-slate-900">
                        {balanceRec.closing_balance !== null
                          ? formatCurrency(balanceRec.closing_balance, currency)
                          : "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Ledger Debits ({balanceRec.ledger_transaction_count} txns)</dt>
                      <dd className="mt-0.5 font-semibold text-rose-600">
                        {formatCurrency(balanceRec.ledger_debits, currency)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Ledger Credits</dt>
                      <dd className="mt-0.5 font-semibold text-emerald-600">
                        {formatCurrency(balanceRec.ledger_credits, currency)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Computed Closing</dt>
                      <dd className="mt-0.5 font-bold text-slate-900">
                        {balanceRec.ledger_computed_closing !== null
                          ? formatCurrency(balanceRec.ledger_computed_closing, currency)
                          : "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Closing Discrepancy</dt>
                      <dd
                        className={`mt-0.5 font-bold ${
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
              </CardContent>
            </Card>

            {/* Statement Line Matcher */}
            <Card className="border-emerald-200">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <GitCompareArrows className="h-4 w-4 text-emerald-600" />
                      Reconcile Statement Lines
                    </CardTitle>
                    <CardDescription>
                      Paste CSV (`YYYY-MM-DD,amount,debit|credit,merchant,ref`) or JSON lines to match
                      against ledger entries.
                    </CardDescription>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setLinesInput(
                        "2026-12-05,450.00,debit,Swiggy,UTR428910\n2026-12-06,2500.00,credit,Acme Refund,REF991",
                      )
                    }
                  >
                    Load Example
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <textarea
                  rows={5}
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
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="font-semibold text-slate-900">
                      Matched: {lineReconcileResult.matched_auto} · Suggested:{" "}
                      {lineReconcileResult.suggested} · Created:{" "}
                      {lineReconcileResult.created_transactions} · Unmatched:{" "}
                      {lineReconcileResult.unmatched}
                    </p>
                    <ul className="space-y-1">
                      {lineReconcileResult.line_outcomes.map((out) => (
                        <li
                          key={out.external_ref}
                          className="flex items-center justify-between rounded bg-white px-2.5 py-1.5"
                        >
                          <span className="font-mono text-slate-700">{out.external_ref}</span>
                          <Badge
                            tone={
                              out.outcome === "matched_auto" || out.outcome === "created"
                                ? "emerald"
                                : out.outcome === "suggested"
                                  ? "indigo"
                                  : "amber"
                            }
                          >
                            {out.outcome}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}

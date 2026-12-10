"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  FileSpreadsheet,
  KeyRound,
  Landmark,
  Loader2,
  Lock,
  Search,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dropdown, type DropdownOption } from "@/components/ui/dropdown";
import { Input, Label } from "@/components/ui/input";
import { ErrorAlert } from "@/components/ui/state-views";
import { ApiClientError } from "@/lib/api";
import {
  clearStatementDraft,
  loadDraftFileBase64,
  loadStatementDraft,
  saveDraftFileBase64,
  saveStatementDraft,
} from "@/lib/statementDraftStore";
import {
  commitStatementImport,
  getStatementImportJobStatus,
  previewAttachmentStatementImport,
  previewStatementImport,
  queueStatementCommitJob,
  queueStatementPreviewJob,
} from "@/lib/statementImportApi";
import { formatCurrency, formatDateOnly } from "@/lib/utils";
import type {
  AccountType,
  FinancialAccountItem,
  StatementImportCommitRequest,
  StatementImportCommitResponse,
  StatementImportPreviewResponse,
  StatementPreviewLine,
} from "@/types/api";

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = res.indexOf(",");
      resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
    };
    reader.onerror = () => reject(new Error("Failed to read statement file."));
    reader.readAsDataURL(file);
  });
}

interface StatementImportWizardProps {
  userId?: string;
  accounts: FinancialAccountItem[];
  defaultCurrency: string;
  externalPreview?: { preview: StatementImportPreviewResponse; password?: string } | null;
  onClearExternalPreview?: () => void;
  onCommitted: (res: StatementImportCommitResponse) => void;
}

export function StatementImportWizard({
  userId,
  accounts,
  defaultCurrency,
  externalPreview,
  onClearExternalPreview,
  onCommitted,
}: StatementImportWizardProps) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [hydrated, setHydrated] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [selectedFileSize, setSelectedFileSize] = useState<number | null>(null);
  const [fileBase64, setFileBase64] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [overrideAccountId, setOverrideAccountId] = useState("");
  const [password, setPassword] = useState("");
  const [useLlm, setUseLlm] = useState(true);
  const [runInWorker, setRunInWorker] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [preview, setPreview] = useState<StatementImportPreviewResponse | null>(null);
  const [lines, setLines] = useState<StatementPreviewLine[]>([]);
  const [lineFilter, setLineFilter] = useState<"all" | "new" | "matched_email" | "already_imported">(
    "all",
  );
  const [lineSearch, setLineSearch] = useState("");
  const [lineOffset, setLineOffset] = useState(0);
  const lineLimit = 20;

  // Target account settings prefilled from detected_account
  const [accountMode, setAccountMode] = useState<"existing" | "create">("create");
  const [targetAccountId, setTargetAccountId] = useState("");
  const [newAccountName, setNewAccountName] = useState("");
  const [newAccountType, setNewAccountType] = useState<AccountType>("bank");
  const [institution, setInstitution] = useState("");
  const [maskedNumber, setMaskedNumber] = useState("");
  const [lastFour, setLastFour] = useState("");
  const [creditLimit, setCreditLimit] = useState("");
  const [updateBalance, setUpdateBalance] = useState(true);
  const [indexRag, setIndexRag] = useState(true);

  // Active background worker job
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [activeJobKind, setActiveJobKind] = useState<"preview" | "commit" | null>(null);
  const [activeJobStartedAt, setActiveJobStartedAt] = useState<number | null>(null);

  function applyPreviewResponse(res: StatementImportPreviewResponse, usedPassword?: string) {
    setPreview(res);
    setPreviewError(null);
    setLines(res.lines ?? []);
    setLineFilter("all");
    setLineSearch("");
    setLineOffset(0);
    if (usedPassword !== undefined) {
      setPassword(usedPassword);
    }
    const det = res.detected_account;
    if (det) {
      if (det.matched_account_id) {
        setAccountMode("existing");
        setTargetAccountId(det.matched_account_id);
      } else {
        setAccountMode("create");
        setTargetAccountId("");
      }
      setNewAccountName(det.suggested_name);
      setNewAccountType(det.account_type);
      setInstitution(det.institution ?? "");
      setMaskedNumber(det.masked_number ?? "");
      setLastFour(det.last_four_digits ?? "");
      setCreditLimit(det.credit_limit ?? "");
    }
  }

  function resetAllDraftState() {
    setPreview(null);
    setLines([]);
    setSelectedFileName(null);
    setSelectedFileSize(null);
    setFileBase64(null);
    setPassword("");
    setPreviewError(null);
    setActiveJobId(null);
    setActiveJobKind(null);
    setActiveJobStartedAt(null);
    clearStatementDraft(userId);
    void saveDraftFileBase64(userId, null);
    onClearExternalPreview?.();
  }

  // Hydrate persisted preview + binary bytes across page navigation / reloads
  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      const draft = loadStatementDraft(userId);
      const savedFile = await loadDraftFileBase64(userId);
      if (cancelled) return;
      if (savedFile) {
        setSelectedFileName(savedFile.fileName);
        setFileBase64(savedFile.contentBase64);
      }
      if (draft) {
        if (draft.fileName) setSelectedFileName(draft.fileName);
        setPreview(draft.preview);
        setLines(draft.lines ?? []);
        setAccountMode(draft.accountMode);
        setTargetAccountId(draft.targetAccountId);
        setNewAccountName(draft.newAccountName);
        setNewAccountType(draft.newAccountType);
        setInstitution(draft.institution);
        setMaskedNumber(draft.maskedNumber);
        setLastFour(draft.lastFour);
        setCreditLimit(draft.creditLimit);
        setUpdateBalance(draft.updateBalance);
        setIndexRag(draft.indexRag);
        setActiveJobId(draft.activeJobId);
        setActiveJobKind(draft.activeJobKind);
        setActiveJobStartedAt(draft.activeJobStartedAt);
      }
      setHydrated(true);
    }
    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Persist non-secret draft state cleanly on changes after hydration
  useEffect(() => {
    if (!hydrated) return;
    if (!preview && !activeJobId && !selectedFileName) {
      return;
    }
    saveStatementDraft(userId, {
      preview,
      lines,
      fileName: selectedFileName,
      accountMode,
      targetAccountId,
      newAccountName,
      newAccountType,
      institution,
      maskedNumber,
      lastFour,
      creditLimit,
      updateBalance,
      indexRag,
      activeJobId,
      activeJobKind,
      activeJobStartedAt,
    });
  }, [
    hydrated,
    userId,
    preview,
    lines,
    selectedFileName,
    accountMode,
    targetAccountId,
    newAccountName,
    newAccountType,
    institution,
    maskedNumber,
    lastFour,
    creditLimit,
    updateBalance,
    indexRag,
    activeJobId,
    activeJobKind,
    activeJobStartedAt,
  ]);

  // Apply preview coming from Gmail tab
  useEffect(() => {
    if (externalPreview?.preview) {
      setSelectedFileName(externalPreview.preview.file_name);
      setSelectedFileSize(null);
      setFileBase64(null);
      void saveDraftFileBase64(userId, null);
      applyPreviewResponse(externalPreview.preview, externalPreview.password);
    }
  }, [externalPreview, userId]);

  // Background worker job polling
  const jobPollQuery = useQuery({
    queryKey: ["statement-import-job", activeJobId],
    queryFn: () => getStatementImportJobStatus(activeJobId!),
    enabled: Boolean(activeJobId),
    refetchInterval: (q) => {
      const st = q.state.data?.status;
      if (st === "completed" || st === "partial_success" || st === "failed") {
        return false;
      }
      return 2000;
    },
  });

  useEffect(() => {
    const job = jobPollQuery.data;
    if (!job || !activeJobId) return;
    if (job.status === "completed" || job.status === "partial_success") {
      setActiveJobId(null);
      setActiveJobKind(null);
      setActiveJobStartedAt(null);
      if (job.preview_result) {
        applyPreviewResponse(job.preview_result);
      } else if (job.commit_result) {
        const res = job.commit_result;
        resetAllDraftState();
        invalidateLedgerCaches();
        onCommitted(res);
      }
    } else if (job.status === "failed") {
      setActiveJobId(null);
      setActiveJobKind(null);
      setActiveJobStartedAt(null);
      setPreviewError(job.error_message ?? "Background statement worker job failed.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobPollQuery.data, activeJobId]);

  function invalidateLedgerCaches() {
    void queryClient.invalidateQueries({ queryKey: ["statements-list"] });
    void queryClient.invalidateQueries({ queryKey: ["accounts-list"] });
    void queryClient.invalidateQueries({ queryKey: ["accounts-summary"] });
    void queryClient.invalidateQueries({ queryKey: ["transactions"] });
    void queryClient.invalidateQueries({ queryKey: ["merchants"] });
    void queryClient.invalidateQueries({ queryKey: ["documents-list"] });
    void queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
    void queryClient.invalidateQueries({ queryKey: ["email-attachments-for-statements"] });
  }

  function buildCommitPayload(): StatementImportCommitRequest {
    if (!preview) {
      throw new Error("Preview a statement first.");
    }
    if (accountMode === "existing" && !targetAccountId) {
      throw new Error("Select an existing account or switch to creating a new account.");
    }
    return {
      file_name: preview.file_name,
      content_base64: preview.email_attachment_id ? null : fileBase64,
      file_hash: preview.file_hash,
      email_attachment_id: preview.email_attachment_id,
      account_id: accountMode === "existing" ? targetAccountId : null,
      create_account: accountMode === "create",
      account_name: accountMode === "create" ? newAccountName.trim() || null : null,
      account_type: newAccountType,
      institution: institution.trim() || null,
      masked_number: maskedNumber.trim() || null,
      last_four_digits: lastFour.trim() || null,
      currency: preview.detected_account?.currency || defaultCurrency,
      credit_limit: creditLimit ? Number(creditLimit) : null,
      statement_type: newAccountType === "credit_card" ? "credit_card" : "bank",
      statement_period_start: preview.statement_period_start,
      statement_period_end: preview.statement_period_end,
      opening_balance: preview.validation?.opening_balance ?? null,
      closing_balance: preview.validation?.closing_balance ?? null,
      total_debits: preview.validation?.total_debits ?? null,
      total_credits: preview.validation?.total_credits ?? null,
      due_date: preview.due_date,
      minimum_due: preview.minimum_due,
      update_account_balance: updateBalance,
      index_rag: indexRag,
      password: password.trim() || null,
      lines: lines.map((ln) => ({
        row_index: ln.row_index,
        occurred_at: ln.occurred_at,
        description: ln.description,
        cleaned_description: ln.cleaned_description,
        merchant_name: ln.merchant_name,
        amount: ln.amount,
        currency: ln.currency,
        direction: ln.direction,
        kind: ln.kind,
        payment_method: ln.payment_method,
        category: ln.category,
        subcategory: ln.subcategory,
        reference_number: ln.reference_number,
        external_ref: ln.external_ref,
        matched_transaction_id: ln.matched_transaction_id,
        include: ln.include,
      })),
    };
  }

  const previewFileMutation = useMutation({
    mutationFn: async ({
      pwdOverride,
      asWorker,
    }: {
      pwdOverride?: string;
      asWorker?: boolean;
    }) => {
      if (!selectedFileName || !fileBase64) {
        throw new Error("Select a bank or credit card CSV/PDF statement first.");
      }
      const effectivePwd = pwdOverride !== undefined ? pwdOverride : password;
      const req = {
        file_name: selectedFileName,
        content_base64: fileBase64,
        account_id: overrideAccountId || null,
        password: effectivePwd.trim() || null,
        use_llm: useLlm,
      };
      if (asWorker) {
        return { kind: "job" as const, job: await queueStatementPreviewJob(req) };
      }
      return { kind: "direct" as const, res: await previewStatementImport(req) };
    },
    onSuccess: (out) => {
      if (out.kind === "job") {
        setPreviewError(null);
        setActiveJobId(out.job.job_id);
        setActiveJobKind("preview");
        setActiveJobStartedAt(Date.now());
      } else {
        applyPreviewResponse(out.res);
      }
    },
    onError: (err) => {
      setPreviewError(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : "Failed to parse statement file.",
      );
    },
  });

  const retryAttachmentPreviewMutation = useMutation({
    mutationFn: async () => {
      if (!preview?.email_attachment_id) {
        throw new Error("Missing email attachment reference.");
      }
      return previewAttachmentStatementImport(preview.email_attachment_id, {
        account_id: overrideAccountId || null,
        password: password.trim() || null,
        use_llm: useLlm,
      });
    },
    onSuccess: (res) => {
      applyPreviewResponse(res);
    },
    onError: (err) => {
      setPreviewError(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : "Failed to unlock Gmail statement PDF.",
      );
    },
  });

  const commitMutation = useMutation({
    mutationFn: async ({ asWorker }: { asWorker: boolean }) => {
      const req = buildCommitPayload();
      if (asWorker) {
        return { kind: "job" as const, job: await queueStatementCommitJob(req) };
      }
      return { kind: "direct" as const, res: await commitStatementImport(req) };
    },
    onSuccess: (out) => {
      if (out.kind === "job") {
        setPreviewError(null);
        setActiveJobId(out.job.job_id);
        setActiveJobKind("commit");
        setActiveJobStartedAt(Date.now());
      } else {
        resetAllDraftState();
        invalidateLedgerCaches();
        onCommitted(out.res);
      }
    },
    onError: (err) => {
      setPreviewError(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : "Statement import commit failed.",
      );
    },
  });

  const accountOptions: DropdownOption<string>[] = useMemo(
    () => [
      { value: "", label: "Auto-detect from statement" },
      ...accounts.map((a) => ({
        value: a.id,
        label: a.name,
        description: `${a.account_type} · ${a.masked_number ?? a.currency}`,
      })),
    ],
    [accounts],
  );

  const existingAccountOnlyOptions: DropdownOption<string>[] = useMemo(
    () =>
      accounts.map((a) => ({
        value: a.id,
        label: a.name,
        description: `${a.account_type} · ${a.masked_number ?? a.currency}`,
      })),
    [accounts],
  );

  async function acceptFile(f: File | null) {
    setPreview(null);
    setLines([]);
    setPreviewError(null);
    setActiveJobId(null);
    setActiveJobKind(null);
    onClearExternalPreview?.();
    if (!f) {
      setSelectedFileName(null);
      setSelectedFileSize(null);
      setFileBase64(null);
      await saveDraftFileBase64(userId, null);
      return;
    }
    setSelectedFileName(f.name);
    setSelectedFileSize(f.size);
    const b64 = await fileToBase64(f);
    setFileBase64(b64);
    await saveDraftFileBase64(userId, { fileName: f.name, contentBase64: b64 });
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    void acceptFile(e.target.files?.[0] ?? null);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files?.[0] ?? null;
    if (f) {
      void acceptFile(f);
    }
  }

  const filteredLines = useMemo(() => {
    const q = lineSearch.trim().toLowerCase();
    return lines.filter((ln) => {
      if (lineFilter !== "all" && ln.reconcile_status !== lineFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (ln.merchant_name ?? "").toLowerCase().includes(q) ||
        ln.description.toLowerCase().includes(q) ||
        (ln.category ?? "").toLowerCase().includes(q)
      );
    });
  }, [lines, lineFilter, lineSearch]);

  const includedCount = lines.filter((l) => l.include).length;
  const pageLines = filteredLines.slice(lineOffset, lineOffset + lineLimit);
  const stmtCurrency = preview?.detected_account?.currency || defaultCurrency;
  const jobSt = jobPollQuery.data?.status;
  const waitingLongInWorker =
    Boolean(activeJobId) &&
    jobSt === "pending" &&
    activeJobStartedAt !== null &&
    Date.now() - activeJobStartedAt > 8000;

  return (
    <div className="space-y-5">
      {previewError ? <ErrorAlert message={previewError} /> : null}

      {/* Active Background Worker Job Banner (survives page navigation!) */}
      {activeJobId ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs text-indigo-950">
          <div className="flex items-center gap-2.5">
            <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
            <div>
              <p className="font-semibold">
                Background worker{" "}
                {activeJobKind === "commit" ? "importing statement & indexing RAG" : "parsing PDF/CSV"}{" "}
                ({jobSt ?? "pending"})
              </p>
              <p className="text-[11px] text-indigo-700">
                You can safely switch pages — progress is saved and will resume here automatically.
                {waitingLongInWorker
                  ? " Waiting for `uv run finance worker` to claim this job."
                  : ""}
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setActiveJobId(null);
              setActiveJobKind(null);
              setActiveJobStartedAt(null);
            }}
          >
            Dismiss
          </Button>
        </div>
      ) : null}

      {/* Phase 1: Dropzone & Unlock */}
      {!preview || preview.status === "password_required" ? (
        <Card>
          <CardContent className="space-y-5 pt-6">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${
                dragging
                  ? "border-emerald-500 bg-emerald-50/70"
                  : selectedFileName
                    ? "border-emerald-300 bg-emerald-50/30"
                    : "border-slate-200 bg-slate-50/50 hover:border-slate-300 hover:bg-slate-50"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.csv,.txt"
                onChange={handleFileChange}
                className="hidden"
              />
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <UploadCloud className="h-6 w-6" />
              </div>
              {selectedFileName ? (
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-900">{selectedFileName}</p>
                  <p className="text-xs text-slate-500">
                    {selectedFileSize ? `${(selectedFileSize / 1024).toFixed(1)} KB · ` : ""}Click
                    to switch file
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-900">
                    Drop your bank or credit card statement here, or click to browse
                  </p>
                  <p className="text-xs text-slate-500">
                    Supports PDF &amp; CSV from any bank (Kotak, ICICI, HDFC, SBI, Axis, Credit
                    Cards). Password-locked PDFs supported.
                  </p>
                </div>
              )}
            </div>

            {preview?.status === "password_required" ? (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs">
                <div className="flex items-start gap-3">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <div className="flex-1 space-y-2.5">
                    <div>
                      <p className="font-semibold text-amber-950">
                        {preview.invalid_password
                          ? "Incorrect PDF Password"
                          : "This PDF Statement is Password-Protected"}
                      </p>
                      <p className="mt-0.5 text-amber-800">
                        {preview.error_message ??
                          "Enter the PDF password to decrypt and parse transactions in memory."}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        type="password"
                        className="h-9 w-64 bg-white text-xs"
                        placeholder="Enter PDF password..."
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                      <Button
                        size="sm"
                        loading={
                          previewFileMutation.isPending || retryAttachmentPreviewMutation.isPending
                        }
                        disabled={!password.trim()}
                        onClick={() => {
                          if (preview.email_attachment_id) {
                            retryAttachmentPreviewMutation.mutate();
                          } else {
                            previewFileMutation.mutate({
                              pwdOverride: password,
                              asWorker: runInWorker,
                            });
                          }
                        }}
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        Unlock &amp; Parse
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1">
                <Label>Account Linking</Label>
                <Dropdown
                  value={overrideAccountId}
                  onChange={setOverrideAccountId}
                  options={accountOptions}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="stmt-pdf-pwd">PDF Password (optional)</Label>
                <Input
                  id="stmt-pdf-pwd"
                  type="password"
                  className="bg-white"
                  placeholder="Enter if encrypted"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <div className="flex flex-col justify-end gap-2 sm:col-span-2 lg:col-span-1">
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={useLlm}
                      onChange={(e) => setUseLlm(e.target.checked)}
                    />
                    Groq AI fallback
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={runInWorker}
                      onChange={(e) => setRunInWorker(e.target.checked)}
                    />
                    Background worker
                  </label>
                </div>
                <Button
                  loading={previewFileMutation.isPending}
                  disabled={!selectedFileName || !fileBase64 || Boolean(activeJobId)}
                  onClick={() => previewFileMutation.mutate({ asWorker: runInWorker })}
                >
                  {runInWorker ? <Cpu className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
                  {runInWorker ? "Queue Parse in Worker" : "Parse & Preview"}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        /* Phase 2: Clean Validation + Account Confirmation + Transactions Table */
        <div className="space-y-5">
          {/* Top Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
              <span className="text-sm font-semibold text-slate-900">{preview.file_name}</span>
              <Badge tone="neutral">{preview.file_format.toUpperCase()}</Badge>
              <Badge
                tone={
                  preview.validation?.status === "balanced"
                    ? "emerald"
                    : preview.validation?.status === "discrepancy"
                      ? "amber"
                      : "neutral"
                }
              >
                <CheckCircle2 className="h-3 w-3" />
                {preview.validation?.status === "balanced"
                  ? "Balances Verified"
                  : preview.validation?.status === "discrepancy"
                    ? `Discrepancy ${formatCurrency(preview.validation.discrepancy ?? "0", stmtCurrency)}`
                    : "Parsed"}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" onClick={resetAllDraftState}>
                <X className="h-3.5 w-3.5" />
                Cancel
              </Button>
              <Button
                size="sm"
                variant="outline"
                loading={commitMutation.isPending && commitMutation.variables?.asWorker === true}
                disabled={Boolean(activeJobId)}
                onClick={() => commitMutation.mutate({ asWorker: true })}
              >
                <Cpu className="h-3.5 w-3.5 text-indigo-600" />
                Import in Worker
              </Button>
              <Button
                size="sm"
                loading={commitMutation.isPending && commitMutation.variables?.asWorker === false}
                disabled={Boolean(activeJobId)}
                onClick={() => commitMutation.mutate({ asWorker: false })}
              >
                <CheckCircle2 className="h-4 w-4" />
                Approve &amp; Import ({includedCount})
              </Button>
            </div>
          </div>

          {preview.status === "duplicate_file" ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <span>
                This exact file ({preview.file_hash.slice(0, 12)}…) was previously uploaded. Rows
                already in your ledger are unchecked automatically so nothing duplicates.
              </span>
            </div>
          ) : null}

          {/* Two Clean Side-by-Side Summary Cards */}
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Destination Account */}
            <Card className="lg:col-span-5">
              <CardContent className="space-y-3.5 pt-5 text-xs">
                <div className="flex items-center justify-between">
                  <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Landmark className="h-4 w-4 text-emerald-600" />
                    Target Account
                  </p>
                  <Badge tone={accountMode === "existing" ? "emerald" : "indigo"}>
                    {accountMode === "existing" ? "Matched Account" : "Auto-Create New"}
                  </Badge>
                </div>

                {accounts.length > 0 ? (
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMode("existing");
                        if (!targetAccountId && accounts[0]) setTargetAccountId(accounts[0].id);
                      }}
                      className={`cursor-pointer rounded-md px-3 py-1 text-[11px] font-medium transition ${
                        accountMode === "existing"
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600"
                      }`}
                    >
                      Use Existing
                    </button>
                    <button
                      type="button"
                      onClick={() => setAccountMode("create")}
                      className={`cursor-pointer rounded-md px-3 py-1 text-[11px] font-medium transition ${
                        accountMode === "create"
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600"
                      }`}
                    >
                      Create New
                    </button>
                  </div>
                ) : null}

                {accountMode === "existing" && accounts.length > 0 ? (
                  <Dropdown
                    value={targetAccountId}
                    onChange={setTargetAccountId}
                    options={existingAccountOnlyOptions}
                  />
                ) : (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <div className="space-y-1 sm:col-span-2">
                      <Label>Account Name</Label>
                      <Input
                        value={newAccountName}
                        onChange={(e) => setNewAccountName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Type</Label>
                      <Dropdown
                        value={newAccountType}
                        onChange={(val) => setNewAccountType(val as AccountType)}
                        options={[
                          { value: "bank", label: "Bank Account" },
                          { value: "credit_card", label: "Credit Card" },
                        ]}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Last 4 Digits</Label>
                      <Input
                        maxLength={4}
                        value={lastFour}
                        onChange={(e) => {
                          setLastFour(e.target.value);
                          setMaskedNumber(e.target.value ? `XX${e.target.value}` : "");
                        }}
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label>Bank / Issuer</Label>
                      <Input
                        value={institution}
                        onChange={(e) => setInstitution(e.target.value)}
                      />
                    </div>
                    {newAccountType === "credit_card" ? (
                      <div className="space-y-1 sm:col-span-2">
                        <Label>Credit Limit</Label>
                        <Input
                          type="number"
                          value={creditLimit}
                          onChange={(e) => setCreditLimit(e.target.value)}
                        />
                      </div>
                    ) : null}
                  </div>
                )}

                <div className="space-y-1.5 border-t border-slate-100 pt-2.5 text-[11px] text-slate-600">
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={updateBalance}
                      onChange={(e) => setUpdateBalance(e.target.checked)}
                    />
                    Sync live balance to closing (
                    <strong className="tabular-nums text-slate-900">
                      {preview.validation?.closing_balance
                        ? formatCurrency(preview.validation.closing_balance, stmtCurrency)
                        : "n/a"}
                    </strong>
                    )
                  </label>
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={indexRag}
                      onChange={(e) => setIndexRag(e.target.checked)}
                    />
                    Index statement text into Documents RAG for AI Q&amp;A
                  </label>
                </div>
              </CardContent>
            </Card>

            {/* Statement Summary Metrics */}
            <Card className="lg:col-span-7">
              <CardContent className="space-y-4 pt-5 text-xs">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-slate-900">Statement Summary</p>
                  <span className="text-[11px] text-slate-500">
                    {preview.statement_period_start
                      ? `${formatDateOnly(preview.statement_period_start)} – ${formatDateOnly(preview.statement_period_end)}`
                      : "Detected period"}{" "}
                    · {preview.parsed_by}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <p className="text-[11px] text-slate-500">Opening Balance</p>
                    <p className="mt-1 text-sm font-bold tabular-nums text-slate-900">
                      {preview.validation?.opening_balance !== null &&
                      preview.validation?.opening_balance !== undefined
                        ? formatCurrency(preview.validation.opening_balance, stmtCurrency)
                        : "—"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <p className="text-[11px] text-slate-500">Closing Balance</p>
                    <p className="mt-1 text-sm font-bold tabular-nums text-slate-900">
                      {preview.validation?.closing_balance !== null &&
                      preview.validation?.closing_balance !== undefined
                        ? formatCurrency(preview.validation.closing_balance, stmtCurrency)
                        : "—"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
                    <p className="text-[11px] text-emerald-700">Deposits (Cr)</p>
                    <p className="mt-1 text-sm font-bold tabular-nums text-emerald-700">
                      +{formatCurrency(preview.validation?.total_credits ?? "0", stmtCurrency)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3">
                    <p className="text-[11px] text-rose-700">Withdrawals (Dr)</p>
                    <p className="mt-1 text-sm font-bold tabular-nums text-rose-700">
                      -{formatCurrency(preview.validation?.total_debits ?? "0", stmtCurrency)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="emerald">{preview.validation?.new_lines ?? 0} New</Badge>
                  <Badge tone="indigo">
                    {preview.validation?.matched_gmail_lines ?? 0} Merge with Gmail
                  </Badge>
                  {(preview.validation?.already_imported_lines ?? 0) > 0 ? (
                    <Badge tone="neutral">
                      {preview.validation?.already_imported_lines} Already Imported
                    </Badge>
                  ) : null}
                </div>

                {preview.validation?.warnings?.length ? (
                  <ul className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-800">
                    {preview.validation.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                ) : null}
              </CardContent>
            </Card>
          </div>

          {/* Clean Filterable Transactions Table */}
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "all", label: `All (${lines.length})` },
                    { id: "new", label: `New (${preview.validation?.new_lines ?? 0})` },
                    {
                      id: "matched_email",
                      label: `Gmail Match (${preview.validation?.matched_gmail_lines ?? 0})`,
                    },
                    {
                      id: "already_imported",
                      label: `Duplicates (${preview.validation?.already_imported_lines ?? 0})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setLineFilter(tab.id);
                      setLineOffset(0);
                    }}
                    className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                      lineFilter === tab.id
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-52">
                  <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-400" />
                  <Input
                    className="h-8 pl-8 text-xs"
                    placeholder="Filter merchant or category..."
                    value={lineSearch}
                    onChange={(e) => {
                      setLineSearch(e.target.value);
                      setLineOffset(0);
                    }}
                  />
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setLines((prev) =>
                      prev.map((l) => ({
                        ...l,
                        include: l.reconcile_status !== "already_imported",
                      })),
                    )
                  }
                >
                  Select Ready
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setLines((prev) => prev.map((l) => ({ ...l, include: false })))}
                >
                  Clear
                </Button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="py-2.5 pl-5 pr-2">Use</th>
                    <th className="py-2.5 pr-3">Date</th>
                    <th className="py-2.5 pr-3">Merchant &amp; Narration</th>
                    <th className="py-2.5 pr-3">Category</th>
                    <th className="py-2.5 pr-3">Status</th>
                    <th className="py-2.5 pr-5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pageLines.map((ln) => (
                    <tr
                      key={ln.external_ref}
                      className={!ln.include ? "bg-slate-50/50 opacity-55" : "hover:bg-slate-50/80"}
                    >
                      <td className="py-2.5 pl-5 pr-2">
                        <input
                          type="checkbox"
                          checked={ln.include}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((row) =>
                                row.row_index === ln.row_index
                                  ? { ...row, include: e.target.checked }
                                  : row,
                              ),
                            )
                          }
                        />
                      </td>
                      <td className="whitespace-nowrap py-2.5 pr-3 text-slate-600 tabular-nums">
                        {formatDateOnly(ln.occurred_at)}
                      </td>
                      <td className="max-w-md py-2.5 pr-3">
                        <p className="truncate font-semibold text-slate-900">
                          {ln.merchant_name || ln.cleaned_description}
                        </p>
                        <p className="truncate text-[11px] text-slate-500" title={ln.description}>
                          {ln.description}
                        </p>
                        {ln.matched_transaction_description ? (
                          <p className="truncate text-[11px] text-indigo-600">
                            Email match:{" "}
                            {ln.matched_transaction_merchant || ln.matched_transaction_description}
                          </p>
                        ) : null}
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="flex flex-wrap items-center gap-1">
                          {ln.category ? (
                            <Badge tone="neutral">{ln.category}</Badge>
                          ) : (
                            <span className="text-slate-400">Uncategorized</span>
                          )}
                          <span className="text-[11px] text-slate-400">· {ln.kind}</span>
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge
                          tone={
                            ln.reconcile_status === "matched_email"
                              ? "indigo"
                              : ln.reconcile_status === "already_imported"
                                ? "neutral"
                                : "emerald"
                          }
                        >
                          {ln.reconcile_status === "matched_email"
                            ? "Merge Gmail"
                            : ln.reconcile_status === "already_imported"
                              ? "Duplicate"
                              : "New"}
                        </Badge>
                      </td>
                      <td
                        className={`whitespace-nowrap py-2.5 pr-5 text-right font-semibold tabular-nums ${
                          ln.direction === "credit" ? "text-emerald-600" : "text-slate-900"
                        }`}
                      >
                        {ln.direction === "credit" ? "+" : "-"}
                        {formatCurrency(ln.amount, ln.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {filteredLines.length > lineLimit ? (
              <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
                <span className="tabular-nums">
                  Showing {lineOffset + 1}&ndash;
                  {Math.min(lineOffset + lineLimit, filteredLines.length)} of {filteredLines.length}
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={lineOffset === 0}
                    onClick={() => setLineOffset((o) => Math.max(0, o - lineLimit))}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Previous
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={lineOffset + lineLimit >= filteredLines.length}
                    onClick={() => setLineOffset((o) => o + lineLimit)}
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ) : null}
          </Card>
        </div>
      )}
    </div>
  );
}

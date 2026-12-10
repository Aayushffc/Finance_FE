"use client";

import { useState, type ChangeEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Cpu,
  FileText,
  Mail,
  Plus,
  Search,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";

import { EmailAttachmentsPanel } from "@/components/documents/EmailAttachmentsPanel";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/providers/AppProviders";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { EmptyState, ErrorAlert, LoadingSkeleton } from "@/components/ui/state-views";
import {
  ApiClientError,
  embedDocument,
  getDocument,
  ingestPdfDocument,
  ingestRawRecordToDocument,
  ingestTextDocument,
  listAccounts,
  listDocuments,
  listRawRecords,
  queryDocumentsRag,
  searchDocuments,
} from "@/lib/api";
import { formatDateOnly, formatDateTime } from "@/lib/utils";
import type {
  DocumentIndexingStatus,
  DocumentQueryResponse,
  DocumentSearchResponse,
  FinancialDocumentType,
  RagSearchMode,
} from "@/types/api";

type IngestMode = "pdf" | "text" | "raw";

const DOC_TYPES: FinancialDocumentType[] = [
  "bank_statement",
  "credit_card_statement",
  "invoice",
  "receipt",
  "financial_email",
  "subscription_notice",
  "bank_notice",
  "fee_explanation",
  "tax_document",
  "other",
];

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = res.indexOf(",");
      resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
    };
    reader.onerror = () => reject(new Error("Failed to read PDF file."));
    reader.readAsDataURL(file);
  });
}

function indexingTone(
  status: DocumentIndexingStatus | string,
): "emerald" | "indigo" | "amber" | "rose" | "neutral" {
  switch (status) {
    case "embedded":
      return "emerald";
    case "chunked":
      return "indigo";
    case "pending":
      return "amber";
    case "failed":
      return "rose";
    default:
      return "neutral";
  }
}

export default function DocumentsPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [banner, setBanner] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [showIngest, setShowIngest] = useState(false);
  const [ingestMode, setIngestMode] = useState<IngestMode>("pdf");

  // Library filters & inspection
  const [typeFilter, setTypeFilter] = useState<FinancialDocumentType | "">("");
  const [statusFilter, setStatusFilter] = useState<DocumentIndexingStatus | "">("");
  const [docOffset, setDocOffset] = useState(0);
  const docLimit = 20;
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);

  // PDF Ingest state
  const [pdfTitle, setPdfTitle] = useState("");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfType, setPdfType] = useState<FinancialDocumentType | "">("");
  const [pdfAccountId, setPdfAccountId] = useState("");
  const [pdfPassword, setPdfPassword] = useState("");
  const [autoIndex, setAutoIndex] = useState(true);

  // Text Ingest state
  const [textTitle, setTextTitle] = useState("");
  const [textRef, setTextRef] = useState("");
  const [textType, setTextType] = useState<FinancialDocumentType | "">("");
  const [textBody, setTextBody] = useState("");

  // RAG Search / Query state
  const [ragQuestion, setRagQuestion] = useState("");
  const [ragMode, setRagMode] = useState<RagSearchMode>("hybrid");
  const [ragRerank, setRagRerank] = useState(true);
  const [ragGenerateAnswer, setRagGenerateAnswer] = useState(true);
  const [ragTypeFilter, setRagTypeFilter] = useState<FinancialDocumentType | "">("");
  const [queryResult, setQueryResult] = useState<DocumentQueryResponse | null>(null);
  const [searchResult, setSearchResult] = useState<DocumentSearchResponse | null>(null);

  const accountsQuery = useQuery({
    queryKey: ["accounts-list", user?.id],
    queryFn: () => listAccounts({ active_only: false }),
  });

  const documentsQuery = useQuery({
    queryKey: ["documents-list", user?.id, typeFilter, statusFilter, docOffset],
    queryFn: () =>
      listDocuments({
        document_type: typeFilter || undefined,
        indexing_status: statusFilter || undefined,
        limit: docLimit,
        offset: docOffset,
      }),
  });

  const rawRecordsQuery = useQuery({
    queryKey: ["raw-records-for-docs", user?.id],
    queryFn: () => listRawRecords({ limit: 30 }),
    enabled: showIngest && ingestMode === "raw",
  });

  const selectedDocQuery = useQuery({
    queryKey: ["document-detail", selectedDocId],
    queryFn: () => getDocument(selectedDocId!),
    enabled: Boolean(selectedDocId),
  });

  const refreshDocs = () => {
    void queryClient.invalidateQueries({ queryKey: ["documents-list"] });
    void queryClient.invalidateQueries({ queryKey: ["document-detail"] });
    void queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
  };

  const ingestPdfMutation = useMutation({
    mutationFn: async () => {
      if (!pdfFile) throw new Error("Choose a PDF file first.");
      const b64 = await fileToBase64(pdfFile);
      return ingestPdfDocument({
        title: pdfTitle.trim() || pdfFile.name,
        file_name: pdfFile.name,
        content_base64: b64,
        document_type: pdfType || null,
        account_id: pdfAccountId || null,
        password: pdfPassword || null,
        auto_index: autoIndex,
      });
    },
    onSuccess: (res) => {
      setPdfFile(null);
      setPdfTitle("");
      setPdfPassword("");
      setBanner({
        tone: "ok",
        text: res.skipped
          ? `Skipped ingestion: ${res.skip_reason ?? "OTP/noise"}`
          : `Ingested PDF "${res.document?.title}" (${res.document?.chunk_count ?? 0} chunks, ${res.embedded_chunks} embedded). Raw PDF was discarded after text extraction.`,
      });
      if (res.document) setSelectedDocId(res.document.id);
      refreshDocs();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError || err instanceof Error ? err.message : "PDF ingestion failed.",
      });
    },
  });

  const ingestTextMutation = useMutation({
    mutationFn: () =>
      ingestTextDocument({
        title: textTitle.trim(),
        raw_text: textBody.trim(),
        source_ref: textRef.trim() || `manual-${Date.now()}`,
        document_type: textType || null,
        auto_index: autoIndex,
      }),
    onSuccess: (res) => {
      setTextTitle("");
      setTextRef("");
      setTextBody("");
      setBanner({
        tone: "ok",
        text: res.skipped
          ? `Skipped text: ${res.skip_reason ?? "non-financial/OTP"}`
          : `Ingested "${res.document?.title}" (${res.document?.chunk_count ?? 0} chunks, ${res.embedded_chunks} embedded).`,
      });
      if (res.document) setSelectedDocId(res.document.id);
      refreshDocs();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Text ingestion failed.",
      });
    },
  });

  const promoteRawMutation = useMutation({
    mutationFn: (rawRecordId: string) => ingestRawRecordToDocument(rawRecordId, true),
    onSuccess: (res) => {
      setBanner({
        tone: "ok",
        text: res.skipped
          ? `Skipped email: ${res.skip_reason ?? "filtered as OTP/noise"}`
          : `Promoted email to RAG document "${res.document?.title}" (${res.embedded_chunks} embedded chunks).`,
      });
      if (res.document) setSelectedDocId(res.document.id);
      refreshDocs();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Promotion failed.",
      });
    },
  });

  const embedMutation = useMutation({
    mutationFn: ({ docId, force }: { docId: string; force: boolean }) =>
      embedDocument(docId, force),
    onSuccess: (res) => {
      setBanner({
        tone: "ok",
        text: res.skipped_unchanged
          ? "Embeddings already up-to-date."
          : `Indexed ${res.embedded_chunks}/${res.chunk_count} chunks (${res.indexing_status}).`,
      });
      refreshDocs();
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Embedding failed.",
      });
    },
  });

  const ragQueryMutation = useMutation({
    mutationFn: () =>
      queryDocumentsRag({
        question: ragQuestion.trim(),
        mode: ragMode,
        top_k: 6,
        rerank: ragRerank,
        generate_answer: ragGenerateAnswer,
        document_types: ragTypeFilter ? [ragTypeFilter] : null,
      }),
    onSuccess: (res) => {
      setSearchResult(null);
      setQueryResult(res);
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "RAG query failed.",
      });
    },
  });

  const chunkSearchMutation = useMutation({
    mutationFn: () =>
      searchDocuments({
        query: ragQuestion.trim(),
        mode: ragMode,
        top_k: 6,
        rerank: ragRerank,
        document_types: ragTypeFilter ? [ragTypeFilter] : null,
      }),
    onSuccess: (res) => {
      setQueryResult(null);
      setSearchResult(res);
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Chunk search failed.",
      });
    },
  });

  const accounts = accountsQuery.data?.items ?? [];
  const documents = documentsQuery.data?.items ?? [];
  const rawRecords = rawRecordsQuery.data?.items ?? [];
  const selectedDoc = selectedDocQuery.data;

  function handlePdfChange(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    setPdfFile(f);
    if (f && !pdfTitle) {
      setPdfTitle(f.name.replace(/\.pdf$/i, ""));
    }
  }

  return (
    <AppShell
      title="Financial Documents & RAG"
      subtitle="In-memory PDF parsing, OTP noise filtering, section chunking, Gemini pgvector indexing, and citation-backed search."
      actions={
        <Button size="sm" onClick={() => setShowIngest((prev) => !prev)}>
          <Plus className="h-4 w-4" />
          Ingest Document
        </Button>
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

        {/* Ingestion Workspace */}
        {showIngest ? (
          <Card className="border-emerald-200">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Ingest Unstructured Financial Document</CardTitle>
                  <CardDescription>
                    Extract clean text, strip OTPs/boilerplate, chunk by section, and embed with
                    pgvector. PDFs are parsed in memory and never stored on disk.
                  </CardDescription>
                </div>
                <div className="flex gap-1.5">
                  {[
                    { id: "pdf" as const, label: "PDF Upload" },
                    { id: "text" as const, label: "Paste Text" },
                    { id: "raw" as const, label: "From Synced Emails" },
                  ].map((m) => (
                    <Button
                      key={m.id}
                      size="sm"
                      variant={ingestMode === m.id ? "primary" : "outline"}
                      onClick={() => setIngestMode(m.id)}
                    >
                      {m.label}
                    </Button>
                  ))}
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              {ingestMode === "pdf" ? (
                <>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <div className="space-y-1">
                      <Label htmlFor="doc-pdf-file">PDF File</Label>
                      <Input id="doc-pdf-file" type="file" accept=".pdf" onChange={handlePdfChange} />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="doc-pdf-title">Document Title</Label>
                      <Input
                        id="doc-pdf-title"
                        placeholder="HDFC Statement Dec 2026"
                        value={pdfTitle}
                        onChange={(e) => setPdfTitle(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="doc-pdf-type">Document Type</Label>
                      <Select
                        id="doc-pdf-type"
                        value={pdfType}
                        onChange={(e) => setPdfType(e.target.value as FinancialDocumentType | "")}
                      >
                        <option value="">Auto-detect</option>
                        {DOC_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="doc-pdf-acc">Linked Account (optional)</Label>
                      <Select
                        id="doc-pdf-acc"
                        value={pdfAccountId}
                        onChange={(e) => setPdfAccountId(e.target.value)}
                      >
                        <option value="">None</option>
                        {accounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="doc-pdf-pass">PDF Password (if PAN/DOB locked)</Label>
                      <Input
                        id="doc-pdf-pass"
                        type="password"
                        placeholder="Optional password (not stored)"
                        value={pdfPassword}
                        onChange={(e) => setPdfPassword(e.target.value)}
                      />
                    </div>
                    <div className="flex items-end pb-2">
                      <label className="flex cursor-pointer items-center gap-2 text-slate-700">
                        <input
                          type="checkbox"
                          checked={autoIndex}
                          onChange={(e) => setAutoIndex(e.target.checked)}
                        />
                        Auto-chunk &amp; generate Gemini embeddings
                      </label>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    loading={ingestPdfMutation.isPending}
                    disabled={!pdfFile}
                    onClick={() => ingestPdfMutation.mutate()}
                  >
                    <UploadCloud className="h-4 w-4" />
                    Parse &amp; Index PDF
                  </Button>
                </>
              ) : null}

              {ingestMode === "text" ? (
                <>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <Label htmlFor="doc-t-title">Title</Label>
                      <Input
                        id="doc-t-title"
                        placeholder="Annual Bank Fee Revision Notice"
                        value={textTitle}
                        onChange={(e) => setTextTitle(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="doc-t-ref">Unique Source Ref</Label>
                      <Input
                        id="doc-t-ref"
                        placeholder="notice-hdfc-2026-12"
                        value={textRef}
                        onChange={(e) => setTextRef(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="doc-t-type">Document Type</Label>
                      <Select
                        id="doc-t-type"
                        value={textType}
                        onChange={(e) => setTextType(e.target.value as FinancialDocumentType | "")}
                      >
                        <option value="">Auto-detect</option>
                        {DOC_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </Select>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="doc-t-body">Financial Notice / Receipt / Email Text</Label>
                    <textarea
                      id="doc-t-body"
                      rows={4}
                      className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                      placeholder="Paste bank notice, tax receipt, fee breakdown, or subscription renewal terms..."
                      value={textBody}
                      onChange={(e) => setTextBody(e.target.value)}
                    />
                  </div>
                  <Button
                    size="sm"
                    loading={ingestTextMutation.isPending}
                    disabled={!textTitle.trim() || !textBody.trim()}
                    onClick={() => ingestTextMutation.mutate()}
                  >
                    Ingest &amp; Index Text
                  </Button>
                </>
              ) : null}

              {ingestMode === "raw" ? (
                rawRecordsQuery.isLoading ? (
                  <LoadingSkeleton className="h-32 w-full" />
                ) : rawRecords.length === 0 ? (
                  <EmptyState
                    icon={<Mail className="h-5 w-5" />}
                    title="No synced Gmail records available"
                    description="Sync emails from the Connections page first to promote them into searchable RAG documents."
                  />
                ) : (
                  <div className="max-h-64 space-y-2 overflow-y-auto">
                    {rawRecords.map((rec) => (
                      <div
                        key={rec.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900">
                            {rec.subject || "(No subject)"}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">
                            {rec.sender} · {rec.classification} · {formatDateOnly(rec.received_at)}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          loading={promoteRawMutation.isPending}
                          onClick={() => promoteRawMutation.mutate(rec.id)}
                        >
                          Promote to RAG
                        </Button>
                      </div>
                    ))}
                  </div>
                )
              ) : null}
            </CardContent>
          </Card>
        ) : null}

        {/* Synced Email Attachments & 1-Click Email RAG Promotion */}
        <EmailAttachmentsPanel
          userId={user?.id}
          onSuccessMessage={(msg, docId) => {
            setBanner({ tone: "ok", text: msg });
            if (docId) setSelectedDocId(docId);
          }}
          onErrorMessage={(msg) => setBanner({ tone: "err", text: msg })}
        />

        {/* Hybrid Search & Grounded RAG Query Sandbox */}
        <Card className="border-indigo-200">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              Hybrid Document Search &amp; Citation-Backed RAG
            </CardTitle>
            <CardDescription>
              Combine pgvector cosine similarity and PostgreSQL full-text search (RRF + reranking)
              with page/section citations.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="grid gap-3 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <Input
                  placeholder="Ask about fees, late charges, subscription terms, or statement notes..."
                  value={ragQuestion}
                  onChange={(e) => setRagQuestion(e.target.value)}
                />
              </div>
              <div className="lg:col-span-2">
                <Select
                  value={ragMode}
                  onChange={(e) => setRagMode(e.target.value as RagSearchMode)}
                >
                  <option value="hybrid">hybrid (RRF)</option>
                  <option value="semantic">semantic (pgvector)</option>
                  <option value="keyword">keyword (FTS)</option>
                </Select>
              </div>
              <div className="lg:col-span-2">
                <Select
                  value={ragTypeFilter}
                  onChange={(e) => setRagTypeFilter(e.target.value as FinancialDocumentType | "")}
                >
                  <option value="">All Doc Types</option>
                  {DOC_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex gap-2 lg:col-span-2">
                <Button
                  className="flex-1"
                  variant="secondary"
                  loading={ragQueryMutation.isPending}
                  disabled={!ragQuestion.trim()}
                  onClick={() => ragQueryMutation.mutate()}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Query RAG
                </Button>
                <Button
                  variant="outline"
                  loading={chunkSearchMutation.isPending}
                  disabled={!ragQuestion.trim()}
                  onClick={() => chunkSearchMutation.mutate()}
                >
                  <Search className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-slate-600">
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={ragRerank}
                  onChange={(e) => setRagRerank(e.target.checked)}
                />
                Apply cross-signal reranking
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={ragGenerateAnswer}
                  onChange={(e) => setRagGenerateAnswer(e.target.checked)}
                />
                Generate grounded answer synthesis (Groq)
              </label>
            </div>

            {queryResult ? (
              <div className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge tone={queryResult.sufficient_evidence ? "emerald" : "amber"}>
                      {queryResult.sufficient_evidence ? "Sufficient Evidence" : "Limited Evidence"}
                    </Badge>
                    <Badge tone="indigo">{queryResult.mode}</Badge>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    {queryResult.citations.length} citation(s)
                  </span>
                </div>

                {queryResult.answer ? (
                  <p className="whitespace-pre-wrap rounded-lg bg-white p-3 text-sm text-slate-900">
                    {queryResult.answer}
                  </p>
                ) : null}

                <p className="text-[11px] text-slate-500">{queryResult.evidence_boundary_note}</p>

                {queryResult.citations.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase text-slate-500">Citations</p>
                    <div className="grid gap-2 md:grid-cols-2">
                      {queryResult.citations.map((cit) => (
                        <div
                          key={`${cit.citation_label}-${cit.chunk_id}`}
                          className="rounded-lg border border-slate-200 bg-white p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-indigo-700">
                              [{cit.citation_label}] {cit.document_title}
                            </span>
                            <span className="font-mono text-[11px] text-slate-500">
                              {cit.section_type}
                              {cit.page_number ? ` · p.${cit.page_number}` : ""}
                            </span>
                          </div>
                          <p className="mt-1 line-clamp-3 text-slate-600">{cit.excerpt}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {searchResult ? (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="font-semibold text-slate-900">
                  Chunk Search Hits ({searchResult.total_hits} via {searchResult.mode})
                </p>
                {searchResult.results.length === 0 ? (
                  <p className="text-slate-500">No chunks matched your query.</p>
                ) : (
                  <div className="space-y-2">
                    {searchResult.results.map((chunk) => (
                      <div
                        key={chunk.chunk_id}
                        className="rounded-lg border border-slate-200 bg-white p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">
                            {chunk.document_title} ({chunk.section_type})
                          </span>
                          <span className="font-mono text-[11px] text-slate-500">
                            hybrid: {chunk.hybrid_score.toFixed(3)}
                            {chunk.rerank_score !== null
                              ? ` · rerank: ${chunk.rerank_score.toFixed(3)}`
                              : ""}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-700">{chunk.chunk_text}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : null}
          </CardContent>
        </Card>

        {/* Document Library + Section Chunk Inspector */}
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className={selectedDocId ? "lg:col-span-7" : "lg:col-span-12"}>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-emerald-600" />
                    Indexed Document Library ({documentsQuery.data?.total ?? 0})
                  </CardTitle>
                  <CardDescription>
                    Click any document to inspect cleaned text, section chunks, and embeddings.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Select
                    className="w-40"
                    value={typeFilter}
                    onChange={(e) => {
                      setTypeFilter(e.target.value as FinancialDocumentType | "");
                      setDocOffset(0);
                    }}
                  >
                    <option value="">All Types</option>
                    {DOC_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </Select>
                  <Select
                    className="w-36"
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value as DocumentIndexingStatus | "");
                      setDocOffset(0);
                    }}
                  >
                    <option value="">All Status</option>
                    <option value="embedded">embedded</option>
                    <option value="chunked">chunked</option>
                    <option value="pending">pending</option>
                    <option value="failed">failed</option>
                  </Select>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {documentsQuery.isLoading ? (
                <LoadingSkeleton className="h-44 w-full" />
              ) : documents.length === 0 ? (
                <EmptyState
                  icon={<FileText className="h-5 w-5" />}
                  title="No financial documents indexed yet"
                  description="Upload a PDF statement, paste a financial notice, or promote synced emails above."
                  action={
                    <Button size="sm" onClick={() => setShowIngest(true)}>
                      Ingest First Document
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-2.5 text-xs">
                  {documents.map((doc) => {
                    const active = selectedDocId === doc.id;
                    return (
                      <div
                        key={doc.id}
                        onClick={() => setSelectedDocId(active ? null : doc.id)}
                        className={`cursor-pointer rounded-xl border p-3.5 transition ${
                          active
                            ? "border-emerald-300 bg-emerald-50/60"
                            : "border-slate-200 bg-slate-50/40 hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {doc.title}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              {doc.document_type} · {doc.source_origin} · {doc.chunk_count} chunk(s)
                              {doc.page_count ? ` · ${doc.page_count} pg` : ""} ·{" "}
                              {formatDateTime(doc.created_at)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge tone={indexingTone(doc.indexing_status)}>
                              {doc.indexing_status}
                            </Badge>
                            <Button
                              size="sm"
                              variant="outline"
                              loading={embedMutation.isPending}
                              onClick={(e) => {
                                e.stopPropagation();
                                embedMutation.mutate({ docId: doc.id, force: true });
                              }}
                            >
                              <Cpu className="h-3.5 w-3.5 text-indigo-600" />
                              Re-Embed
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                    <span className="tabular-nums">
                      Showing {docOffset + 1}&ndash;
                      {Math.min(
                        docOffset + documents.length,
                        documentsQuery.data?.total ?? docOffset + documents.length,
                      )}{" "}
                      of {documentsQuery.data?.total ?? documents.length}
                    </span>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={docOffset === 0}
                        onClick={() => setDocOffset((o) => Math.max(0, o - docLimit))}
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        Previous
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={
                          docOffset + documents.length >= (documentsQuery.data?.total ?? 0)
                        }
                        onClick={() => setDocOffset((o) => o + docLimit)}
                      >
                        Next
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {selectedDocId ? (
            <Card className="border-indigo-200 lg:col-span-5">
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle>{selectedDoc?.title ?? "Document Inspector"}</CardTitle>
                    <CardDescription>
                      {selectedDoc
                        ? `${selectedDoc.chunk_count} section chunks · ${selectedDoc.embedding_model ?? "no embedding model"}`
                        : "Loading chunks..."}
                    </CardDescription>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => setSelectedDocId(null)}>
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="text-xs">
                {selectedDocQuery.isLoading ? (
                  <LoadingSkeleton className="h-48 w-full" />
                ) : selectedDoc ? (
                  <div className="space-y-4">
                    <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3 text-slate-700">
                      <p className="mb-1 text-[10px] font-semibold uppercase text-slate-400">
                        Cleaned Document Preview
                      </p>
                      <p className="whitespace-pre-wrap">{selectedDoc.clean_text}</p>
                    </div>

                    <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                      <p className="text-[11px] font-semibold uppercase text-slate-500">
                        Section Chunks ({selectedDoc.chunks.length})
                      </p>
                      {selectedDoc.chunks.map((ch) => (
                        <div
                          key={ch.id}
                          className="rounded-lg border border-slate-200 bg-white p-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-semibold text-indigo-700">
                              #{ch.chunk_index} · {ch.section_type}
                              {ch.page_number ? ` · p.${ch.page_number}` : ""}
                            </span>
                            <Badge tone={ch.has_embedding ? "emerald" : "amber"}>
                              {ch.has_embedding ? "embedded" : "unembedded"} · {ch.token_count} tok
                            </Badge>
                          </div>
                          <p className="mt-1 line-clamp-3 text-slate-600">{ch.chunk_text}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </AppShell>
  );
}

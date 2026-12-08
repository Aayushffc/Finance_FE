"use client";

import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Archive,
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  MessageSquare,
  Play,
  Plus,
  Send,
  ShieldAlert,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/providers/AppProviders";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { EmptyState, ErrorAlert, LoadingSkeleton } from "@/components/ui/state-views";
import {
  ApiClientError,
  archiveConversation,
  chatWithAssistant,
  createConversation,
  getAIMetrics,
  getConversation,
  getMcpManifest,
  invokeAiTool,
  listAiTools,
  listConversations,
  runAgentEvaluationSuite,
} from "@/lib/api";
import { formatDateTime, formatRelativeTime } from "@/lib/utils";
import type {
  AgentEvalReportResponse,
  ConversationMessageItem,
  ToolInvocationResult,
} from "@/types/api";

type AssistantView = "chat" | "observability";

const STARTER_PROMPTS = [
  "What is my total liquid balance vs credit card debt right now?",
  "How much did I spend this month by category and top merchants?",
  "Check my credit card utilization and upcoming payment due dates",
  "Summarize my recurring bills, subscriptions, and 30-day cashflow forecast",
];

function intentTone(intent: string | null): "emerald" | "indigo" | "amber" | "neutral" {
  switch (intent) {
    case "sql_ledger":
      return "emerald";
    case "document_rag":
      return "indigo";
    case "hybrid":
      return "amber";
    default:
      return "neutral";
  }
}

function AssistantMessageBubble({
  msg,
  onClarificationClick,
}: {
  msg: ConversationMessageItem;
  onClarificationClick: (q: string) => void;
}) {
  const [showTrace, setShowTrace] = useState(false);

  if (msg.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-2xl rounded-2xl rounded-tr-sm bg-emerald-600 px-4 py-3 text-sm text-white shadow-xs">
          <p className="whitespace-pre-wrap">{msg.content}</p>
          <p className="mt-1 text-right text-[10px] text-emerald-100">
            {formatDateTime(msg.created_at)}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-start">
      <div className="w-full max-w-3xl space-y-3 rounded-2xl rounded-tl-sm border border-slate-200 bg-white p-4 text-sm text-slate-900 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 font-semibold text-indigo-700">
              <Bot className="h-3.5 w-3.5" />
              FinSight AI
            </span>
            {msg.intent ? <Badge tone={intentTone(msg.intent)}>{msg.intent}</Badge> : null}
            <Badge tone={msg.grounded ? "emerald" : "amber"}>
              {msg.grounded ? "Grounded" : "Unverified"}
            </Badge>
            {msg.confidence ? <Badge tone="neutral">{msg.confidence} conf</Badge> : null}
          </div>
          <span className="text-[11px] text-slate-400">{formatDateTime(msg.created_at)}</span>
        </div>

        <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
          {msg.content}
        </div>

        {msg.needs_clarification && msg.clarification_questions.length > 0 ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs">
            <p className="font-semibold text-amber-900">Quick clarification options:</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {msg.clarification_questions.map((cq) => (
                <button
                  key={cq}
                  onClick={() => onClarificationClick(cq)}
                  className="cursor-pointer rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-left text-amber-900 transition hover:bg-amber-100"
                >
                  {cq}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {msg.warnings.length > 0 ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            {msg.warnings.join(" · ")}
          </div>
        ) : null}

        {msg.citations.length > 0 ? (
          <div className="space-y-1.5 rounded-xl border border-indigo-100 bg-indigo-50/50 p-3 text-xs">
            <p className="flex items-center gap-1 font-semibold text-indigo-900">
              <BookOpen className="h-3.5 w-3.5" />
              Document Citations ({msg.citations.length})
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {msg.citations.map((c) => (
                <div
                  key={`${c.citation_label}-${c.chunk_id}`}
                  className="rounded-lg border border-indigo-200/70 bg-white p-2.5"
                >
                  <p className="font-semibold text-indigo-700">
                    [{c.citation_label}] {c.document_title}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {c.section_type}
                    {c.page_number ? ` · p.${c.page_number}` : ""}
                  </p>
                  <p className="mt-1 line-clamp-2 text-slate-600">{c.excerpt}</p>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {(msg.used_tools.length > 0 || msg.trace.length > 0) ? (
          <div className="border-t border-slate-100 pt-2 text-xs">
            <button
              onClick={() => setShowTrace((prev) => !prev)}
              className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-500 hover:text-slate-800"
            >
              <Wrench className="h-3.5 w-3.5" />
              Tools used: {msg.used_tools.join(", ") || "none"} ({msg.trace.length} step
              {msg.trace.length === 1 ? "" : "s"})
              {showTrace ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>

            {showTrace ? (
              <div className="mt-2 space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                {msg.trace.map((tr) => (
                  <div
                    key={`${tr.step}-${tr.tool_name}`}
                    className="rounded-lg border border-slate-200 bg-white p-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-slate-900">
                        Step {tr.step}: {tr.tool_name}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Badge tone={tr.data_source === "sql_ledger" ? "emerald" : "indigo"}>
                          {tr.data_source}
                        </Badge>
                        <Badge tone={tr.success ? "emerald" : "rose"}>
                          {tr.success ? "ok" : "error"}
                        </Badge>
                      </div>
                    </div>
                    <p className="mt-1 text-slate-600">{tr.source_summary}</p>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default function AssistantPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [view, setView] = useState<AssistantView>("chat");
  const [banner, setBanner] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [question, setQuestion] = useState("");
  const [lastTurnTurnsUsed, setLastTurnTurnsUsed] = useState<number | null>(null);

  // Observability / Eval / Tools state
  const [toolResult, setToolResult] = useState<ToolInvocationResult | null>(null);
  const [evalReport, setEvalReport] = useState<AgentEvalReportResponse | null>(null);

  const conversationsQuery = useQuery({
    queryKey: ["assistant-conversations", user?.id, includeArchived],
    queryFn: () => listConversations({ include_archived: includeArchived, limit: 50 }),
  });

  const activeConvQuery = useQuery({
    queryKey: ["assistant-conversation-detail", selectedConvId],
    queryFn: () => getConversation(selectedConvId!),
    enabled: Boolean(selectedConvId),
  });

  const metricsQuery = useQuery({
    queryKey: ["ai-metrics", user?.id],
    queryFn: () => getAIMetrics(),
    enabled: view === "observability",
  });

  const toolsQuery = useQuery({
    queryKey: ["ai-tools-catalog"],
    queryFn: () => listAiTools(),
    enabled: view === "observability",
  });

  const mcpQuery = useQuery({
    queryKey: ["mcp-manifest", user?.email],
    queryFn: () => getMcpManifest(),
    enabled: view === "observability",
  });

  const newConvMutation = useMutation({
    mutationFn: () => createConversation(null),
    onSuccess: (conv) => {
      setSelectedConvId(conv.id);
      setLastTurnTurnsUsed(0);
      void queryClient.invalidateQueries({ queryKey: ["assistant-conversations"] });
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Could not create conversation.",
      });
    },
  });

  const archiveConvMutation = useMutation({
    mutationFn: (convId: string) => archiveConversation(convId),
    onSuccess: (archived) => {
      if (selectedConvId === archived.id) {
        setSelectedConvId(null);
      }
      setBanner({ tone: "ok", text: `Archived "${archived.title}".` });
      void queryClient.invalidateQueries({ queryKey: ["assistant-conversations"] });
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Archive failed.",
      });
    },
  });

  const chatMutation = useMutation({
    mutationFn: (text: string) =>
      chatWithAssistant({
        question: text,
        conversation_id: selectedConvId,
        include_trace: true,
      }),
    onSuccess: (res) => {
      setQuestion("");
      setSelectedConvId(res.conversation_id);
      setLastTurnTurnsUsed(res.history_turns_used);
      setBanner(null);
      void queryClient.invalidateQueries({ queryKey: ["assistant-conversations"] });
      void queryClient.invalidateQueries({
        queryKey: ["assistant-conversation-detail", res.conversation_id],
      });
      void queryClient.invalidateQueries({ queryKey: ["ai-metrics"] });
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Assistant request failed.",
      });
    },
  });

  const invokeToolMutation = useMutation({
    mutationFn: (toolName: string) => invokeAiTool(toolName, {}),
    onSuccess: (res) => {
      setToolResult(res);
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Tool execution failed.",
      });
    },
  });

  const evalSuiteMutation = useMutation({
    mutationFn: () => runAgentEvaluationSuite(),
    onSuccess: (res) => {
      setEvalReport(res);
    },
    onError: (err) => {
      setBanner({
        tone: "err",
        text: err instanceof ApiClientError ? err.message : "Evaluation run failed.",
      });
    },
  });

  const conversations = conversationsQuery.data?.items ?? [];
  const activeMessages = activeConvQuery.data?.messages ?? [];

  function submitQuestion(textToSend?: string) {
    const trimmed = (textToSend ?? question).trim();
    if (!trimmed || chatMutation.isPending) return;
    chatMutation.mutate(trimmed);
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    submitQuestion();
  }

  return (
    <AppShell
      title="AI Financial Assistant"
      subtitle="Multi-turn LangGraph agent grounded on SQL ledger truth and citation-backed document RAG."
      actions={
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={view === "chat" ? "primary" : "outline"}
            onClick={() => setView("chat")}
          >
            <MessageSquare className="h-4 w-4" />
            Chat Workspace
          </Button>
          <Button
            size="sm"
            variant={view === "observability" ? "secondary" : "outline"}
            onClick={() => setView("observability")}
          >
            <Activity className="h-4 w-4" />
            Tools, MCP &amp; Eval
          </Button>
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

        {view === "chat" ? (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left Sidebar: Conversations */}
            <Card className="lg:col-span-4 xl:col-span-3">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle>Conversations</CardTitle>
                  <Button
                    size="sm"
                    variant="outline"
                    loading={newConvMutation.isPending}
                    onClick={() => newConvMutation.mutate()}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New
                  </Button>
                </div>
                <label className="mt-1 flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-500">
                  <input
                    type="checkbox"
                    checked={includeArchived}
                    onChange={(e) => setIncludeArchived(e.target.checked)}
                  />
                  Show archived threads
                </label>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {conversationsQuery.isLoading ? (
                  <LoadingSkeleton className="h-40 w-full" />
                ) : conversations.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-slate-500">
                    Ask a question to start your first persistent financial conversation.
                  </p>
                ) : (
                  <div className="max-h-[32rem] space-y-1.5 overflow-y-auto pr-1">
                    {conversations.map((conv) => {
                      const active = selectedConvId === conv.id;
                      return (
                        <div
                          key={conv.id}
                          onClick={() => {
                            setSelectedConvId(conv.id);
                            setLastTurnTurnsUsed(null);
                          }}
                          className={`group flex cursor-pointer items-start justify-between gap-2 rounded-xl border p-2.5 transition ${
                            active
                              ? "border-emerald-300 bg-emerald-50"
                              : "border-slate-200 bg-slate-50/40 hover:bg-slate-50"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900">{conv.title}</p>
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              {formatRelativeTime(conv.last_message_at ?? conv.created_at)}
                              {conv.is_archived ? " · archived" : ""}
                            </p>
                          </div>
                          {!conv.is_archived ? (
                            <button
                              title="Archive conversation"
                              onClick={(e) => {
                                e.stopPropagation();
                                archiveConvMutation.mutate(conv.id);
                              }}
                              className="cursor-pointer rounded p-1 text-slate-400 opacity-70 hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100"
                            >
                              <Archive className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Right Main Chat Area */}
            <Card className="flex min-h-[38rem] flex-col justify-between lg:col-span-8 xl:col-span-9">
              <CardHeader className="border-b border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-emerald-600" />
                      {activeConvQuery.data?.title ?? "New FinSight Session"}
                    </CardTitle>
                    <CardDescription>
                      Answers are computed via read-only SQL tools &amp; hybrid pgvector RAG — never
                      hallucinated numbers.
                    </CardDescription>
                  </div>
                  {lastTurnTurnsUsed !== null ? (
                    <Badge tone="indigo">Memory: {lastTurnTurnsUsed} prior turns</Badge>
                  ) : null}
                </div>
              </CardHeader>

              <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-4">
                {/* Message Thread */}
                <div className="flex-1 space-y-4 overflow-y-auto pr-1">
                  {!selectedConvId || (activeMessages.length === 0 && !activeConvQuery.isLoading) ? (
                    <div className="space-y-4 py-6">
                      <EmptyState
                        icon={<Bot className="h-5 w-5" />}
                        title="Ask anything about your money or statements"
                        description="FinSight AI routes questions to SQL ledger tools for exact totals and pgvector RAG for policy, fee, and statement details."
                      />
                      <div className="grid gap-2 sm:grid-cols-2">
                        {STARTER_PROMPTS.map((prompt) => (
                          <button
                            key={prompt}
                            onClick={() => submitQuestion(prompt)}
                            className="cursor-pointer rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-left text-xs font-medium text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50/60 hover:text-slate-900"
                          >
                            {prompt}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : activeConvQuery.isLoading ? (
                    <LoadingSkeleton className="h-64 w-full" />
                  ) : (
                    activeMessages.map((msg) => (
                      <AssistantMessageBubble
                        key={msg.id}
                        msg={msg}
                        onClarificationClick={(q) => submitQuestion(q)}
                      />
                    ))
                  )}

                  {chatMutation.isPending ? (
                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 text-xs text-indigo-800">
                      Running LangGraph SQL &amp; RAG tools...
                    </div>
                  ) : null}
                </div>

                {/* Composer */}
                <form
                  onSubmit={handleFormSubmit}
                  className="flex flex-col gap-2 border-t border-slate-200 pt-3 sm:flex-row"
                >
                  <Input
                    className="h-10 flex-1"
                    placeholder="Ask a financial question (e.g. 'How much did I spend on Food & Dining last month?')"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    disabled={chatMutation.isPending}
                  />
                  <Button
                    type="submit"
                    className="h-10 px-5"
                    loading={chatMutation.isPending}
                    disabled={!question.trim()}
                  >
                    <Send className="h-4 w-4" />
                    Send
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        ) : (
          /* Tools, MCP & AI Observability View */
          <div className="space-y-6">
            {/* Metrics Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {metricsQuery.isLoading ? (
                <>
                  <LoadingSkeleton className="h-24" />
                  <LoadingSkeleton className="h-24" />
                  <LoadingSkeleton className="h-24" />
                  <LoadingSkeleton className="h-24" />
                </>
              ) : metricsQuery.data ? (
                <>
                  <Card>
                    <CardContent className="pt-5">
                      <p className="text-xs text-slate-500">Agent Runs</p>
                      <p className="mt-1 text-xl font-bold text-slate-900">
                        {metricsQuery.data.total_agent_runs}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {metricsQuery.data.total_tool_calls} total tool calls
                      </p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-5">
                      <p className="text-xs text-slate-500">Mean Latency</p>
                      <p className="mt-1 text-xl font-bold text-indigo-600">
                        {Math.round(metricsQuery.data.mean_latency_ms)} ms
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {metricsQuery.data.clarifications_requested} clarifications
                      </p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-5">
                      <p className="text-xs text-slate-500">Safety Guards Triggered</p>
                      <p className="mt-1 text-xl font-bold text-emerald-600">
                        {metricsQuery.data.prompt_injections_blocked}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Prompt injections blocked
                      </p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-5">
                      <div className="flex items-center justify-between">
                        <p className="text-xs text-slate-500">Errors &amp; Rate Limits</p>
                        <ShieldAlert className="h-4 w-4 text-amber-600" />
                      </div>
                      <p className="mt-1 text-xl font-bold text-slate-900">
                        {metricsQuery.data.timeouts_or_errors + metricsQuery.data.rate_limits_triggered}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {metricsQuery.data.tool_failures} tool failures
                      </p>
                    </CardContent>
                  </Card>
                </>
              ) : null}
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              {/* Registered AI Tools & Quick Test */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Wrench className="h-4 w-4 text-indigo-600" />
                    Read-Only AI Financial Tools ({toolsQuery.data?.total ?? 0})
                  </CardTitle>
                  <CardDescription>
                    Tenant-isolated SQL &amp; RAG tools shared by LangGraph and the MCP server.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  {toolsQuery.isLoading ? (
                    <LoadingSkeleton className="h-40 w-full" />
                  ) : (
                    <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                      {(toolsQuery.data?.tools ?? []).map((t) => (
                        <div
                          key={t.name}
                          className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-semibold text-slate-900">
                                {t.name}
                              </span>
                              <Badge tone={t.data_source === "sql_ledger" ? "emerald" : "indigo"}>
                                {t.data_source}
                              </Badge>
                            </div>
                            <p className="mt-1 text-slate-600">{t.description}</p>
                          </div>
                          {["get_account_balances", "get_credit_cards_summary", "get_spending_summary", "get_upcoming_recurring"].includes(
                            t.name,
                          ) ? (
                            <Button
                              size="sm"
                              variant="outline"
                              loading={invokeToolMutation.isPending}
                              onClick={() => invokeToolMutation.mutate(t.name)}
                            >
                              <Play className="h-3 w-3" />
                              Run
                            </Button>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  )}

                  {toolResult ? (
                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3">
                      <p className="font-semibold text-indigo-900">
                        {toolResult.tool_name} — {toolResult.source_summary}
                      </p>
                      <pre className="mt-2 max-h-48 overflow-auto rounded bg-white p-2.5 font-mono text-[11px] text-slate-800">
                        {JSON.stringify(toolResult.data, null, 2)}
                      </pre>
                    </div>
                  ) : null}
                </CardContent>
              </Card>

              {/* MCP Manifest & Evaluation Benchmark */}
              <div className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Cpu className="h-4 w-4 text-emerald-600" />
                      FinSight MCP Server Capabilities
                    </CardTitle>
                    <CardDescription>
                      Live manifest exposed at `GET /api/v1/mcp/manifest` for external AI clients.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="text-xs">
                    {mcpQuery.isLoading ? (
                      <LoadingSkeleton className="h-24 w-full" />
                    ) : mcpQuery.data ? (
                      <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <p className="font-semibold text-slate-900">
                          Tools: {mcpQuery.data.tools?.length ?? 0} · Resources:{" "}
                          {mcpQuery.data.resources?.length ?? 0} · Prompts:{" "}
                          {mcpQuery.data.prompts?.length ?? 0}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {(mcpQuery.data.tools ?? []).map((t) => (
                            <Badge key={t.name} tone="neutral">
                              {t.name}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <CardTitle className="flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-indigo-600" />
                          Agent Reliability Benchmark
                        </CardTitle>
                        <CardDescription>
                          Execute curated SQL, RAG &amp; clarification test scenarios against live
                          data.
                        </CardDescription>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={evalSuiteMutation.isPending}
                        onClick={() => evalSuiteMutation.mutate()}
                      >
                        Run Suite
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="text-xs">
                    {evalReport ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-3 gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-center">
                          <div>
                            <p className="text-[11px] text-slate-500">Pass Rate</p>
                            <p className="font-bold text-emerald-700">
                              {Math.round(evalReport.pass_rate * 100)}% ({evalReport.passed_cases}/
                              {evalReport.total_cases})
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-slate-500">Tool Recall</p>
                            <p className="font-bold text-slate-900">
                              {Math.round(evalReport.mean_tool_recall * 100)}%
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-slate-500">Avg Latency</p>
                            <p className="font-bold text-slate-900">
                              {Math.round(evalReport.mean_latency_ms)} ms
                            </p>
                          </div>
                        </div>
                        <div className="max-h-48 space-y-1.5 overflow-y-auto">
                          {evalReport.case_results.map((c) => (
                            <div
                              key={c.case_id}
                              className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2"
                            >
                              <div className="min-w-0 pr-2">
                                <p className="truncate font-medium text-slate-900">{c.question}</p>
                                <p className="text-[11px] text-slate-500">
                                  {c.actual_intent} · {c.actual_tools.join(", ") || "no tools"}
                                </p>
                              </div>
                              <Badge tone={c.passed ? "emerald" : "rose"}>
                                {c.passed ? "PASS" : "FAIL"}
                              </Badge>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <p className="text-slate-500">
                        Click <strong>Run Suite</strong> to verify intent routing, tool selection,
                        and grounding behavior.
                      </p>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

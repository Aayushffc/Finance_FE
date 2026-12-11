"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Archive,
  Bot,
  CheckCircle2,
  Coins,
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

import { AssistantMessageBubble } from "@/components/assistant/AssistantMessageBubble";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/providers/AppProviders";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { formatRelativeTime } from "@/lib/utils";
import type { AgentEvalReportResponse, ToolInvocationResult } from "@/types/api";

type AssistantView = "chat" | "observability";

function conversationTitle(conv: { title: string; context_summary: Record<string, unknown> }): string {
  if (conv.title !== "Financial Assistant Chat") return conv.title;
  const firstQuestion = conv.context_summary.last_question;
  if (typeof firstQuestion !== "string" || !firstQuestion.trim()) return "New chat";
  const compact = firstQuestion.replace(/\s+/g, " ").trim();
  return compact.length <= 72 ? compact : `${compact.slice(0, 69).trimEnd()}...`;
}

const STARTER_PROMPTS = [
  "What is my total liquid balance vs credit card debt right now?",
  "How much did I spend this month by category and top merchants?",
  "Check my credit card utilization and upcoming payment due dates",
  "Summarize my recurring bills, subscriptions, and 30-day cashflow forecast",
];

export default function AssistantPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [view, setView] = useState<AssistantView>("chat");
  const [banner, setBanner] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [question, setQuestion] = useState("");
  const [lastTurnTurnsUsed, setLastTurnTurnsUsed] = useState<number | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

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
      if (res.agent_response.used_tools.includes("record_transaction")) {
        void queryClient.invalidateQueries({ queryKey: ["transactions"] });
        void queryClient.invalidateQueries({ queryKey: ["accounts-list"] });
        void queryClient.invalidateQueries({ queryKey: ["accounts-summary"] });
        void queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
      }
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

  const threadTokens = useMemo(() => {
    let input = 0;
    let output = 0;
    let total = 0;
    for (const m of activeMessages) {
      input += m.input_tokens ?? 0;
      output += m.output_tokens ?? 0;
      total += m.total_tokens ?? (m.input_tokens ?? 0) + (m.output_tokens ?? 0);
    }
    return { input, output, total };
  }, [activeMessages]);

  useEffect(() => {
    if (view === "chat" && activeMessages.length > 0) {
      threadEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [view, activeMessages.length, chatMutation.isPending]);

  function submitQuestion(textToSend?: string) {
    const trimmed = (textToSend ?? question).trim();
    if (!trimmed || chatMutation.isPending) return;
    chatMutation.mutate(trimmed);
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    submitQuestion();
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submitQuestion();
    }
  }

  return (
    <AppShell
      title="AI Financial Assistant"
      subtitle="Ask questions about your accounts, ledger cashflow, and imported statements."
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
            Tools, Tokens &amp; Eval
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
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Left Sidebar: Conversations */}
            <Card className="flex flex-col lg:col-span-4 xl:col-span-3">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base">Conversations</CardTitle>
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
                  <div className="max-h-[34rem] space-y-1.5 overflow-y-auto pr-1">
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
                              ? "border-emerald-300 bg-emerald-50/90 shadow-2xs"
                              : "border-slate-200/80 bg-slate-50/70 hover:border-slate-300 hover:bg-slate-50"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900">{conversationTitle(conv)}</p>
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
            <Card className="flex h-[calc(100vh-14rem)] min-h-[36rem] max-h-[50rem] flex-col justify-between lg:col-span-8 xl:col-span-9">
              <CardHeader className="shrink-0 border-b border-slate-100 py-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Sparkles className="h-4 w-4 text-emerald-600" />
                      {activeConvQuery.data ? conversationTitle(activeConvQuery.data) : "New chat"}
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Computed via read-only SQL tools &amp; hybrid pgvector RAG with GFM tables and
                      token accounting.
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {threadTokens.total > 0 ? (
                      <Badge tone="neutral">
                        <Coins className="mr-1 h-3 w-3 text-emerald-600" />
                        Thread: {threadTokens.input.toLocaleString()} in ·{" "}
                        {threadTokens.output.toLocaleString()} out (
                        {threadTokens.total.toLocaleString()})
                      </Badge>
                    ) : null}
                    {lastTurnTurnsUsed !== null ? (
                      <Badge tone="neutral">Memory: {lastTurnTurnsUsed} prior turns</Badge>
                    ) : null}
                  </div>
                </div>
              </CardHeader>

              <CardContent className="flex min-h-0 flex-1 flex-col justify-between gap-3 pt-4">
                {/* Message Thread */}
                <div className="min-h-0 flex-1 space-y-4 overflow-y-auto rounded-xl border border-slate-200/80 bg-slate-50/90 p-3 sm:p-4">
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
                    activeMessages.map((msg, idx) => (
                      <AssistantMessageBubble
                        key={msg.id}
                        msg={msg}
                        isLatest={idx === activeMessages.length - 1}
                        onClarificationClick={(q) => submitQuestion(q)}
                      />
                    ))
                  )}

                  {chatMutation.isPending ? (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 text-xs text-emerald-900">
                      Running LangGraph SQL &amp; RAG tools...
                    </div>
                  ) : null}
                  <div ref={threadEndRef} />
                </div>

                {/* Composer */}
                <form
                  onSubmit={handleFormSubmit}
                  className="flex shrink-0 items-end gap-2 border-t border-slate-200 pt-3"
                >
                  <textarea
                    rows={1}
                    placeholder="Ask a financial question (Enter to send, Shift+Enter for new line)..."
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    onKeyDown={handleKeyDown}
                    disabled={chatMutation.isPending}
                    className="min-h-[42px] max-h-32 flex-1 resize-y rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:bg-slate-50"
                  />
                  <Button
                    type="submit"
                    className="h-[42px] shrink-0 px-5"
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
          /* Tools, Token Telemetry, MCP & AI Observability View */
          <div className="space-y-6">
            {/* Metrics Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {metricsQuery.isLoading ? (
                <>
                  <LoadingSkeleton className="h-24" />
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
                      <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
                        {metricsQuery.data.total_agent_runs}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {metricsQuery.data.total_tool_calls} total tool calls
                      </p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-5">
                      <div className="flex items-center justify-between">
                        <p className="text-xs text-slate-500">Token Usage</p>
                        <Coins className="h-4 w-4 text-indigo-600" />
                      </div>
                      <p className="mt-1 text-xl font-bold tabular-nums text-indigo-600">
                        {(metricsQuery.data.total_tokens ?? 0).toLocaleString()}
                      </p>
                      <p className="text-[11px] tabular-nums text-slate-500">
                        {(metricsQuery.data.total_input_tokens ?? 0).toLocaleString()} in ·{" "}
                        {(metricsQuery.data.total_output_tokens ?? 0).toLocaleString()} out
                      </p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-5">
                      <p className="text-xs text-slate-500">Mean Latency</p>
                      <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
                        {Math.round(metricsQuery.data.mean_latency_ms)} ms
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {metricsQuery.data.clarifications_requested} clarifications
                      </p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-5">
                      <p className="text-xs text-slate-500">Safety Guards</p>
                      <p className="mt-1 text-xl font-bold tabular-nums text-emerald-600">
                        {metricsQuery.data.prompt_injections_blocked}
                      </p>
                      <p className="text-[11px] text-slate-400">Prompt injections blocked</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-5">
                      <div className="flex items-center justify-between">
                        <p className="text-xs text-slate-500">Errors &amp; Limits</p>
                        <ShieldAlert className="h-4 w-4 text-amber-600" />
                      </div>
                      <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
                        {metricsQuery.data.timeouts_or_errors +
                          metricsQuery.data.rate_limits_triggered}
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
                          {[
                            "get_account_balances",
                            "get_credit_cards_summary",
                            "get_spending_summary",
                            "get_upcoming_recurring",
                          ].includes(t.name) ? (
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
                                {c.failure_reasons.length ? (
                                  <p className="mt-1 line-clamp-2 text-[11px] text-rose-700" title={c.failure_reasons.join(" ")}>
                                    {c.failure_reasons.join(" ")}
                                  </p>
                                ) : null}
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

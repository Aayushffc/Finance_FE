"use client";

import { useState } from "react";
import {
  BookOpen,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  Copy,
  Wrench,
} from "lucide-react";

import { MarkdownContent } from "@/components/assistant/MarkdownContent";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/utils";
import type { ConversationMessageItem } from "@/types/api";

interface AssistantMessageBubbleProps {
  msg: ConversationMessageItem;
  isLatest?: boolean;
  onClarificationClick: (q: string) => void;
}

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

export function AssistantMessageBubble({
  msg,
  isLatest = false,
  onClarificationClick,
}: AssistantMessageBubbleProps) {
  const [showTrace, setShowTrace] = useState(false);
  const [copied, setCopied] = useState(false);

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

  const inTok = msg.input_tokens ?? 0;
  const outTok = msg.output_tokens ?? 0;
  const totTok = msg.total_tokens ?? inTok + outTok;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure in insecure contexts.
    }
  };

  return (
    <div className="flex justify-start">
      <div className="w-full max-w-3xl space-y-3 rounded-2xl rounded-tl-sm border border-slate-200/90 bg-white p-4 text-sm text-slate-900 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
              <span className="flex h-5 w-5 items-center justify-center rounded-md bg-emerald-50 text-emerald-600">
                <Bot className="h-3.5 w-3.5" />
              </span>
              FinSight AI
            </span>
            <Badge tone={msg.grounded ? "emerald" : "amber"}>
              {msg.grounded ? "Grounded" : "Unverified"}
            </Badge>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <span
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] tabular-nums text-slate-600"
              title="Prompt (input) / Completion (output) / Total LLM tokens"
            >
              <Coins className="h-3 w-3 text-emerald-600" />
              In {inTok.toLocaleString()} · Out {outTok.toLocaleString()}
              {totTok > 0 ? ` (${totTok.toLocaleString()})` : ""}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              title="Copy answer"
              className="cursor-pointer rounded p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
            <span>{formatDateTime(msg.created_at)}</span>
          </div>
        </div>

        <MarkdownContent content={msg.content} />

        {isLatest &&
        msg.needs_clarification &&
        msg.clarification_questions.length > 0 &&
        (msg.clarification_questions.length > 1 ||
          msg.clarification_questions[0].trim() !== msg.content.trim()) ? (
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

        {msg.used_tools.length > 0 || msg.trace.length > 0 || msg.intent || msg.confidence ? (
          <div className="space-y-2 border-t border-slate-100 pt-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {msg.used_tools.length > 0 || msg.trace.length > 0 ? (
                <button
                  onClick={() => setShowTrace((prev) => !prev)}
                  className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-500 hover:text-slate-800"
                >
                  <Wrench className="h-3.5 w-3.5" />
                  Tools used: {msg.used_tools.join(", ") || "none"} ({msg.trace.length} step
                  {msg.trace.length === 1 ? "" : "s"})
                  {showTrace ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
              ) : (
                <span />
              )}

              <div className="flex flex-wrap items-center gap-1.5">
                {msg.intent ? <Badge tone={intentTone(msg.intent)}>{msg.intent}</Badge> : null}
                {msg.confidence ? <Badge tone="neutral">{msg.confidence} conf</Badge> : null}
              </div>
            </div>

            {showTrace && (msg.used_tools.length > 0 || msg.trace.length > 0) ? (
              <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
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
                        <Badge tone={tr.data_source === "sql_ledger" ? "emerald" : "neutral"}>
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

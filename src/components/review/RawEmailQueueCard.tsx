"use client";

import Link from "next/link";
import { CheckCircle2, FileSearch, FileText, Paperclip, SlidersHorizontal, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dropdown, type DropdownOption } from "@/components/ui/dropdown";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import type {
  AttachmentInspectionResponse,
  FinancialAccountItem,
  RawFinancialRecordDetail,
} from "@/types/api";

interface RawEmailQueueCardProps {
  record: RawFinancialRecordDetail;
  accounts: FinancialAccountItem[];
  matchedAccount: FinancialAccountItem | null;
  pickedAccountId: string;
  onPickAccount: (accountId: string) => void;
  defaultCurrency: string;
  expanded: boolean;
  onToggleExpand: () => void;
  onQuickApprove: (accountId: string) => void;
  onEdit: (chosenAccountId?: string) => void;
  onIgnore: () => void;
  quickApproving?: boolean;
  ignoring?: boolean;
  inspectedAttachments: Record<string, AttachmentInspectionResponse>;
  inspectingAttachment?: boolean;
  onInspectAttachment: (attachmentId: string) => void;
}

function toneForStatus(status: string): "emerald" | "indigo" | "amber" | "rose" | "neutral" {
  switch (status) {
    case "confirmed":
    case "auto_confirmed":
    case "linked":
    case "processed":
      return "emerald";
    case "suggested":
    case "extracted":
    case "classified":
      return "indigo";
    case "fetched":
    case "pending":
    case "awaiting_password":
      return "amber";
    case "rejected":
    case "failed":
      return "rose";
    default:
      return "neutral";
  }
}

export function RawEmailQueueCard({
  record,
  accounts,
  matchedAccount,
  pickedAccountId,
  onPickAccount,
  defaultCurrency,
  expanded,
  onToggleExpand,
  onQuickApprove,
  onEdit,
  onIgnore,
  quickApproving = false,
  ignoring = false,
  inspectedAttachments,
  inspectingAttachment = false,
  onInspectAttachment,
}: RawEmailQueueCardProps) {
  const ext = record.extracted_payload ?? {};
  const isStatementOrBill =
    record.classification === "statement" || record.classification === "bill_reminder";
  const isIgnored = record.processing_status === "ignored";
  const isLinked = record.processing_status === "linked";
  const isActionable = record.processing_status === "extracted" && !isStatementOrBill;

  const amountVal = ext.amount ? Number(ext.amount) : 0;
  const hasValidAmount = Number.isFinite(amountVal) && amountVal > 0;
  const resolvedAccountId = matchedAccount?.id ?? pickedAccountId;
  const resolvedAccount = accounts.find((a) => a.id === resolvedAccountId) ?? null;

  const merchantLabel =
    typeof ext.merchant_name === "string" && ext.merchant_name.trim()
      ? ext.merchant_name.trim()
      : null;

  const accountOptions: DropdownOption<string>[] = accounts.map((a) => ({
    value: a.id,
    label: a.name,
    description: `${a.account_type}${a.masked_number ? ` · ${a.masked_number}` : ""}`,
  }));

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs shadow-2xs">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-1.5">
          {/* Status + Classification + Amount + Destination Account badges */}
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={toneForStatus(record.processing_status)}>
              {record.processing_status}
            </Badge>
            <Badge tone={isStatementOrBill ? "neutral" : "indigo"}>{record.classification}</Badge>

            {hasValidAmount ? (
              <Badge tone={ext.direction === "credit" ? "emerald" : "rose"}>
                {ext.direction === "credit" ? "+" : "-"}
                {formatCurrency(
                  String(ext.amount),
                  typeof ext.currency === "string" ? ext.currency : defaultCurrency,
                )}
              </Badge>
            ) : !isStatementOrBill && !isIgnored ? (
              <Badge tone="amber">No transaction amount</Badge>
            ) : null}

            {isStatementOrBill ? (
              <Badge tone="indigo">Statement / Bill Notice</Badge>
            ) : isActionable && resolvedAccount ? (
              <Badge tone="emerald">
                → Post to {resolvedAccount.name}
              </Badge>
            ) : isActionable && ext.account_hint ? (
              <Badge tone="amber">Unlinked hint XX{String(ext.account_hint)}</Badge>
            ) : isActionable ? (
              <Badge tone="amber">Pick destination account</Badge>
            ) : null}

            {record.attachments.length > 0 ? (
              <Badge tone="neutral">
                <Paperclip className="mr-1 h-3 w-3" />
                {record.attachments.length} attachment{record.attachments.length > 1 ? "s" : ""}
              </Badge>
            ) : null}
          </div>

          <div>
            <p className="truncate text-sm font-semibold text-slate-900">
              {merchantLabel ? `${merchantLabel} — ` : ""}
              {record.subject || "(No subject)"}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-slate-500">
              {record.sender} · {formatDateTime(record.received_at)}
            </p>
          </div>
        </div>

        {/* Action controls */}
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {isActionable && !matchedAccount && accounts.length > 0 ? (
            <div className="w-48">
              <Dropdown
                value={pickedAccountId}
                onChange={onPickAccount}
                options={accountOptions}
                placeholder="Choose account..."
              />
            </div>
          ) : null}

          {isStatementOrBill ? (
            <Link href={record.attachments.length > 0 ? "/statements" : "/documents"}>
              <Button size="sm" variant="outline">
                <FileText className="h-3.5 w-3.5 text-indigo-600" />
                Open in {record.attachments.length > 0 ? "Statements" : "Documents"}
              </Button>
            </Link>
          ) : null}

          {isActionable && hasValidAmount && resolvedAccountId ? (
            <Button
              size="sm"
              loading={quickApproving}
              onClick={() => onQuickApprove(resolvedAccountId)}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Approve
            </Button>
          ) : null}

          {isActionable ? (
            <Button
              size="sm"
              variant="outline"
              disabled={accounts.length === 0}
              onClick={() => onEdit(resolvedAccountId || undefined)}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Edit
            </Button>
          ) : null}

          {!isIgnored && !isLinked ? (
            <Button
              size="sm"
              variant="ghost"
              title="Ignore junk/promotional email"
              loading={ignoring}
              onClick={onIgnore}
              className="text-slate-500 hover:bg-rose-50 hover:text-rose-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Ignore
            </Button>
          ) : null}

          <Button size="sm" variant="ghost" onClick={onToggleExpand}>
            {expanded ? "Hide" : "Details"}
          </Button>
        </div>
      </div>

      {expanded ? (
        <div className="mt-3 space-y-3 border-t border-slate-100 pt-3">
          {record.snippet ? (
            <p className="rounded-lg bg-slate-50 p-2.5 text-slate-700">{record.snippet}</p>
          ) : null}
          {record.extracted_payload ? (
            <pre className="overflow-x-auto rounded-lg border border-emerald-200 bg-emerald-50/40 p-2.5 font-mono text-[11px] text-slate-800">
              {JSON.stringify(record.extracted_payload, null, 2)}
            </pre>
          ) : null}
          {record.attachments.length > 0 ? (
            <div className="space-y-2">
              {record.attachments.map((att) => {
                const inspected = inspectedAttachments[att.id];
                return (
                  <div
                    key={att.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-slate-900">{att.filename}</p>
                        <p className="text-[11px] text-slate-500">
                          {att.mime_type} · {att.file_size} bytes
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Link href="/statements">
                          <Button size="sm" variant="outline">
                            Import Statement
                          </Button>
                        </Link>
                        {att.gmail_attachment_id ? (
                          <Button
                            size="sm"
                            variant="outline"
                            loading={inspectingAttachment}
                            onClick={() => onInspectAttachment(att.id)}
                          >
                            <FileSearch className="h-3.5 w-3.5 text-indigo-600" />
                            Inspect
                          </Button>
                        ) : null}
                      </div>
                    </div>
                    {inspected ? (
                      <div className="mt-2 rounded-md bg-indigo-50/70 p-2 text-[11px] text-slate-700">
                        Format: <strong>{inspected.detected_format}</strong> · Readable:{" "}
                        <strong>{inspected.parser_readable ? "Yes" : "No"}</strong>
                        {inspected.password_hint ? ` · Hint: ${inspected.password_hint}` : ""}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

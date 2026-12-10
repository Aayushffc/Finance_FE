"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileCheck2,
  Lock,
  Paperclip,
  Sparkles,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { EmptyState, LoadingSkeleton } from "@/components/ui/state-views";
import {
  ApiClientError,
  listEmailAttachments,
  openEmailAttachmentInTab,
} from "@/lib/api";
import { previewAttachmentStatementImport } from "@/lib/statementImportApi";
import { formatDateTime } from "@/lib/utils";
import type {
  EmailAttachmentDocumentItem,
  FinancialAccountItem,
  StatementImportPreviewResponse,
} from "@/types/api";

interface GmailStatementsPanelProps {
  userId?: string;
  accounts: FinancialAccountItem[];
  onPreviewLoaded: (preview: StatementImportPreviewResponse, password?: string) => void;
  onError: (msg: string) => void;
}

export function GmailStatementsPanel({
  userId,
  onPreviewLoaded,
  onError,
}: GmailStatementsPanelProps) {
  const [passwords, setPasswords] = useState<Record<string, string>>({});
  const [offset, setOffset] = useState(0);
  const limit = 10;

  const attachmentsQuery = useQuery({
    queryKey: ["email-attachments-for-statements", userId, offset],
    queryFn: () => listEmailAttachments({ limit, offset }),
  });

  const openPdfMutation = useMutation({
    mutationFn: ({ att, password }: { att: EmailAttachmentDocumentItem; password?: string }) =>
      openEmailAttachmentInTab(att.id, password),
    onError: (err) => {
      onError(err instanceof ApiClientError ? err.message : "Could not open statement PDF.");
    },
  });

  const previewMutation = useMutation({
    mutationFn: ({
      att,
      password,
    }: {
      att: EmailAttachmentDocumentItem;
      password?: string;
    }) =>
      previewAttachmentStatementImport(att.id, {
        account_id: null,
        password: password?.trim() || null,
        use_llm: true,
      }),
    onSuccess: (res, vars) => {
      onPreviewLoaded(res, vars.password?.trim() || undefined);
    },
    onError: (err) => {
      onError(
        err instanceof ApiClientError ? err.message : "Could not preview Gmail statement PDF.",
      );
    },
  });

  const pdfAttachments = (attachmentsQuery.data?.items ?? []).filter(
    (att) =>
      att.mime_type.toLowerCase() === "application/pdf" ||
      att.filename.toLowerCase().endsWith(".pdf"),
  );
  const total = attachmentsQuery.data?.total ?? 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Paperclip className="h-4 w-4 text-indigo-600" />
          Synced Gmail Statement PDFs ({total})
        </CardTitle>
        <CardDescription>
          Click Preview &amp; Import to parse transactions, detect the matching bank or credit card
          automatically, and reconcile balances.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {attachmentsQuery.isLoading ? (
          <LoadingSkeleton className="h-28 w-full" />
        ) : pdfAttachments.length === 0 ? (
          <EmptyState
            icon={<Paperclip className="h-5 w-5" />}
            title="No synced Gmail PDF attachments on this page"
            description="PDF statements synced from Gmail will appear here ready to open or import."
          />
        ) : (
          <>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
              {pdfAttachments.map((att) => {
                const needsPassword =
                  att.is_password_protected || att.processing_status === "awaiting_password";
                const isProcessed = att.processing_status === "processed";
                const isPreviewingThis =
                  previewMutation.isPending && previewMutation.variables?.att.id === att.id;
                const isOpeningThis =
                  openPdfMutation.isPending && openPdfMutation.variables?.att.id === att.id;

                return (
                  <div
                    key={att.id}
                    className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-slate-900">
                          {att.filename}
                        </span>
                        <Badge tone={isProcessed ? "emerald" : needsPassword ? "amber" : "neutral"}>
                          {att.processing_status}
                        </Badge>
                        {needsPassword ? (
                          <Badge tone="amber">
                            <Lock className="mr-1 h-3 w-3" />
                            Locked
                          </Badge>
                        ) : null}
                      </div>
                      <p className="truncate text-xs text-slate-500">
                        {att.email_subject ?? "Email attachment"}
                        {att.received_at ? ` · ${formatDateTime(att.received_at)}` : ""}
                      </p>
                      {att.password_hint ? (
                        <p className="text-[11px] font-medium text-amber-800">
                          Hint: {att.password_hint}
                        </p>
                      ) : null}
                      {att.error_message ? (
                        <p className="text-[11px] text-rose-700">{att.error_message}</p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                      <Input
                        type="password"
                        className="h-9 w-44 text-xs"
                        placeholder={needsPassword ? "PDF Password *" : "Password (optional)"}
                        value={passwords[att.id] ?? ""}
                        onChange={(e) =>
                          setPasswords((prev) => ({ ...prev, [att.id]: e.target.value }))
                        }
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        loading={isOpeningThis}
                        onClick={() =>
                          openPdfMutation.mutate({
                            att,
                            password: passwords[att.id],
                          })
                        }
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Open PDF
                      </Button>
                      <Button
                        size="sm"
                        variant={isProcessed ? "outline" : "primary"}
                        loading={isPreviewingThis}
                        onClick={() =>
                          previewMutation.mutate({
                            att,
                            password: passwords[att.id],
                          })
                        }
                      >
                        {isProcessed ? (
                          <>
                            <FileCheck2 className="h-3.5 w-3.5 text-emerald-600" />
                            Re-Preview
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-3.5 w-3.5" />
                            Preview &amp; Import
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>

            {total > limit ? (
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                <span className="tabular-nums">
                  Showing {offset + 1}&ndash;{Math.min(offset + limit, total)} of {total}
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={offset === 0}
                    onClick={() => setOffset((prev) => Math.max(0, prev - limit))}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Previous
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={offset + limit >= total}
                    onClick={() => setOffset((prev) => prev + limit)}
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}

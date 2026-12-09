"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileCheck2, Lock, MailCheck, Paperclip, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { EmptyState, LoadingSkeleton } from "@/components/ui/state-views";
import {
  ApiClientError,
  ingestEmailAttachment,
  listEmailAttachments,
  promoteDocumentsBatch,
} from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import type { EmailAttachmentDocumentItem } from "@/types/api";

interface EmailAttachmentsPanelProps {
  userId?: string;
  onSuccessMessage: (msg: string, documentId?: string) => void;
  onErrorMessage: (msg: string) => void;
}

function attStatusTone(status: string): "emerald" | "amber" | "rose" | "indigo" | "neutral" {
  switch (status) {
    case "processed":
      return "emerald";
    case "awaiting_password":
      return "amber";
    case "failed":
      return "rose";
    default:
      return "indigo";
  }
}

export function EmailAttachmentsPanel({
  userId,
  onSuccessMessage,
  onErrorMessage,
}: EmailAttachmentsPanelProps) {
  const queryClient = useQueryClient();
  const [passwords, setPasswords] = useState<Record<string, string>>({});

  const attachmentsQuery = useQuery({
    queryKey: ["email-attachments-for-docs", userId],
    queryFn: () => listEmailAttachments({ limit: 50 }),
  });

  const promoteEmailsMutation = useMutation({
    mutationFn: () => promoteDocumentsBatch({ limit: 100, auto_index: true }),
    onSuccess: (res) => {
      onSuccessMessage(
        `Scanned ${res.scanned} synced emails: promoted ${res.promoted} statement/bill email(s), ${res.unchanged} unchanged, ${res.skipped_noise} noise skipped (${res.embedded_chunks} chunks embedded).`,
        res.documents[0]?.id,
      );
      void queryClient.invalidateQueries({ queryKey: ["documents-list"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
    },
    onError: (err) => {
      onErrorMessage(err instanceof ApiClientError ? err.message : "Batch email promotion failed.");
    },
  });

  const ingestAttachmentMutation = useMutation({
    mutationFn: ({ att, password }: { att: EmailAttachmentDocumentItem; password?: string }) =>
      ingestEmailAttachment(att.id, {
        password: password?.trim() || null,
        auto_index: true,
      }),
    onSuccess: (res, vars) => {
      setPasswords((prev) => {
        const next = { ...prev };
        delete next[vars.att.id];
        return next;
      });
      onSuccessMessage(
        res.skipped
          ? `Skipped "${vars.att.filename}": ${res.skip_reason ?? "filtered as noise"}`
          : `Indexed "${vars.att.filename}" (${res.document?.chunk_count ?? 0} chunks, ${res.embedded_chunks} embedded). Raw file discarded after parsing.`,
        res.document?.id,
      );
      void queryClient.invalidateQueries({ queryKey: ["email-attachments-for-docs"] });
      void queryClient.invalidateQueries({ queryKey: ["documents-list"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
    },
    onError: (err) => {
      onErrorMessage(
        err instanceof ApiClientError ? err.message : "Could not parse email attachment.",
      );
      void queryClient.invalidateQueries({ queryKey: ["email-attachments-for-docs"] });
    },
  });

  const attachments = attachmentsQuery.data?.items ?? [];

  return (
    <Card className="border-slate-200">
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Paperclip className="h-4 w-4 text-indigo-600" />
              Gmail Synced Attachments &amp; Statements ({attachmentsQuery.data?.total ?? 0})
            </CardTitle>
            <CardDescription>
              Email sync stores Gmail attachment pointers (`email_attachments`) without saving binary
              files. Click Import to parse/decrypt in memory and index into RAG.
            </CardDescription>
          </div>
          <Button
            size="sm"
            variant="secondary"
            loading={promoteEmailsMutation.isPending}
            onClick={() => promoteEmailsMutation.mutate()}
          >
            <MailCheck className="h-4 w-4" />
            Auto-Import Statement &amp; Bill Emails
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {attachmentsQuery.isLoading ? (
          <LoadingSkeleton className="h-28 w-full" />
        ) : attachments.length === 0 ? (
          <EmptyState
            icon={<Paperclip className="h-5 w-5" />}
            title="No synced Gmail attachments found"
            description="Attachments detected during Gmail sync (like PDF statements and invoices) will appear here ready for 1-click RAG indexing."
          />
        ) : (
          <div className="space-y-2.5 text-xs">
            {attachments.map((att) => {
              const needsPassword =
                att.is_password_protected || att.processing_status === "awaiting_password";
              const isProcessed = att.processing_status === "processed";
              const isPendingThis =
                ingestAttachmentMutation.isPending &&
                ingestAttachmentMutation.variables?.att.id === att.id;

              return (
                <div
                  key={att.id}
                  className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-semibold text-slate-900">{att.filename}</span>
                      <Badge tone={attStatusTone(att.processing_status)}>
                        {att.processing_status}
                      </Badge>
                      {needsPassword ? (
                        <Badge tone="amber">
                          <Lock className="mr-1 h-3 w-3" />
                          Password Locked
                        </Badge>
                      ) : null}
                      <span className="text-[11px] text-slate-400">
                        {Math.max(1, Math.round(att.file_size / 1024))} KB · {att.mime_type}
                      </span>
                    </div>

                    {att.email_subject ? (
                      <p className="truncate text-[11px] text-slate-600">
                        From email: <span className="font-medium">{att.email_subject}</span>
                        {att.received_at ? ` · ${formatDateTime(att.received_at)}` : ""}
                      </p>
                    ) : null}

                    {att.error_message ? (
                      <p className="text-[11px] text-amber-800">{att.error_message}</p>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {!isProcessed ? (
                      <Input
                        type="password"
                        className="h-8 w-44 text-xs"
                        placeholder={needsPassword ? "Enter PDF password" : "Password (if locked)"}
                        value={passwords[att.id] ?? ""}
                        onChange={(e) =>
                          setPasswords((prev) => ({ ...prev, [att.id]: e.target.value }))
                        }
                      />
                    ) : null}
                    <Button
                      size="sm"
                      variant={isProcessed ? "outline" : "primary"}
                      loading={isPendingThis}
                      onClick={() =>
                        ingestAttachmentMutation.mutate({
                          att,
                          password: passwords[att.id],
                        })
                      }
                    >
                      {isProcessed ? (
                        <>
                          <FileCheck2 className="h-3.5 w-3.5 text-emerald-600" />
                          Re-Index
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5" />
                          Parse &amp; Index
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

import type { ReactNode } from "react";

import { AlertTriangle, Inbox, X } from "lucide-react";

import { cn } from "@/lib/utils";

export function LoadingSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("animate-pulse rounded-lg bg-slate-200/70", className)} />
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300/80 bg-slate-50/70 px-6 py-10 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-500 shadow-2xs ring-1 ring-slate-200">
        {icon ?? <Inbox className="h-5 w-5" />}
      </div>
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-md text-xs text-slate-500">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorAlert({
  title = "Something went wrong",
  message,
  action,
  onDismiss,
}: {
  title?: string;
  message: string;
  action?: ReactNode;
  onDismiss?: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50/80 p-4 text-rose-900 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
        <div>
          <p className="text-sm font-semibold">{title}</p>
          <p className="mt-0.5 text-xs text-rose-700">{message}</p>
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss error message"
          className="ml-auto shrink-0 rounded-md p-1 text-rose-600 hover:bg-rose-100"
        >
          <X className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}

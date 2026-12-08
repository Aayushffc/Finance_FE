import Link from "next/link";
import { ArrowRight, Layers } from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export function ModuleShellPage({
  title,
  subtitle,
  batchLabel,
  summary,
}: {
  title: string;
  subtitle: string;
  batchLabel: string;
  summary: string;
}) {
  return (
    <AppShell title={title} subtitle={subtitle}>
      <Card className="mx-auto max-w-2xl">
        <CardContent className="space-y-4 p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
            <Layers className="h-6 w-6" />
          </div>
          <p className="text-xs font-semibold tracking-wider text-indigo-600 uppercase">
            {batchLabel}
          </p>
          <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
          <p className="text-sm text-slate-600">{summary}</p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link href="/">
              <Button variant="outline">Back to Dashboard</Button>
            </Link>
            <Link href="/connections">
              <Button>
                Manage Connections &amp; Sync
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </AppShell>
  );
}

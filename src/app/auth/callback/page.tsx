"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2, Sparkles } from "lucide-react";

import { useAuth } from "@/components/providers/AppProviders";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ErrorAlert } from "@/components/ui/state-views";

function GoogleCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { applyTokenSession } = useAuth();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusText, setStatusText] = useState("Completing Google Sign-In...");

  useEffect(() => {
    const queryError = searchParams.get("gmail_error");
    if (queryError) {
      setErrorMsg(queryError);
      return;
    }

    const rawHash = window.location.hash.startsWith("#")
      ? window.location.hash.slice(1)
      : window.location.hash;
    const hashParams = new URLSearchParams(rawHash);
    const token = hashParams.get("token");

    if (!token) {
      setErrorMsg("No authentication token was received from the Google callback.");
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        setStatusText("Signing you into FinSight AI and saving your Gmail connection...");
        await applyTokenSession(token);
        if (!cancelled) {
          router.replace("/connections?welcome=1");
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error ? err.message : "Failed to verify signed-in session.",
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [applyTokenSession, router, searchParams]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <Card className="w-full max-w-md">
        <CardContent className="space-y-4 p-6 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600 text-white">
            <Sparkles className="h-5 w-5" />
          </div>
          {errorMsg ? (
            <>
              <ErrorAlert title="Google Sign-In Failed" message={errorMsg} />
              <Link href="/login" className="inline-block">
                <Button variant="outline">Back to Sign In</Button>
              </Link>
            </>
          ) : (
            <div className="space-y-2 py-2">
              <div className="flex items-center justify-center gap-2 text-sm font-semibold text-slate-900">
                <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
                {statusText}
              </div>
              <p className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                OAuth credentials encrypted with Fernet at rest
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function GoogleAuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
          Loading callback...
        </div>
      }
    >
      <GoogleCallbackContent />
    </Suspense>
  );
}

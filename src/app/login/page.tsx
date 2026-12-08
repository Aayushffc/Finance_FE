"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, CheckCircle2, Lock, Mail, ShieldCheck, Sparkles, User } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { useAuth } from "@/components/providers/AppProviders";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { ErrorAlert } from "@/components/ui/state-views";
import { ApiClientError, startGoogleLogin } from "@/lib/api";

const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

const registerSchema = z.object({
  full_name: z.string().min(2, "Enter your name").max(150),
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  default_currency: z.enum(["INR", "USD", "EUR", "GBP"]),
  timezone: z.string().min(2),
});

type LoginFormValues = z.infer<typeof loginSchema>;
type RegisterFormValues = z.infer<typeof registerSchema>;

export default function LoginPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading, login, register } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);

  const loginForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const registerForm = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      full_name: "",
      email: "",
      password: "",
      default_currency: "INR",
      timezone: "Asia/Kolkata",
    },
  });

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace("/");
    }
  }, [isLoading, isAuthenticated, router]);

  async function onSubmitLogin(values: LoginFormValues) {
    setErrorMsg(null);
    try {
      await login(values.email, values.password);
      router.replace("/");
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : "Failed to sign in.");
    }
  }

  async function onSubmitRegister(values: RegisterFormValues) {
    setErrorMsg(null);
    try {
      await register(values);
      router.replace("/connections");
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : "Failed to create account.");
    }
  }

  async function handleGoogleSignIn() {
    setErrorMsg(null);
    setGoogleLoading(true);
    try {
      const nextUrl = `${window.location.origin}/auth/callback`;
      const res = await startGoogleLogin({ nextUrl });
      window.location.assign(res.authorization_url);
    } catch (err) {
      setGoogleLoading(false);
      setErrorMsg(
        err instanceof ApiClientError ? err.message : "Failed to initiate Google Sign-In.",
      );
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto grid min-h-screen max-w-6xl items-center gap-10 px-4 py-10 lg:grid-cols-2 lg:px-8">
        {/* Left Fintech Value Panel */}
        <div className="hidden space-y-6 lg:block">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
            <Sparkles className="h-3.5 w-3.5" />
            AI-Powered Personal Finance Ledger
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            Understand your finances with verified numbers and document citations.
          </h1>
          <p className="text-sm leading-relaxed text-slate-600">
            FinSight AI connects securely to Gmail, normalizes and reconciles your transactions,
            parses bank statements strictly in memory, and answers multi-step questions with full
            provenance.
          </p>

          <div className="grid gap-3 pt-2">
            {[
              "SQL-accurate spending totals, card cycles, and recurring forecasts",
              "Read-only Gmail OAuth sync with Fernet-encrypted credentials at rest",
              "Hybrid pgvector + full-text RAG over statements with [C#] page citations",
              "LangGraph assistant with prompt-injection & cross-tenant guardrails",
            ].map((item) => (
              <div
                key={item}
                className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span className="text-xs font-medium text-slate-700">{item}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right Auth Card */}
        <Card className="mx-auto w-full max-w-md border-slate-200/90 shadow-sm">
          <CardContent className="space-y-5 p-6 sm:p-8">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-indigo-600 text-white">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">FinSight AI</p>
                  <p className="text-xs text-slate-500">
                    {mode === "login" ? "Welcome back" : "Create your workspace"}
                  </p>
                </div>
              </div>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setMode("login");
                  }}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition ${
                    mode === "login" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setMode("register");
                  }}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition ${
                    mode === "register" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                  }`}
                >
                  Sign Up
                </button>
              </div>
            </div>

            {errorMsg ? <ErrorAlert message={errorMsg} /> : null}

            <Button
              type="button"
              variant="outline"
              size="lg"
              loading={googleLoading}
              onClick={handleGoogleSignIn}
              className="w-full border-slate-300 font-semibold text-slate-800 hover:bg-slate-50"
            >
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Continue with Google &amp; Connect Gmail
            </Button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-slate-200" />
              <span className="mx-3 shrink-0 text-[11px] font-medium text-slate-400 uppercase">
                Or with email
              </span>
              <div className="flex-grow border-t border-slate-200" />
            </div>

            {mode === "login" ? (
              <form onSubmit={loginForm.handleSubmit(onSubmitLogin)} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="login-email">Email</Label>
                  <div className="relative">
                    <Mail className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                    <Input
                      id="login-email"
                      type="email"
                      placeholder="you@example.com"
                      className="pl-9"
                      {...loginForm.register("email")}
                    />
                  </div>
                  {loginForm.formState.errors.email ? (
                    <p className="text-xs text-rose-600">
                      {loginForm.formState.errors.email.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="login-password">Password</Label>
                  <div className="relative">
                    <Lock className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                    <Input
                      id="login-password"
                      type="password"
                      placeholder="••••••••"
                      className="pl-9"
                      {...loginForm.register("password")}
                    />
                  </div>
                  {loginForm.formState.errors.password ? (
                    <p className="text-xs text-rose-600">
                      {loginForm.formState.errors.password.message}
                    </p>
                  ) : null}
                </div>

                <Button
                  type="submit"
                  size="lg"
                  loading={loginForm.formState.isSubmitting}
                  className="w-full"
                >
                  Sign In
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>
            ) : (
              <form onSubmit={registerForm.handleSubmit(onSubmitRegister)} className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="reg-name">Full name</Label>
                  <div className="relative">
                    <User className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                    <Input
                      id="reg-name"
                      placeholder="Aayush Soni"
                      className="pl-9"
                      {...registerForm.register("full_name")}
                    />
                  </div>
                  {registerForm.formState.errors.full_name ? (
                    <p className="text-xs text-rose-600">
                      {registerForm.formState.errors.full_name.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="reg-email">Email</Label>
                  <Input
                    id="reg-email"
                    type="email"
                    placeholder="you@example.com"
                    {...registerForm.register("email")}
                  />
                  {registerForm.formState.errors.email ? (
                    <p className="text-xs text-rose-600">
                      {registerForm.formState.errors.email.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="reg-password">Password (min 8 chars)</Label>
                  <Input
                    id="reg-password"
                    type="password"
                    placeholder="At least 8 characters"
                    {...registerForm.register("password")}
                  />
                  {registerForm.formState.errors.password ? (
                    <p className="text-xs text-rose-600">
                      {registerForm.formState.errors.password.message}
                    </p>
                  ) : null}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="reg-currency">Currency</Label>
                    <Select id="reg-currency" {...registerForm.register("default_currency")}>
                      <option value="INR">INR</option>
                      <option value="USD">USD</option>
                      <option value="EUR">EUR</option>
                      <option value="GBP">GBP</option>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="reg-tz">Timezone</Label>
                    <Select id="reg-tz" {...registerForm.register("timezone")}>
                      <option value="Asia/Kolkata">Asia/Kolkata</option>
                      <option value="UTC">UTC</option>
                      <option value="America/New_York">America/New_York</option>
                      <option value="Europe/London">Europe/London</option>
                    </Select>
                  </div>
                </div>

                <Button
                  type="submit"
                  size="lg"
                  loading={registerForm.formState.isSubmitting}
                  className="w-full"
                >
                  Create Account &amp; Continue
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

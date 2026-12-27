"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { loginSchema } from "@mediaflow/validation";
import type { z } from "zod";
import { Loader2 } from "lucide-react";
import { API_URL, apiFetch } from "@/lib/api";
import { useAuth, useToast } from "@/components/providers";

type LoginForm = z.infer<typeof loginSchema>;

function LoginContent() {
  const router = useRouter();
  const params = useSearchParams();
  const { refetchUser } = useAuth();
  const { pushToast } = useToast();
  const [serverError, setServerError] = useState<string | null>(null);

  const verifyToken = params.get("verify");
  const oauthError = params.get("error");
  const [googleEnabled, setGoogleEnabled] = useState<boolean | null>(null);

  useEffect(() => {
    apiFetch<{ googleEnabled: boolean }>("/auth/providers")
      .then((res) => setGoogleEnabled(res.googleEnabled))
      .catch(() => setGoogleEnabled(false));
  }, []);

  useEffect(() => {
    if (!oauthError) return;
    if (oauthError === "google_not_configured") {
      setServerError(
        "Google Sign-In is not configured on the backend yet. Please sign in or register using your email and password below."
      );
    } else {
      setServerError(`Sign-in error: ${oauthError.replace(/_/g, " ")}.`);
    }
  }, [oauthError]);

  useEffect(() => {
    if (!verifyToken) return;
    apiFetch("/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ token: verifyToken })
    })
      .then(() => pushToast("Email verified! You can now sign in.", "success"))
      .catch((err) => pushToast(err instanceof Error ? err.message : "Verification failed.", "error"));
  }, [verifyToken, pushToast]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema) });

  async function onSubmit(values: LoginForm) {
    setServerError(null);
    try {
      await apiFetch("/auth/login", { method: "POST", body: JSON.stringify(values) });
      refetchUser();
      pushToast("Welcome back to MediaFlow.", "success");
      router.push("/dashboard");
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Sign-in failed.");
    }
  }

  return (
    <div className="mx-auto max-w-md py-12">
      <div className="mf-card rounded-3xl p-6 sm:p-8">
        <h1 className="text-2xl font-black tracking-tight">Log in to MediaFlow</h1>
        <p className="mt-1.5 text-sm text-[var(--mf-muted)]">
          Access your workspace, job history, and private cloud files.
        </p>

        {serverError && (
          <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200">
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
          <label className="block text-sm font-bold">
            Email address
            <input
              type="email"
              autoComplete="email"
              className="mf-input mt-1.5 font-normal"
              {...register("email")}
            />
            {errors.email && <span className="mt-1 block text-xs text-red-600">{errors.email.message}</span>}
          </label>

          <label className="block text-sm font-bold">
            <span className="flex items-center justify-between">
              Password
              <Link href="/auth/forgot-password" className="text-xs font-semibold text-[var(--mf-blue)] hover:underline">
                Forgot password?
              </Link>
            </span>
            <input
              type="password"
              autoComplete="current-password"
              className="mf-input mt-1.5 font-normal"
              {...register("password")}
            />
            {errors.password && <span className="mt-1 block text-xs text-red-600">{errors.password.message}</span>}
          </label>

          <button
            type="submit"
            disabled={isSubmitting}
            className="mf-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold disabled:opacity-60"
          >
            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Sign in
          </button>
        </form>

        <div className="my-5 flex items-center gap-3 text-xs text-[var(--mf-muted)]">
          <div className="h-px flex-1 bg-[var(--mf-line)]" />
          OR
          <div className="h-px flex-1 bg-[var(--mf-line)]" />
        </div>

        {googleEnabled ? (
          <a
            href={`${API_URL}/auth/google`}
            className="mf-focus flex w-full items-center justify-center rounded-xl border border-[var(--mf-line)] bg-[var(--mf-panel)] py-2.5 text-sm font-bold hover:border-[var(--mf-blue)]"
          >
            Continue with Google
          </a>
        ) : (
          <button
            type="button"
            disabled
            className="flex w-full cursor-not-allowed items-center justify-center rounded-xl border border-[var(--mf-line)] bg-[var(--mf-bg)] py-2.5 text-xs font-semibold text-[var(--mf-muted)] opacity-80"
          >
            Google Sign-In unavailable (use email &amp; password above)
          </button>
        )}

        <p className="mt-6 text-center text-xs text-[var(--mf-muted)]">
          New to MediaFlow?{" "}
          <Link href="/auth/register" className="font-bold text-[var(--mf-blue)] hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="py-16 text-center text-sm text-[var(--mf-muted)]">Loading…</div>}>
      <LoginContent />
    </Suspense>
  );
}

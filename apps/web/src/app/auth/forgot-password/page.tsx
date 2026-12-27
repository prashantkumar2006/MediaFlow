"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useToast } from "@/components/providers";

function ForgotContent() {
  const params = useSearchParams();
  const router = useRouter();
  const { pushToast } = useToast();
  const token = params.get("token");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function handleRequest(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const res = await apiFetch<{ message: string }>("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email })
      });
      setMsg(res.message);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Could not send reset link.");
    } finally {
      setBusy(false);
    }
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await apiFetch("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, password })
      });
      pushToast("Password updated. Please sign in.", "success");
      router.push("/auth/login");
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Reset failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md py-12">
      <div className="mf-card rounded-3xl p-6 sm:p-8">
        <h1 className="text-2xl font-black tracking-tight">
          {token ? "Choose a new password" : "Reset your password"}
        </h1>
        <p className="mt-1.5 text-sm text-[var(--mf-muted)]">
          {token
            ? "Enter a strong new password (10+ characters, mixed case, number)."
            : "We'll send a one-hour password reset link if your email is registered."}
        </p>

        {msg && (
          <div role="status" className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
            {msg}
          </div>
        )}
        {err && (
          <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200">
            {err}
          </div>
        )}

        {token ? (
          <form onSubmit={(e) => void handleReset(e)} className="mt-6 space-y-4">
            <label className="block text-sm font-bold">
              New password
              <input
                type="password"
                required
                minLength={10}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mf-input mt-1.5 font-normal"
              />
            </label>
            <button type="submit" disabled={busy} className="mf-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              Update password
            </button>
          </form>
        ) : (
          <form onSubmit={(e) => void handleRequest(e)} className="mt-6 space-y-4">
            <label className="block text-sm font-bold">
              Email address
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mf-input mt-1.5 font-normal"
              />
            </label>
            <button type="submit" disabled={busy} className="mf-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              Send reset link
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-xs text-[var(--mf-muted)]">
          <Link href="/auth/login" className="font-bold text-[var(--mf-blue)] hover:underline">
            Back to login
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={<div className="py-16 text-center text-sm text-[var(--mf-muted)]">Loading…</div>}>
      <ForgotContent />
    </Suspense>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { registerSchema } from "@mediaflow/validation";
import type { z } from "zod";
import { Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth, useToast } from "@/components/providers";

type RegisterForm = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const { refetchUser } = useAuth();
  const { pushToast } = useToast();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema)
  });

  async function onSubmit(values: RegisterForm) {
    setServerError(null);
    try {
      await apiFetch("/auth/register", { method: "POST", body: JSON.stringify(values) });
      refetchUser();
      pushToast("Account created! Check your email to verify.", "success");
      router.push("/dashboard");
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Registration failed.");
    }
  }

  return (
    <div className="mx-auto max-w-md py-12">
      <div className="mf-card rounded-3xl p-6 sm:p-8">
        <h1 className="text-2xl font-black tracking-tight">Create your account</h1>
        <p className="mt-1.5 text-sm text-[var(--mf-muted)]">
          Start free with 10 daily processing jobs and private temporary storage.
        </p>

        {serverError && (
          <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200">
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
          <label className="block text-sm font-bold">
            Full name
            <input type="text" autoComplete="name" className="mf-input mt-1.5 font-normal" {...register("fullName")} />
            {errors.fullName && <span className="mt-1 block text-xs text-red-600">{errors.fullName.message}</span>}
          </label>

          <label className="block text-sm font-bold">
            Email address
            <input type="email" autoComplete="email" className="mf-input mt-1.5 font-normal" {...register("email")} />
            {errors.email && <span className="mt-1 block text-xs text-red-600">{errors.email.message}</span>}
          </label>

          <label className="block text-sm font-bold">
            Password
            <input type="password" autoComplete="new-password" className="mf-input mt-1.5 font-normal" {...register("password")} />
            <span className="mt-1 block text-[11px] font-normal text-[var(--mf-muted)]">
              Min 10 characters with uppercase, lowercase, and a number.
            </span>
            {errors.password && <span className="mt-1 block text-xs text-red-600">{errors.password.message}</span>}
          </label>

          <label className="flex cursor-pointer items-start gap-2.5 text-xs text-[var(--mf-muted)]">
            <input type="checkbox" className="mt-0.5 accent-[#1685e8]" {...register("acceptTerms")} />
            <span>
              I agree to the{" "}
              <Link href="/legal/terms" className="font-bold text-[var(--mf-blue)] underline">
                Terms &amp; Conditions
              </Link>{" "}
              and{" "}
              <Link href="/legal/privacy" className="font-bold text-[var(--mf-blue)] underline">
                Privacy Policy
              </Link>.
            </span>
          </label>
          {errors.acceptTerms && <span className="block text-xs text-red-600">{errors.acceptTerms.message}</span>}

          <label className="flex cursor-pointer items-start gap-2.5 text-xs text-[var(--mf-muted)]">
            <input type="checkbox" className="mt-0.5 accent-[#1685e8]" {...register("consentDataProcessing")} />
            <span>
              I consent to processing my account and uploaded media files strictly for delivering
              MediaFlow services (per India DPDP Act 2023).
            </span>
          </label>
          {errors.consentDataProcessing && (
            <span className="block text-xs text-red-600">{errors.consentDataProcessing.message}</span>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="mf-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold disabled:opacity-60"
          >
            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Create free account
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-[var(--mf-muted)]">
          Already have an account?{" "}
          <Link href="/auth/login" className="font-bold text-[var(--mf-blue)] hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}

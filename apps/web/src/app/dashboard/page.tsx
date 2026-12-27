"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Activity, HardDrive, Plus, Sparkles } from "lucide-react";
import { formatBytes } from "@mediaflow/shared";
import type { JobStatus } from "@mediaflow/types";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/components/providers";
import { JobStatusBadge } from "@/components/status-badge";

interface UsageSummary {
  plan: { tier: string; planName: string; dailyJobLimit: number; storageQuotaMb: number };
  todayJobsUsed: number;
  todayJobsRemaining: number;
  storageUsedBytes: number;
  storageQuotaBytes: number;
  totalJobsAllTime: number;
}

interface JobsList {
  items: Array<{
    id: string;
    platformName: string | null;
    toolCategory: string;
    sourceType: string;
    status: JobStatus;
    stage: string;
    createdAt: string;
  }>;
}

export default function DashboardPage() {
  const { user, loading } = useAuth();

  const usageQuery = useQuery({
    queryKey: ["usage-summary"],
    queryFn: () => apiFetch<UsageSummary>("/usage/summary"),
    enabled: Boolean(user)
  });

  const jobsQuery = useQuery({
    queryKey: ["my-jobs"],
    queryFn: () => apiFetch<JobsList>("/processing/jobs?page=1&pageSize=10"),
    enabled: Boolean(user)
  });

  if (loading) {
    return <div className="py-16 text-center text-sm text-[var(--mf-muted)]">Loading dashboard…</div>;
  }

  if (!user) {
    return (
      <div className="mf-card mx-auto my-14 max-w-lg rounded-3xl p-8 text-center">
        <h1 className="text-2xl font-black">Sign in required</h1>
        <p className="mt-2 text-sm text-[var(--mf-muted)]">
          Log in to view your processing quota, storage usage, and job history.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/auth/login" className="mf-btn-primary rounded-xl px-5 py-2.5 text-sm font-bold">
            Log in
          </Link>
          <Link href="/auth/register" className="rounded-xl border border-[var(--mf-line)] px-5 py-2.5 text-sm font-bold">
            Register
          </Link>
        </div>
      </div>
    );
  }

  const u = usageQuery.data;

  return (
    <div className="py-10">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-black tracking-tight">Welcome, {user.fullName}</h1>
          <p className="mt-1 text-sm text-[var(--mf-muted)]">
            Manage your active media processing jobs, storage quota, and account settings.
          </p>
        </div>
        <Link
          href="/workspace?platform=upload&category=AUDIO"
          className="mf-btn-primary inline-flex items-center gap-2 self-start rounded-xl px-5 py-2.5 text-sm font-bold"
        >
          <Plus className="h-4 w-4" />
          New job
        </Link>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="mf-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-bold text-[var(--mf-muted)]">
            <span>ACTIVE PLAN</span>
            <Sparkles className="h-4 w-4 text-[var(--mf-blue)]" />
          </div>
          <p className="mt-2 text-2xl font-black">{u?.plan.planName ?? user.planTier}</p>
          <Link href="/pricing" className="mt-2 inline-block text-xs font-bold text-[var(--mf-blue)] hover:underline">
            Manage subscription →
          </Link>
        </div>

        <div className="mf-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-bold text-[var(--mf-muted)]">
            <span>DAILY JOBS</span>
            <Activity className="h-4 w-4 text-[var(--mf-blue)]" />
          </div>
          <p className="mt-2 text-2xl font-black">
            {u ? `${u.todayJobsUsed} / ${u.plan.dailyJobLimit}` : "—"}
          </p>
          <p className="mt-2 text-xs text-[var(--mf-muted)]">
            {u ? `${u.todayJobsRemaining} remaining today (UTC)` : "Checking usage…"}
          </p>
        </div>

        <div className="mf-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-bold text-[var(--mf-muted)]">
            <span>TEMP STORAGE</span>
            <HardDrive className="h-4 w-4 text-[var(--mf-blue)]" />
          </div>
          <p className="mt-2 text-2xl font-black">
            {u ? formatBytes(u.storageUsedBytes) : "—"}
          </p>
          <p className="mt-2 text-xs text-[var(--mf-muted)]">
            {u ? `of ${u.plan.storageQuotaMb} MB quota` : "Checking storage…"}
          </p>
        </div>
      </div>

      <section className="mf-card mt-8 rounded-3xl p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold">Recent jobs</h2>
          <Link href="/history" className="text-xs font-bold text-[var(--mf-blue)] hover:underline">
            Full usage &amp; download history →
          </Link>
        </div>

        {jobsQuery.isLoading ? (
          <div className="mt-4 h-28 animate-pulse rounded-xl bg-[var(--mf-bg)]" />
        ) : !jobsQuery.data?.items.length ? (
          <div className="mt-5 rounded-2xl border border-dashed border-[var(--mf-line)] p-8 text-center">
            <p className="text-sm font-bold">No processing jobs yet</p>
            <p className="mt-1 text-xs text-[var(--mf-muted)]">
              Upload an authorized file or inspect an official platform URL to begin.
            </p>
            <Link href="/workspace" className="mf-btn-primary mt-4 inline-block rounded-xl px-4 py-2 text-xs font-bold">
              Open workspace
            </Link>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--mf-line)] text-xs text-[var(--mf-muted)]">
                  <th className="pb-2.5 font-bold">Platform / Tool</th>
                  <th className="pb-2.5 font-bold">Status</th>
                  <th className="pb-2.5 font-bold">Stage</th>
                  <th className="pb-2.5 font-bold">Created</th>
                  <th className="pb-2.5 text-right font-bold">Action</th>
                </tr>
              </thead>
              <tbody>
                {jobsQuery.data.items.map((job) => (
                  <tr key={job.id} className="border-b border-[var(--mf-line)] last:border-0">
                    <td className="py-3">
                      <strong className="block text-xs">{job.platformName ?? "Upload"}</strong>
                      <span className="text-[11px] text-[var(--mf-muted)]">{job.toolCategory} • {job.sourceType}</span>
                    </td>
                    <td className="py-3"><JobStatusBadge status={job.status} /></td>
                    <td className="py-3 text-xs text-[var(--mf-muted)]">{job.stage}</td>
                    <td className="py-3 text-xs text-[var(--mf-muted)]">
                      {new Date(job.createdAt).toLocaleString()}
                    </td>
                    <td className="py-3 text-right">
                      <Link
                        href={job.status === "COMPLETED" ? `/jobs/${job.id}/result` : `/jobs/${job.id}`}
                        className="text-xs font-bold text-[var(--mf-blue)] hover:underline"
                      >
                        {job.status === "COMPLETED" ? "Result" : "Track"}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

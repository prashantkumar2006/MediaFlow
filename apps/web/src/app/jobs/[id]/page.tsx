"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, ArrowRight, Loader2, XCircle } from "lucide-react";
import type { JobProgressEvent, JobStatus } from "@mediaflow/types";
import { API_URL, apiFetch } from "@/lib/api";
import { useToast } from "@/components/providers";
import { JobStatusBadge } from "@/components/status-badge";

interface JobDetailResponse {
  job: {
    id: string;
    platformName: string | null;
    toolCategory: string;
    status: JobStatus;
    progress: number | null;
    stage: string;
    errorMessage: string | null;
    createdAt: string;
  };
  history: Array<{ id: string; status: JobStatus; stage: string; progress: number | null; createdAt: string }>;
}

export default function JobProgressPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { pushToast } = useToast();
  const [liveEvent, setLiveEvent] = useState<JobProgressEvent | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["job", id],
    queryFn: () => apiFetch<JobDetailResponse>(`/processing/jobs/${id}`)
  });

  useEffect(() => {
    const source = new EventSource(`${API_URL}/processing/jobs/${id}/events`, {
      withCredentials: true
    });
    source.onmessage = (e) => {
      try {
        const evt = JSON.parse(e.data) as JobProgressEvent;
        setLiveEvent(evt);
        if (["COMPLETED", "FAILED", "CANCELLED"].includes(evt.status)) {
          source.close();
          void refetch();
        }
      } catch {
        // Ignore parse issues
      }
    };
    source.onerror = () => {
      source.close();
    };
    return () => source.close();
  }, [id, refetch]);

  const status = liveEvent?.status ?? data?.job.status ?? "WAITING";
  const stage = liveEvent?.stage ?? data?.job.stage ?? "Waiting for worker";
  const progress = liveEvent?.progress ?? data?.job.progress ?? null;

  async function handleCancel() {
    setCancelling(true);
    try {
      await apiFetch(`/processing/jobs/${id}/cancel`, { method: "POST" });
      pushToast("Job cancelled.", "info");
      void refetch();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Could not cancel job.", "error");
    } finally {
      setCancelling(false);
    }
  }

  if (isLoading) {
    return <div className="mf-card mx-auto mt-12 h-64 max-w-2xl animate-pulse rounded-3xl" />;
  }
  if (isError || !data) {
    return (
      <div className="py-16 text-center">
        <p className="text-sm font-bold text-red-600">Could not load processing job.</p>
        <Link href="/dashboard" className="mt-4 inline-block text-sm font-bold text-[var(--mf-blue)] underline">
          Return to dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl py-10">
      <div className="mf-card rounded-3xl p-6 text-center sm:p-8">
        <JobStatusBadge status={status} />
        <h1 className="mt-4 text-2xl font-black tracking-tight sm:text-3xl">
          {status === "COMPLETED"
            ? "Processing complete"
            : status === "FAILED"
              ? "Processing failed"
              : status === "CANCELLED"
                ? "Job cancelled"
                : "Processing your media"}
        </h1>
        <p className="mt-2 text-sm text-[var(--mf-muted)]">{stage}</p>

        {!["COMPLETED", "FAILED", "CANCELLED"].includes(status) && (
          <div className="mt-6">
            {progress !== null ? (
              <div>
                <div className="h-3 overflow-hidden rounded-full bg-[var(--mf-line)]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#1685e8] to-[#56b8ff] transition-all"
                    style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
                  />
                </div>
                <p className="mt-2 text-xs font-bold text-[var(--mf-blue)]">{progress}%</p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2 py-2">
                <Loader2 className="h-8 w-8 animate-spin text-[var(--mf-blue)]" />
                <p className="text-xs text-[var(--mf-muted)]">
                  Exact percentage is reported once the worker starts reporting stream progress.
                </p>
              </div>
            )}
          </div>
        )}

        {status === "FAILED" && data.job.errorMessage && (
          <div role="alert" className="mt-5 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-left text-xs text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{data.job.errorMessage}</span>
          </div>
        )}

        <div className="mt-7 flex flex-wrap justify-center gap-3">
          {status === "COMPLETED" && (
            <button
              type="button"
              onClick={() => router.push(`/jobs/${id}/result`)}
              className="mf-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold"
            >
              View result &amp; download
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
          {!["COMPLETED", "FAILED", "CANCELLED"].includes(status) && (
            <button
              type="button"
              disabled={cancelling}
              onClick={() => void handleCancel()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-4 py-2.5 text-sm font-bold text-red-600"
            >
              <XCircle className="h-4 w-4" />
              Cancel job
            </button>
          )}
          <Link
            href="/dashboard"
            className="rounded-xl border border-[var(--mf-line)] px-4 py-2.5 text-sm font-bold"
          >
            Go to dashboard
          </Link>
        </div>
      </div>

      <section className="mf-card-soft mt-6 rounded-2xl p-5">
        <h2 className="text-sm font-extrabold">Processing timeline</h2>
        <ol className="mt-3 space-y-2 text-xs">
          {data.history.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-2 border-b border-[var(--mf-line)] pb-2 last:border-0">
              <span>
                <strong>{item.stage}</strong>
                {item.progress !== null ? ` (${item.progress}%)` : ""}
              </span>
              <time className="text-[var(--mf-muted)]">
                {new Date(item.createdAt).toLocaleTimeString()}
              </time>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

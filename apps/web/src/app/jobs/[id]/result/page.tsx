"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, Download, FileText, Loader2 } from "lucide-react";
import { formatBytes, formatDuration } from "@mediaflow/shared";
import { apiFetch } from "@/lib/api";
import { useToast } from "@/components/providers";

interface JobResultResponse {
  job: {
    id: string;
    platformName: string | null;
    toolCategory: string;
    status: string;
    resultText: string | null;
    completedAt: string | null;
    expiresAt: string | null;
    outputFile: { id: string; originalName: string; mimeType: string; sizeBytes: number } | null;
    metadata: {
      title: string | null;
      author: string | null;
      durationSeconds: number | null;
      width: number | null;
      height: number | null;
      thumbnailUrl: string | null;
    } | null;
  };
}

export default function JobResultPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { pushToast } = useToast();
  const [downloading, setDownloading] = useState(false);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["job", id],
    queryFn: () => apiFetch<JobResultResponse>(`/processing/jobs/${id}`)
  });

  async function handleDownload() {
    setDownloading(true);
    try {
      const signed = await apiFetch<{ downloadUrl: string; fileName: string }>(
        `/processing/jobs/${id}/download`,
        { method: "POST" }
      );
      window.open(signed.downloadUrl, "_blank", "noopener,noreferrer");
      pushToast("Temporary signed download link generated.", "success");
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Download failed.", "error");
    } finally {
      setDownloading(false);
    }
  }

  if (isLoading) return <div className="mf-card mx-auto mt-12 h-64 max-w-2xl animate-pulse rounded-3xl" />;
  if (isError || !data) {
    return (
      <div className="py-16 text-center text-sm">
        Result not found. <Link href="/dashboard" className="font-bold text-[var(--mf-blue)] underline">Go to dashboard</Link>
      </div>
    );
  }

  const { job } = data;

  return (
    <div className="mx-auto max-w-2xl py-10">
      <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--mf-blue)] hover:underline">
        <ArrowLeft className="h-4 w-4" />
        Back to dashboard
      </Link>

      <div className="mf-card mt-5 rounded-3xl p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-tight">Your result is ready</h1>
            <p className="text-xs text-[var(--mf-muted)]">
              {job.platformName} • {job.toolCategory}
            </p>
          </div>
        </div>

        {job.metadata?.thumbnailUrl && (
          <img
            src={job.metadata.thumbnailUrl}
            alt={job.metadata.title || "Result preview"}
            className="mt-5 aspect-video w-full rounded-2xl border border-[var(--mf-line)] object-cover"
          />
        )}

        {job.outputFile && (
          <div className="mt-5 flex flex-col justify-between gap-4 rounded-2xl border border-[var(--mf-line)] bg-[var(--mf-bg)] p-4 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{job.outputFile.originalName}</p>
              <p className="text-xs text-[var(--mf-muted)]">
                {formatBytes(job.outputFile.sizeBytes)} • {job.outputFile.mimeType}
                {job.metadata?.width && job.metadata?.height
                  ? ` • ${job.metadata.width}×${job.metadata.height}`
                  : ""}
                {job.metadata?.durationSeconds
                  ? ` • ${formatDuration(job.metadata.durationSeconds)}`
                  : ""}
              </p>
            </div>
            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleDownload()}
              className="mf-btn-primary inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold disabled:opacity-60"
            >
              {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              Download
            </button>
          </div>
        )}

        {job.resultText && (
          <div className="mt-5">
            <h2 className="flex items-center gap-1.5 text-sm font-bold">
              <FileText className="h-4 w-4 text-[var(--mf-blue)]" />
              Transcript preview
            </h2>
            <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap rounded-xl border border-[var(--mf-line)] bg-[var(--mf-bg)] p-4 text-xs leading-relaxed">
              {job.resultText}
            </pre>
          </div>
        )}

        {job.expiresAt && (
          <p className="mt-5 text-xs text-[var(--mf-muted)]">
            For your privacy, temporary files expire and are automatically deleted after{" "}
            <strong>{new Date(job.expiresAt).toLocaleString()}</strong>.
          </p>
        )}
      </div>
    </div>
  );
}

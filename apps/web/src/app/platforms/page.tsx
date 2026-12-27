"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, RefreshCw, Upload } from "lucide-react";
import { PLATFORM_REGISTRY, UPLOAD_ONLY_PLATFORM } from "@mediaflow/shared";
import type { PlatformDefinition } from "@mediaflow/types";
import { apiFetch } from "@/lib/api";
import { IntegrationStatusBadge } from "@/components/status-badge";

interface PlatformsResponse {
  items: PlatformDefinition[];
  sttStatus: string;
  checkedAt: string;
}

export default function PlatformsPage() {
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["platforms"],
    queryFn: () => apiFetch<PlatformsResponse>("/platforms")
  });

  const platforms = data?.items ?? [...PLATFORM_REGISTRY, UPLOAD_ONLY_PLATFORM];

  return (
    <div className="py-10">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Supported Platforms</h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--mf-muted)]">
            Live integration status reflects which official platform API credentials and processing
            workers are currently configured on the backend.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refetch()}
          className="mf-focus inline-flex items-center gap-2 self-start rounded-xl border border-[var(--mf-line)] bg-[var(--mf-panel)] px-4 py-2 text-xs font-bold"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
          Refresh status
        </button>
      </div>

      {isError && (
        <div
          role="status"
          className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
        >
          Live backend status check is currently unreachable. Showing documented platform
          capabilities below. Start the API server to inspect live media.
        </div>
      )}

      {isLoading ? (
        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="mf-card-soft h-36 animate-pulse rounded-2xl" />
          ))}
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
          {platforms.map((p) => (
            <Link
              key={p.slug}
              href={`/platforms/${p.slug}`}
              className="mf-card group flex flex-col justify-between rounded-2xl p-5 transition hover:-translate-y-0.5 hover:border-[var(--mf-blue)]"
            >
              <div className="flex items-start gap-4">
                <span
                  aria-hidden="true"
                  className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-xl font-black text-white"
                  style={{
                    background:
                      p.slug === "instagram"
                        ? "linear-gradient(135deg,#7d42d8,#ed4c83,#ffb44d)"
                        : p.accentColor,
                    color: p.slug === "snapchat" ? "#111" : "#fff"
                  }}
                >
                  {p.slug === "upload" ? <Upload className="h-5 w-5" /> : p.glyph}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-extrabold">{p.name}</h2>
                    <IntegrationStatusBadge status={p.integrationStatus} />
                  </div>
                  <p className="mt-1 text-xs font-medium text-[var(--mf-muted)]">{p.tagline}</p>
                </div>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-[var(--mf-muted)]">{p.policyNote}</p>
              <div className="mt-4 flex items-center justify-between border-t border-[var(--mf-line)] pt-3 text-xs font-bold text-[var(--mf-blue)]">
                <span>{p.tools.length} tools available</span>
                <span className="inline-flex items-center gap-1">
                  Open tools
                  <ChevronRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

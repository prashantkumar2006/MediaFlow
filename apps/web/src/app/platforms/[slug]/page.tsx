"use client";

import { use } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, FileText, Image as ImageIcon, Music, Video } from "lucide-react";
import { getPlatformBySlug } from "@mediaflow/shared";
import type { ToolCategory } from "@mediaflow/types";
import { IntegrationStatusBadge } from "@/components/status-badge";

function ToolIcon({ category }: { category: ToolCategory }) {
  switch (category) {
    case "VIDEO":
      return <Video className="h-5 w-5" aria-hidden="true" />;
    case "AUDIO":
      return <Music className="h-5 w-5" aria-hidden="true" />;
    case "IMAGE":
      return <ImageIcon className="h-5 w-5" aria-hidden="true" />;
    case "TRANSCRIPTION":
      return <FileText className="h-5 w-5" aria-hidden="true" />;
  }
}

export default function PlatformToolsPage({
  params
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const platform = getPlatformBySlug(slug);

  if (!platform) {
    return (
      <div className="py-16 text-center">
        <h1 className="text-2xl font-extrabold">Platform not found</h1>
        <p className="mt-2 text-sm text-[var(--mf-muted)]">
          We could not find a platform matching &ldquo;{slug}&rdquo;.
        </p>
        <Link href="/platforms" className="mf-btn-primary mt-6 inline-block rounded-xl px-5 py-2.5 text-sm font-bold">
          Back to platforms
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl py-10">
      <Link
        href="/platforms"
        className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--mf-blue)] hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to platforms
      </Link>

      <div className="mt-6 text-center">
        <div className="mb-3 flex justify-center">
          <IntegrationStatusBadge status={platform.integrationStatus} />
        </div>
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{platform.name} tools</h1>
        <p className="mx-auto mt-2 max-w-xl text-sm text-[var(--mf-muted)]">{platform.tagline}</p>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {platform.tools.map((tool) => (
          <Link
            key={tool.id}
            href={`/workspace?platform=${platform.slug}&category=${tool.category}&mode=${tool.supportsUrl ? "URL" : "UPLOAD"}`}
            className="mf-card mf-focus group flex flex-col justify-between rounded-2xl p-5 transition hover:-translate-y-0.5 hover:border-[var(--mf-blue)]"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--mf-soft)] text-[var(--mf-blue)]">
                  <ToolIcon category={tool.category} />
                </div>
                <IntegrationStatusBadge status={tool.integrationStatus} />
              </div>
              <h2 className="mt-4 text-base font-extrabold">{tool.name}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--mf-muted)]">
                {tool.description}
              </p>
              <p className="mt-3 rounded-lg bg-[var(--mf-bg)] px-3 py-2 text-[11px] text-[var(--mf-muted)]">
                {tool.statusNote}
              </p>
            </div>
            <div className="mt-4 flex items-center justify-between text-xs font-bold text-[var(--mf-blue)]">
              <span>
                {tool.supportsUrl && tool.supportsUpload
                  ? "Supports URL & Upload"
                  : tool.supportsUrl
                    ? "Authorized URL"
                    : "File Upload Only"}
              </span>
              <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
            </div>
          </Link>
        ))}
      </div>

      <div className="mt-7 rounded-2xl border border-[#d8edff] bg-[#f0f8ff] p-4 text-xs leading-relaxed text-[#2c5e85] dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-200">
        <strong>Responsible use notice:</strong> {platform.policyNote} Use MediaFlow only for media
        you own, have permission to process, or are legally authorized to use.
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  ChevronRight,
  Layers,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Upload
} from "lucide-react";
import { PLATFORM_REGISTRY } from "@mediaflow/shared";
import { IntegrationStatusBadge } from "@/components/status-badge";

export default function HomePage() {
  return (
    <div className="pb-8 pt-10 sm:pt-16">
      <section className="mx-auto max-w-3xl text-center">
        <motion.span
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="inline-flex items-center gap-2 rounded-full border border-[#d5eaff] bg-[#e8f4ff] px-3.5 py-1.5 text-xs font-bold tracking-wide text-[#1476cc] dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
        >
          <span className="h-2 w-2 rounded-full bg-[#1b9cf0] shadow-[0_0_0_4px_rgba(27,156,240,0.2)]" aria-hidden="true" />
          SIMPLE • CLEAN • RESPONSIBLE
        </motion.span>

        <motion.h1
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.05 }}
          className="mt-6 text-4xl font-black leading-[1.06] tracking-[-0.04em] sm:text-6xl"
        >
          Your media tools.
          <br />
          <span className="mf-gradient-text">All in one place.</span>
        </motion.h1>

        <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-[var(--mf-muted)]">
          Inspect authorized platform metadata, preview official thumbnails, convert your own
          media files with FFmpeg, and transcribe permitted audio—with transparent status at every
          step.
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/platforms"
            className="mf-btn-primary inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-bold transition"
          >
            Explore platforms
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            href="/workspace?platform=upload&category=AUDIO"
            className="mf-focus inline-flex items-center gap-2 rounded-2xl border border-[var(--mf-line)] bg-[var(--mf-panel)] px-6 py-3.5 text-sm font-bold transition hover:border-[var(--mf-blue)]"
          >
            <Upload className="h-4 w-4 text-[var(--mf-blue)]" aria-hidden="true" />
            Upload your media
          </Link>
        </div>
      </section>

      <section id="platforms" className="mt-14 sm:mt-20">
        <div className="mb-5 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight">Choose a platform</h2>
            <p className="mt-1 text-sm text-[var(--mf-muted)]">
              Select a platform to see its legitimate, supported integrations.
            </p>
          </div>
          <Link
            href="/platforms"
            className="text-sm font-bold text-[var(--mf-blue)] hover:underline"
          >
            View live integration status →
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {PLATFORM_REGISTRY.map((p) => (
            <Link
              key={p.slug}
              href={`/platforms/${p.slug}`}
              className="mf-card-soft mf-focus group flex min-h-[96px] items-center gap-4 rounded-[20px] p-4.5 transition hover:-translate-y-0.5 hover:border-[#a8d6ff] hover:shadow-[var(--mf-shadow)]"
            >
              <span
                aria-hidden="true"
                className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-xl font-black text-white shadow-sm"
                style={{
                  background:
                    p.slug === "instagram"
                      ? "linear-gradient(135deg,#7d42d8,#ed4c83,#ffb44d)"
                      : p.accentColor,
                  color: p.slug === "snapchat" ? "#111" : "#fff"
                }}
              >
                {p.glyph}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <strong className="truncate text-[15px] font-bold">{p.name}</strong>
                </span>
                <small className="mt-0.5 block truncate text-xs text-[var(--mf-muted)]">
                  {p.tagline}
                </small>
                <span className="mt-2 inline-block">
                  <IntegrationStatusBadge status={p.integrationStatus} />
                </span>
              </span>
              <ChevronRight
                className="h-5 w-5 shrink-0 text-[var(--mf-blue)] transition group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-14 sm:mt-20">
        <div className="mb-5">
          <h2 className="text-2xl font-extrabold tracking-tight">Made to feel effortless</h2>
          <p className="mt-1 text-sm text-[var(--mf-muted)]">
            A guided SaaS experience engineered for security and speed.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <article className="mf-card-soft rounded-2xl p-5">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--mf-soft)] text-[var(--mf-blue)]">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="mt-3.5 text-base font-bold">Step-by-step guidance</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--mf-muted)]">
              Clear validation, real-time BullMQ queue status over Server-Sent Events, and helpful
              error messages at every stage.
            </p>
          </article>
          <article className="mf-card-soft rounded-2xl p-5">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--mf-soft)] text-[var(--mf-blue)]">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="mt-3.5 text-base font-bold">Honest source options</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--mf-muted)]">
              Displays only formats, thumbnails, and metadata genuinely supported by official APIs
              or your uploaded source file—never fabricated 4K/8K labels.
            </p>
          </article>
          <article className="mf-card-soft rounded-2xl p-5">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--mf-soft)] text-[var(--mf-blue)]">
              <Smartphone className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="mt-3.5 text-base font-bold">Web, PWA &amp; Android</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--mf-muted)]">
              Install directly as a Progressive Web App or run natively on Android with Capacitor,
              complete with dark mode and offline awareness.
            </p>
          </article>
        </div>
      </section>

      <section className="mf-card mt-14 flex flex-col items-start justify-between gap-4 rounded-3xl p-6 sm:flex-row sm:items-center sm:p-8">
        <div className="flex items-start gap-3.5">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[var(--mf-soft)] text-[var(--mf-blue)]">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold">Privacy-first &amp; rights-respecting</h2>
            <p className="mt-1 max-w-2xl text-sm text-[var(--mf-muted)]">
              Private object storage with presigned URLs, automatic file expiration, DPDP Act data
              export and deletion, and zero unauthorized scraping.
            </p>
          </div>
        </div>
        <Link
          href="/legal/privacy"
          className="mf-focus shrink-0 rounded-xl border border-[var(--mf-line)] px-4 py-2.5 text-sm font-bold hover:border-[var(--mf-blue)]"
        >
          Read privacy policy
        </Link>
      </section>
    </div>
  );
}

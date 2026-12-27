"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Link2,
  Loader2,
  Upload
} from "lucide-react";
import {
  formatBytes,
  formatDuration,
  PLATFORM_REGISTRY,
  UPLOAD_ONLY_PLATFORM
} from "@mediaflow/shared";
import type {
  MediaInspectionResult,
  PlatformSlug,
  SourceType,
  ToolCategory
} from "@mediaflow/types";
import { API_URL, apiFetch, ApiClientError } from "@/lib/api";
import { useAuth, useToast } from "@/components/providers";
import { IntegrationStatusBadge } from "@/components/status-badge";
import { LocalConverter } from "@/components/local-converter";

const CATEGORIES: Array<{ value: ToolCategory; label: string }> = [
  { value: "VIDEO", label: "Video" },
  { value: "AUDIO", label: "Audio" },
  { value: "IMAGE", label: "Image / Thumbnail" },
  { value: "TRANSCRIPTION", label: "Transcription" }
];

function WorkspaceContent() {
  const router = useRouter();
  const params = useSearchParams();
  const { user } = useAuth();
  const { pushToast } = useToast();

  const initialPlatform = (params.get("platform") as PlatformSlug) || "youtube";
  const initialCategory = (params.get("category") as ToolCategory) || "IMAGE";
  const initialMode = (params.get("mode") as SourceType) || (initialPlatform === "upload" ? "UPLOAD" : "URL");

  const [step, setStep] = useState(0);
  const [platform, setPlatform] = useState<PlatformSlug>(initialPlatform);
  const [category, setCategory] = useState<ToolCategory>(initialCategory);
  const [sourceType, setSourceType] = useState<SourceType>(initialMode);
  const [sourceUrl, setSourceUrl] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadedFileId, setUploadedFileId] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<string>("");
  const [inspection, setInspection] = useState<MediaInspectionResult | null>(null);
  const [selectedOptionId, setSelectedOptionId] = useState<string>("");
  const [language, setLanguage] = useState("auto");
  const [rightsAttested, setRightsAttested] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const allPlatforms = [...PLATFORM_REGISTRY, UPLOAD_ONLY_PLATFORM];

  async function handleInspect() {
    setErrorMsg(null);
    setBusy(true);
    try {
      let mediaFileId = uploadedFileId;

      if (sourceType === "UPLOAD") {
        if (!user) {
          setErrorMsg("Please sign in to upload and process your media files.");
          setBusy(false);
          return;
        }
        if (!selectedFile && !mediaFileId) {
          setErrorMsg("Choose a media file to upload first.");
          setBusy(false);
          return;
        }
        if (selectedFile && !mediaFileId) {
          setUploadProgress("Requesting secure presigned upload URL...");
          const presign = await apiFetch<{
            fileId: string;
            uploadUrl: string;
            requiredHeaders: Record<string, string>;
          }>("/storage/presign-upload", {
            method: "POST",
            body: JSON.stringify({
              fileName: selectedFile.name,
              mimeType: selectedFile.type || "video/mp4",
              sizeBytes: selectedFile.size
            })
          });

          setUploadProgress("Uploading directly to private object storage...");
          const putRes = await fetch(presign.uploadUrl, {
            method: "PUT",
            headers: presign.requiredHeaders,
            body: selectedFile
          });
          if (!putRes.ok) {
            throw new Error(`Storage upload failed (HTTP ${putRes.status}).`);
          }

          setUploadProgress("Confirming uploaded object...");
          await apiFetch(`/storage/files/${presign.fileId}/confirm`, { method: "POST" });
          mediaFileId = presign.fileId;
          setUploadedFileId(presign.fileId);
        }
      } else {
        if (!sourceUrl.trim()) {
          setErrorMsg("Please paste a valid media URL.");
          setBusy(false);
          return;
        }
      }

      setUploadProgress("Inspecting source availability...");
      const result = await apiFetch<MediaInspectionResult>("/media/inspect", {
        method: "POST",
        body: JSON.stringify({
          platform: sourceType === "UPLOAD" && platform === "upload" ? "upload" : platform,
          toolCategory: category,
          sourceType,
          sourceUrl: sourceType === "URL" ? sourceUrl.trim() : undefined,
          mediaFileId: sourceType === "UPLOAD" ? mediaFileId : undefined
        })
      });

      setInspection(result);
      const firstAvail = result.supportedOptions.find((o) => o.available);
      setSelectedOptionId(firstAvail?.id ?? "");
      setStep(1);
    } catch (err) {
      const message =
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : "Inspection failed.";
      setErrorMsg(message);
    } finally {
      setBusy(false);
      setUploadProgress("");
    }
  }

  async function handleSubmitJob() {
    if (!selectedOptionId) {
      setErrorMsg("Select an available output option.");
      return;
    }

    // Direct official YouTube thumbnail download (no queue, no Redis, no login required)
    if (
      sourceType === "URL" &&
      platform === "youtube" &&
      inspection?.externalId &&
      selectedOptionId.startsWith("thumb_")
    ) {
      const variant = selectedOptionId.replace(/^thumb_/, "");
      const dlUrl = `${API_URL}/media/thumbnail-download?videoId=${encodeURIComponent(
        inspection.externalId
      )}&variant=${encodeURIComponent(variant)}`;
      const a = document.createElement("a");
      a.href = dlUrl;
      a.download = `youtube-${inspection.externalId}-${variant}.jpg`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      pushToast(`Downloading ${variant.toUpperCase()} thumbnail…`, "success");
      return;
    }

    if (!user) {
      pushToast("Sign in to submit a processing job.", "error");
      router.push("/auth/login");
      return;
    }
    if (!rightsAttested) {
      setErrorMsg("Please confirm you own or have permission to process this media.");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ job: { id: string } }>("/processing/jobs", {
        method: "POST",
        body: JSON.stringify({
          platform,
          toolCategory: category,
          sourceType,
          sourceUrl: sourceType === "URL" ? sourceUrl.trim() : undefined,
          mediaFileId: sourceType === "UPLOAD" ? uploadedFileId : undefined,
          selectedOptionId,
          language: category === "TRANSCRIPTION" ? language : undefined,
          rightsAttested: true
        })
      });
      pushToast("Processing job queued.", "success");
      router.push(`/jobs/${res.job.id}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to submit job.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl py-10">
      <div className="mb-6 text-center">
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Media Workspace</h1>
        <p className="mt-2 text-sm text-[var(--mf-muted)]">
          Guided 3-step processing from authorized input to verified output.
        </p>
      </div>

      <div className="mf-card rounded-3xl p-5 sm:p-8">
        <div className="mb-4 flex items-center justify-between gap-2 text-xs font-bold">
          <span className="uppercase tracking-wider text-[var(--mf-muted)]">
            {platform} • {category}
          </span>
          <span className="rounded-full bg-[var(--mf-soft)] px-3 py-1 text-[var(--mf-blue)]">
            STEP {step + 1} OF 3
          </span>
        </div>

        <div className="mb-7 flex gap-2" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className={`h-1.5 flex-1 rounded-full transition ${
                i <= step ? "bg-gradient-to-r from-[#1685e8] to-[#69c3ff]" : "bg-[var(--mf-line)]"
              }`}
            />
          ))}
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {step === 0 && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block text-sm font-bold">
                Platform
                <select
                  value={platform}
                  onChange={(e) => {
                    const next = e.target.value as PlatformSlug;
                    setPlatform(next);
                    if (next === "upload" || next === "snapchat") setSourceType("UPLOAD");
                    setUploadedFileId(null);
                  }}
                  className="mf-input mt-1.5 font-medium"
                >
                  {allPlatforms.map((p) => (
                    <option key={p.slug} value={p.slug}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-sm font-bold">
                Tool category
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ToolCategory)}
                  className="mf-input mt-1.5 font-medium"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setSourceType("URL")}
                disabled={platform === "upload"}
                className={`mf-focus flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-bold transition disabled:opacity-50 ${
                  sourceType === "URL"
                    ? "border-[var(--mf-blue)] bg-[var(--mf-soft)] text-[var(--mf-blue)]"
                    : "border-[var(--mf-line)]"
                }`}
              >
                <Link2 className="h-4 w-4" />
                Authorized URL
              </button>
              <button
                type="button"
                onClick={() => setSourceType("UPLOAD")}
                className={`mf-focus flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-bold transition ${
                  sourceType === "UPLOAD"
                    ? "border-[var(--mf-blue)] bg-[var(--mf-soft)] text-[var(--mf-blue)]"
                    : "border-[var(--mf-line)]"
                }`}
              >
                <Upload className="h-4 w-4" />
                Upload File
              </button>
            </div>

            {sourceType === "URL" ? (
              <label className="block text-sm font-bold">
                Media URL
                <input
                  type="url"
                  placeholder="https://www.youtube.com/watch?v=..."
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  className="mf-input mt-1.5 font-normal"
                />
              </label>
            ) : (
              <div>
                <label className="block cursor-pointer rounded-2xl border-2 border-dashed border-[var(--mf-line)] bg-[var(--mf-bg)] p-6 text-center transition hover:border-[var(--mf-blue)]">
                  <Upload className="mx-auto h-7 w-7 text-[var(--mf-blue)]" />
                  <p className="mt-2 text-sm font-bold">
                    {selectedFile ? selectedFile.name : "Select an authorized audio, video, or image file"}
                  </p>
                  <p className="mt-1 text-xs text-[var(--mf-muted)]">
                    {selectedFile
                      ? `${formatBytes(selectedFile.size)} • ${selectedFile.type || "media"}`
                      : "MP4, MOV, WebM, MKV, MP3, M4A, WAV, PNG, JPG, WebP — private encrypted storage."}
                  </p>
                  <input
                    type="file"
                    accept="video/*,audio/*,image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      setSelectedFile(e.target.files?.[0] ?? null);
                      setUploadedFileId(null);
                    }}
                    className="sr-only"
                  />
                </label>
                {!user && (
                  <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
                    You need to <Link href="/auth/login" className="font-bold underline">sign in</Link> before uploading files.
                  </p>
                )}
              </div>
            )}

            {uploadProgress && (
              <p className="flex items-center gap-2 text-xs font-semibold text-[var(--mf-blue)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {uploadProgress}
              </p>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleInspect()}
                className="mf-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold transition disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Inspect source
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {step === 1 && inspection && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-[var(--mf-line)] bg-[var(--mf-bg)] p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-extrabold">{inspection.title}</h2>
                  <p className="mt-0.5 text-xs text-[var(--mf-muted)]">
                    {inspection.author ? `${inspection.author} • ` : ""}
                    {inspection.durationSeconds ? formatDuration(inspection.durationSeconds) : inspection.sourceType}
                  </p>
                </div>
                <IntegrationStatusBadge status={inspection.integrationStatus} />
              </div>
              <p className="mt-3 text-xs leading-relaxed text-[var(--mf-muted)]">{inspection.notice}</p>

              {inspection.thumbnails.length > 0 && (
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {inspection.thumbnails.map((t) => (
                    <div key={t.url} className="overflow-hidden rounded-xl border border-[var(--mf-line)] bg-[var(--mf-panel)]">
                      <img
                        src={t.url}
                        alt={`${inspection.title} (${t.label})`}
                        loading="lazy"
                        className="aspect-video w-full object-cover"
                      />
                      <div className="flex items-center justify-between gap-2 p-2.5 text-xs">
                        <span className="font-bold uppercase">
                          {t.label} {t.width && t.height ? `(${t.width}×${t.height})` : ""}
                        </span>
                        <a
                          href={
                            inspection.externalId
                              ? `${API_URL}/media/thumbnail-download?videoId=${encodeURIComponent(
                                  inspection.externalId
                                )}&variant=${encodeURIComponent(t.label)}`
                              : t.url
                          }
                          download
                          className="rounded-lg bg-[var(--mf-soft)] px-2.5 py-1 font-bold text-[var(--mf-blue)] hover:underline"
                        >
                          Download JPG
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {inspection.supportedOptions.length > 0 ? (
              <div>
                <h3 className="mb-2.5 text-sm font-bold">Choose an available option</h3>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {inspection.supportedOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!opt.available}
                      onClick={() => setSelectedOptionId(opt.id)}
                      className={`mf-focus rounded-xl border p-3.5 text-left transition disabled:opacity-50 ${
                        selectedOptionId === opt.id
                          ? "border-[var(--mf-blue)] bg-[var(--mf-soft)] ring-2 ring-[#1685e8]/20"
                          : "border-[var(--mf-line)] bg-[var(--mf-panel)]"
                      }`}
                    >
                      <strong className="block text-sm">{opt.label}</strong>
                      <small className="mt-0.5 block text-xs text-[var(--mf-muted)]">
                        {opt.available ? opt.detail : opt.unavailableReason || "Unavailable"}
                      </small>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-[var(--mf-line)] p-4 text-center text-sm text-[var(--mf-muted)]">
                No automated processing actions are permitted for this source right now. You can
                upload a file you own in Step 1.
              </div>
            )}

            {category === "TRANSCRIPTION" && inspection.canProcess && (
              <label className="block text-sm font-bold">
                Spoken language
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="mf-input mt-1.5 font-medium"
                >
                  <option value="auto">Auto detect</option>
                  <option value="en">English</option>
                  <option value="hi">Hindi</option>
                </select>
              </label>
            )}

            <div className="flex justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setStep(0)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--mf-line)] px-4 py-2.5 text-sm font-bold"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <button
                type="button"
                disabled={!inspection.canProcess || !selectedOptionId}
                onClick={() => setStep(2)}
                className="mf-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-bold disabled:opacity-50"
              >
                Review request
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {step === 2 && inspection && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-[var(--mf-line)] bg-[var(--mf-bg)] p-5 text-sm">
              <h2 className="flex items-center gap-2 text-base font-extrabold">
                <CheckCircle2 className="h-5 w-5 text-[var(--mf-blue)]" />
                Confirm processing request
              </h2>
              <dl className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-[var(--mf-muted)]">Source</dt>
                  <dd className="font-semibold">{inspection.title}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--mf-muted)]">Platform / Tool</dt>
                  <dd className="font-semibold capitalize">{platform} / {category.toLowerCase()}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--mf-muted)]">Selected Output</dt>
                  <dd className="font-semibold">
                    {inspection.supportedOptions.find((o) => o.id === selectedOptionId)?.label ?? selectedOptionId}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--mf-muted)]">Storage Retention</dt>
                  <dd className="font-semibold">Temporary private storage (auto-deleted)</dd>
                </div>
              </dl>
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--mf-line)] p-4 text-xs leading-relaxed">
              <input
                type="checkbox"
                checked={rightsAttested}
                onChange={(e) => setRightsAttested(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#1685e8]"
              />
              <span>
                I confirm that I own this media, hold explicit permission from the rights holder, or
                am otherwise legally authorized to process it through MediaFlow.
              </span>
            </label>

            <div className="flex justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--mf-line)] px-4 py-2.5 text-sm font-bold"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <button
                type="button"
                disabled={
                  busy ||
                  (!rightsAttested &&
                    !(
                      sourceType === "URL" &&
                      platform === "youtube" &&
                      selectedOptionId.startsWith("thumb_")
                    ))
                }
                onClick={() => void handleSubmitJob()}
                className="mf-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold disabled:opacity-50"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {sourceType === "URL" &&
                platform === "youtube" &&
                selectedOptionId.startsWith("thumb_")
                  ? "Download Thumbnail (.JPG)"
                  : "Start processing"}
              </button>
            </div>
          </div>
        )}
      </div>

      <LocalConverter />
    </div>
  );
}

export default function WorkspacePage() {
  return (
    <Suspense fallback={<div className="py-16 text-center text-sm text-[var(--mf-muted)]">Loading workspace…</div>}>
      <WorkspaceContent />
    </Suspense>
  );
}

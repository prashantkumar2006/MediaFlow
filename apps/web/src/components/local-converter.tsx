"use client";

import { useState } from "react";
import { Download, Image as ImageIcon, Link2, Loader2, Music, Sparkles } from "lucide-react";
import { formatBytes } from "@mediaflow/shared";
import { API_URL } from "@/lib/api";

function encodeWavFromAudioBuffer(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(buffer.numberOfChannels, 2);
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const ab = new ArrayBuffer(44 + dataSize);
  const view = new DataView(ab);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) channels.push(buffer.getChannelData(c));

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([ab], { type: "audio/wav" });
}

function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function guessMediaKind(url: string): "video" | "audio" | "image" | "unknown" {
  const lower = url.split("?")[0].toLowerCase();
  if (/\.(mp4|webm|mov|m4v)$/.test(lower)) return "video";
  if (/\.(mp3|m4a|wav|ogg|aac|flac)$/.test(lower)) return "audio";
  if (/\.(jpg|jpeg|png|webp|gif)$/.test(lower)) return "image";
  return "unknown";
}

export function LocalConverter() {
  const [file, setFile] = useState<File | null>(null);
  const [imageFormat, setImageFormat] = useState<"image/webp" | "image/png" | "image/jpeg">("image/webp");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [directUrl, setDirectUrl] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [directError, setDirectError] = useState<string | null>(null);

  const baseName = file ? file.name.replace(/\.[^.]+$/, "") : "mediaflow-output";
  const isVideo = file?.type.startsWith("video/");
  const isAudio = file?.type.startsWith("audio/");
  const isImage = file?.type.startsWith("image/");

  const directKind = previewUrl ? guessMediaKind(previewUrl) : "unknown";

  function handleLoadDirectUrl() {
    setDirectError(null);
    const trimmed = directUrl.trim();
    if (!trimmed) {
      setDirectError("Paste a direct public media file URL (.mp4, .mp3, .m4a, .wav, .webm, or image).");
      return;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        setDirectError("Only HTTP/HTTPS URLs are supported.");
        return;
      }
      const h = parsed.hostname.toLowerCase();
      if (
        ["youtube.com", "youtu.be", "instagram.com", "facebook.com", "fb.watch", "tiktok.com", "snapchat.com", "x.com", "twitter.com"].some(
          (d) => h === d || h.endsWith(`.${d}`)
        )
      ) {
        setDirectError("Use the YouTube tab above for official thumbnails. Direct Media Link only supports direct .mp4/.mp3/.m4a/.wav/.webm/image file URLs you own or have permission to use.");
        return;
      }
      setPreviewUrl(trimmed);
    } catch {
      setDirectError("Please enter a valid URL starting with https://");
    }
  }

  async function extractWavAudio() {
    if (!file) return;
    setBusy(true);
    setError(null);
    setStatus("Decoding audio track in your browser…");
    try {
      const arr = await file.arrayBuffer();
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const decoded = await ctx.decodeAudioData(arr);
      const wavBlob = encodeWavFromAudioBuffer(decoded);
      await ctx.close();
      triggerDownload(wavBlob, `${baseName}.wav`);
      setStatus(`Done! Downloaded ${baseName}.wav (${formatBytes(wavBlob.size)}).`);
    } catch {
      setError("Could not decode audio from this file in the browser. Try MP4/WebM/MP3/M4A files.");
      setStatus(null);
    } finally {
      setBusy(false);
    }
  }

  async function captureVideoFrame() {
    if (!file) return;
    setBusy(true);
    setError(null);
    setStatus("Capturing frame snapshot…");
    try {
      const url = URL.createObjectURL(file);
      const video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.src = url;
      await new Promise<void>((resolve, reject) => {
        video.onloadedmetadata = () => resolve();
        video.onerror = () => reject(new Error("Could not load video."));
      });
      video.currentTime = Math.min(1, video.duration / 4 || 0);
      await new Promise<void>((resolve) => {
        video.onseeked = () => resolve();
      });
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth || 1280;
      canvas.height = video.videoHeight || 720;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable.");
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const ext = imageFormat === "image/png" ? "png" : imageFormat === "image/jpeg" ? "jpg" : "webp";
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, imageFormat, 0.92)
      );
      URL.revokeObjectURL(url);
      if (!blob) throw new Error("Snapshot export failed.");
      triggerDownload(blob, `${baseName}-frame.${ext}`);
      setStatus(`Done! Saved ${canvas.width}×${canvas.height} frame as ${baseName}-frame.${ext} (${formatBytes(blob.size)}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Snapshot failed.");
      setStatus(null);
    } finally {
      setBusy(false);
    }
  }

  async function convertImage() {
    if (!file) return;
    setBusy(true);
    setError(null);
    setStatus("Converting image locally…");
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable.");
      ctx.drawImage(bitmap, 0, 0);
      const ext = imageFormat === "image/png" ? "png" : imageFormat === "image/jpeg" ? "jpg" : "webp";
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, imageFormat, 0.9)
      );
      bitmap.close();
      if (!blob) throw new Error("Image conversion failed.");
      triggerDownload(blob, `${baseName}.${ext}`);
      setStatus(`Done! Converted to ${ext.toUpperCase()} (${formatBytes(blob.size)}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Image conversion failed.");
      setStatus(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-8 space-y-6">
      <section className="mf-card rounded-3xl p-5 sm:p-7">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--mf-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--mf-blue)]">
          <Link2 className="h-3 w-3" />
          DIRECT AUTHORIZED MEDIA LINK
        </span>
        <h2 className="mt-2 text-xl font-black tracking-tight">Direct File Downloader (.MP4 / .MP3 / .M4A / .WAV)</h2>
        <p className="mt-1 text-xs text-[var(--mf-muted)]">
          Paste a direct public media file URL you own or from royalty-free sources (Pexels, Mixkit, Wikimedia, your CDN). Max 100 MB.
        </p>

        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
          <input
            type="url"
            value={directUrl}
            onChange={(e) => setDirectUrl(e.target.value)}
            placeholder="https://example.com/my-video.mp4 or .../audio.mp3"
            className="mf-input flex-1 text-sm"
          />
          <button
            type="button"
            onClick={handleLoadDirectUrl}
            className="mf-btn-primary shrink-0 rounded-xl px-5 py-2.5 text-sm font-bold"
          >
            Preview &amp; Ready
          </button>
        </div>

        {directError && (
          <p role="alert" className="mt-3 text-xs font-semibold text-red-600 dark:text-red-300">
            {directError}
          </p>
        )}

        {previewUrl && (
          <div className="mt-4 space-y-3 rounded-2xl border border-[var(--mf-line)] bg-[var(--mf-bg)] p-4">
            {directKind === "video" && (
              <video controls src={previewUrl} className="max-h-72 w-full rounded-xl bg-black" />
            )}
            {directKind === "audio" && (
              <audio controls src={previewUrl} className="w-full" />
            )}
            {directKind === "image" && (
              <img src={previewUrl} alt="Direct media preview" className="max-h-72 rounded-xl object-contain" />
            )}
            <div className="flex flex-wrap items-center gap-3">
              <a
                href={`${API_URL}/media/direct-download?url=${encodeURIComponent(previewUrl)}`}
                download
                className="mf-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold"
              >
                <Download className="h-3.5 w-3.5" />
                Download File
              </a>
              <span className="text-[11px] text-[var(--mf-muted)]">
                Only download media you own or are licensed to use.
              </span>
            </div>
          </div>
        )}
      </section>

      <section className="mf-card rounded-3xl p-5 sm:p-7">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
          <Sparkles className="h-3 w-3" />
          WORKS INSTANTLY • NO SERVER QUEUE
        </span>
        <h2 className="mt-2 text-xl font-black tracking-tight">Instant Browser Converter</h2>
        <p className="mt-1 text-xs text-[var(--mf-muted)]">
          Convert your own media files right inside your browser—files never even leave your device.
        </p>

        <label className="mt-5 block cursor-pointer rounded-2xl border-2 border-dashed border-[var(--mf-line)] bg-[var(--mf-bg)] p-5 text-center transition hover:border-[var(--mf-blue)]">
          <p className="text-sm font-bold">
            {file ? file.name : "Choose a video, audio, or image file you own"}
          </p>
          <p className="mt-1 text-xs text-[var(--mf-muted)]">
            {file
              ? `${formatBytes(file.size)} • ${file.type || "media file"}`
              : "Supports extracting WAV audio from video, video frame snapshots, and PNG/JPG/WebP conversion."}
          </p>
          <input
            type="file"
            accept="video/*,audio/*,image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setStatus(null);
              setError(null);
            }}
          />
        </label>

        {file && (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {(isVideo || isAudio) && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void extractWavAudio()}
                className="mf-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Music className="h-3.5 w-3.5" />}
                Extract Audio (.WAV)
              </button>
            )}

            {(isVideo || isImage) && (
              <>
                <select
                  value={imageFormat}
                  onChange={(e) => setImageFormat(e.target.value as "image/webp" | "image/png" | "image/jpeg")}
                  aria-label="Output image format"
                  className="mf-input w-auto py-2 text-xs font-semibold"
                >
                  <option value="image/webp">WebP</option>
                  <option value="image/png">PNG</option>
                  <option value="image/jpeg">JPG</option>
                </select>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void (isVideo ? captureVideoFrame() : convertImage())}
                  className="inline-flex items-center gap-2 rounded-xl border border-[var(--mf-line)] bg-[var(--mf-panel)] px-4 py-2.5 text-xs font-bold hover:border-[var(--mf-blue)] disabled:opacity-60"
                >
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : isVideo ? <ImageIcon className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
                  {isVideo ? "Save Frame Snapshot" : "Convert & Download"}
                </button>
              </>
            )}
          </div>
        )}

        {status && (
          <p role="status" className="mt-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            {status}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-3 text-xs font-semibold text-red-600 dark:text-red-300">
            {error}
          </p>
        )}
      </section>
    </div>
  );
}

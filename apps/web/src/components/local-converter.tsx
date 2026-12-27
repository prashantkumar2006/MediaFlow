"use client";

import { useState } from "react";
import { Download, Image as ImageIcon, Loader2, Music, Sparkles } from "lucide-react";
import { formatBytes } from "@mediaflow/shared";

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

export function LocalConverter() {
  const [file, setFile] = useState<File | null>(null);
  const [imageFormat, setImageFormat] = useState<"image/webp" | "image/png" | "image/jpeg">("image/webp");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const baseName = file ? file.name.replace(/\.[^.]+$/, "") : "mediaflow-output";
  const isVideo = file?.type.startsWith("video/");
  const isAudio = file?.type.startsWith("audio/");
  const isImage = file?.type.startsWith("image/");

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
    <section className="mf-card mt-8 rounded-3xl p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <Sparkles className="h-3 w-3" />
            WORKS INSTANTLY • NO SERVER QUEUE
          </span>
          <h2 className="mt-2 text-xl font-black tracking-tight">Instant Browser Converter</h2>
          <p className="mt-1 text-xs text-[var(--mf-muted)]">
            Convert your own media files right inside your browser—files never even leave your device.
          </p>
        </div>
      </div>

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
  );
}

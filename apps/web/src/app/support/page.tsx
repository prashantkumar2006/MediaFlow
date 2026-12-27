"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth, useToast } from "@/components/providers";

export default function SupportPage() {
  const { user } = useAuth();
  const { pushToast } = useToast();
  const [contactEmail, setContactEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("TECHNICAL");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submitTicket(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch("/support/tickets", {
        method: "POST",
        body: JSON.stringify({
          contactEmail: user ? undefined : contactEmail,
          subject,
          category,
          message
        })
      });
      pushToast("Support ticket submitted. Our team will respond via email.", "success");
      setSubject("");
      setMessage("");
      setContactEmail("");
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Could not submit ticket.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8 py-10">
      <div className="text-center">
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Help &amp; Support</h1>
        <p className="mt-2 text-sm text-[var(--mf-muted)]">
          Answers to common questions and direct support ticket submission.
        </p>
      </div>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {[
          {
            q: "Why do some platform URLs show 'Requires authorization'?",
            a: "MediaFlow uses only official platform APIs (YouTube Data API v3, Meta Graph API, TikTok API v2, X API v2). We never scrape or bypass DRM restrictions."
          },
          {
            q: "How long are my uploaded and processed files stored?",
            a: "Files live in private object storage and are automatically deleted after your plan's retention window (12 hours Free, 48 hours Pro, 7 days Premium)."
          },
          {
            q: "Can I upscale a 720p video to 4K?",
            a: "No. MediaFlow never fabricates resolutions beyond the source file's actual dimensions."
          },
          {
            q: "How do I report a copyright concern (DMCA)?",
            a: "Submit a ticket below using the Copyright / DMCA category with the relevant details and proof of ownership."
          }
        ].map((faq) => (
          <article key={faq.q} className="mf-card-soft rounded-2xl p-5">
            <h2 className="text-sm font-extrabold">{faq.q}</h2>
            <p className="mt-2 text-xs leading-relaxed text-[var(--mf-muted)]">{faq.a}</p>
          </article>
        ))}
      </section>

      <form onSubmit={(e) => void submitTicket(e)} className="mf-card space-y-4 rounded-3xl p-6 sm:p-8">
        <h2 className="text-xl font-extrabold">Submit a support ticket</h2>

        {!user && (
          <label className="block text-sm font-bold">
            Your email
            <input
              type="email"
              required
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              className="mf-input mt-1.5 font-normal"
            />
          </label>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block text-sm font-bold">
            Subject
            <input
              required
              minLength={4}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="mf-input mt-1.5 font-normal"
            />
          </label>
          <label className="block text-sm font-bold">
            Category
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mf-input mt-1.5 font-medium"
            >
              <option value="TECHNICAL">Technical issue</option>
              <option value="BILLING">Billing &amp; subscription</option>
              <option value="ACCOUNT">Account &amp; deletion</option>
              <option value="COPYRIGHT_DMCA">Copyright / DMCA</option>
              <option value="API_ACCESS">Platform API access</option>
              <option value="OTHER">Other</option>
            </select>
          </label>
        </div>

        <label className="block text-sm font-bold">
          Message
          <textarea
            required
            rows={5}
            minLength={15}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="mf-input mt-1.5 font-normal"
          />
        </label>

        <button type="submit" disabled={busy} className="mf-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          Submit ticket
        </button>
      </form>
    </div>
  );
}

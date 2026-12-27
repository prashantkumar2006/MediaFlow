export const metadata = { title: "Privacy Policy" };

export default function PrivacyPolicyPage() {
  return (
    <article className="prose prose-slate dark:prose-invert mx-auto max-w-3xl py-12 text-sm leading-relaxed">
      <h1 className="text-3xl font-black tracking-tight">Privacy Policy</h1>
      <p className="text-xs text-[var(--mf-muted)]">Effective date: December 27, 2026</p>

      <h2 className="mt-6 text-lg font-extrabold">1. Overview &amp; DPDP Act Compliance</h2>
      <p className="mt-2 text-[var(--mf-muted)]">
        MediaFlow collects only the personal information necessary to operate authentication,
        media-processing queues, billing, and support—in accordance with India&apos;s Digital
        Personal Data Protection (DPDP) Act, 2023 and applicable platform API policies.
      </p>

      <h2 className="mt-6 text-lg font-extrabold">2. Information We Collect</h2>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-[var(--mf-muted)]">
        <li>Account information: name, email address, securely hashed password (Argon2id), consent timestamps.</li>
        <li>Session metadata: IP address and browser user agent for security and active-session management.</li>
        <li>Processing records: job parameters, uploaded file metadata, temporary outputs, and download audit logs.</li>
        <li>Billing records: payment transaction IDs and subscription status (card/UPI secrets stay with Razorpay or Google Play).</li>
      </ul>

      <h2 className="mt-6 text-lg font-extrabold">3. Data Retention &amp; Automatic Deletion</h2>
      <p className="mt-2 text-[var(--mf-muted)]">
        Uploaded and processed media files are stored in private, non-public object storage and are
        automatically removed after your plan&apos;s retention period (12 hours Free, 48 hours Pro,
        7 days Premium). Expired sessions are purged after 30 days.
      </p>

      <h2 className="mt-6 text-lg font-extrabold">4. Your Rights</h2>
      <p className="mt-2 text-[var(--mf-muted)]">
        You may export your personal data or permanently deactivate your account at any time from{" "}
        <strong>Settings → Privacy &amp; Data Rights</strong>, or contact our Grievance Officer via
        the Support page.
      </p>
    </article>
  );
}

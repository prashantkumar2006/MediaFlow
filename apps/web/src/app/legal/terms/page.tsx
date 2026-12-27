export const metadata = { title: "Terms & Conditions" };

export default function TermsPage() {
  return (
    <article className="mx-auto max-w-3xl py-12 text-sm leading-relaxed">
      <h1 className="text-3xl font-black tracking-tight">Terms &amp; Conditions</h1>
      <p className="text-xs text-[var(--mf-muted)]">Effective date: December 27, 2026</p>

      <h2 className="mt-6 text-lg font-extrabold">1. Authorized Media Use Only</h2>
      <p className="mt-2 text-[var(--mf-muted)]">
        MediaFlow does not grant rights or permission to access, download, or redistribute every
        publicly accessible link. You may process only media you own, have explicit permission from
        the rights holder to use, or are otherwise legally entitled to process.
      </p>

      <h2 className="mt-6 text-lg font-extrabold">2. Prohibited Activities</h2>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-[var(--mf-muted)]">
        <li>Bypassing DRM, authentication, paywalls, or platform API rate limits.</li>
        <li>Uploading unlawful, abusive, infringing, or malicious files.</li>
        <li>Probing private networks, abusing API limits, or attempting unauthorized account access.</li>
      </ul>

      <h2 className="mt-6 text-lg font-extrabold">3. Third-Party Platform Policies</h2>
      <p className="mt-2 text-[var(--mf-muted)]">
        Integrations with YouTube, Instagram, Facebook, TikTok, and X operate strictly within each
        provider&apos;s official API terms. Features requiring unavailable permissions or paid API
        tiers are clearly marked and disabled until configured.
      </p>

      <h2 className="mt-6 text-lg font-extrabold">4. Copyright / DMCA Takedown</h2>
      <p className="mt-2 text-[var(--mf-muted)]">
        If you believe content processed on MediaFlow infringes your copyright, submit a notice via
        the Support page selecting category <strong>Copyright / DMCA</strong>.
      </p>
    </article>
  );
}

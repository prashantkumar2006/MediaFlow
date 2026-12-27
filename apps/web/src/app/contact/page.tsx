import Link from "next/link";
import { Mail, MessageSquare, Shield } from "lucide-react";

export const metadata = { title: "Contact" };

export default function ContactPage() {
  const supportEmail = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@mediaflow.example";
  const legalEmail = process.env.NEXT_PUBLIC_LEGAL_EMAIL || "legal@mediaflow.example";

  return (
    <div className="mx-auto max-w-3xl py-12">
      <div className="text-center">
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Contact MediaFlow</h1>
        <p className="mt-2 text-sm text-[var(--mf-muted)]">
          Questions about subscriptions, official API integrations, or privacy requests?
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="mf-card rounded-2xl p-5">
          <Mail className="h-5 w-5 text-[var(--mf-blue)]" />
          <h2 className="mt-3 text-sm font-extrabold">General &amp; Billing</h2>
          <a href={`mailto:${supportEmail}`} className="mt-1 block break-all text-xs text-[var(--mf-blue)] hover:underline">
            {supportEmail}
          </a>
        </div>
        <div className="mf-card rounded-2xl p-5">
          <Shield className="h-5 w-5 text-[var(--mf-blue)]" />
          <h2 className="mt-3 text-sm font-extrabold">Privacy &amp; DMCA</h2>
          <a href={`mailto:${legalEmail}`} className="mt-1 block break-all text-xs text-[var(--mf-blue)] hover:underline">
            {legalEmail}
          </a>
        </div>
        <div className="mf-card rounded-2xl p-5">
          <MessageSquare className="h-5 w-5 text-[var(--mf-blue)]" />
          <h2 className="mt-3 text-sm font-extrabold">Support Desk</h2>
          <Link href="/support" className="mt-1 inline-block text-xs font-bold text-[var(--mf-blue)] hover:underline">
            Open a ticket →
          </Link>
        </div>
      </div>
    </div>
  );
}

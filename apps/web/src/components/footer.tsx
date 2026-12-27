import Link from "next/link";

export function Footer() {
  return (
    <footer className="mt-16 border-t border-[var(--mf-line)] bg-[var(--mf-panel-soft)]">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 text-sm text-[var(--mf-muted)] sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <p className="font-bold text-[var(--mf-ink)]">© {new Date().getFullYear()} MediaFlow</p>
          <p className="mt-1 text-xs">
            Clean design. Clear steps. Authorized &amp; responsible media processing only.
          </p>
        </div>
        <nav aria-label="Footer navigation" className="flex flex-wrap gap-x-5 gap-y-2 text-xs font-semibold">
          <Link href="/platforms" className="hover:text-[var(--mf-blue)]">Platforms</Link>
          <Link href="/pricing" className="hover:text-[var(--mf-blue)]">Pricing</Link>
          <Link href="/support" className="hover:text-[var(--mf-blue)]">Help &amp; Support</Link>
          <Link href="/contact" className="hover:text-[var(--mf-blue)]">Contact</Link>
          <Link href="/legal/privacy" className="hover:text-[var(--mf-blue)]">Privacy Policy</Link>
          <Link href="/legal/terms" className="hover:text-[var(--mf-blue)]">Terms &amp; DMCA</Link>
        </nav>
      </div>
    </footer>
  );
}

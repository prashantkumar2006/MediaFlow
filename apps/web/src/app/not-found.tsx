import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mf-card mx-auto my-20 max-w-md rounded-3xl p-8 text-center">
      <p className="text-sm font-black tracking-widest text-[var(--mf-blue)]">404</p>
      <h1 className="mt-2 text-2xl font-black tracking-tight">Page not found</h1>
      <p className="mt-2 text-sm text-[var(--mf-muted)]">
        The page you requested does not exist or may have moved.
      </p>
      <div className="mt-6 flex justify-center gap-3">
        <Link href="/" className="mf-btn-primary rounded-xl px-5 py-2.5 text-sm font-bold">
          Back home
        </Link>
        <Link href="/platforms" className="rounded-xl border border-[var(--mf-line)] px-5 py-2.5 text-sm font-bold">
          Explore tools
        </Link>
      </div>
    </div>
  );
}

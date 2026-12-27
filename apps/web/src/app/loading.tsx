export default function Loading() {
  return (
    <div className="space-y-4 py-12" aria-busy="true" aria-label="Loading page">
      <div className="mx-auto h-10 w-64 animate-pulse rounded-xl bg-[var(--mf-line)]/70" />
      <div className="mx-auto h-4 w-96 max-w-full animate-pulse rounded-lg bg-[var(--mf-line)]/50" />
      <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="mf-card-soft h-36 animate-pulse rounded-2xl" />
        <div className="mf-card-soft h-36 animate-pulse rounded-2xl" />
        <div className="mf-card-soft h-36 animate-pulse rounded-2xl" />
      </div>
    </div>
  );
}

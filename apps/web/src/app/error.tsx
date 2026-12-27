"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";

export default function GlobalError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("MediaFlow route error:", error);
  }, [error]);

  return (
    <div className="mf-card mx-auto my-20 max-w-md rounded-3xl p-8 text-center">
      <AlertTriangle className="mx-auto h-9 w-9 text-amber-500" aria-hidden="true" />
      <h1 className="mt-3 text-xl font-black">Something went wrong</h1>
      <p className="mt-2 text-xs text-[var(--mf-muted)]">
        {error.message || "An unexpected error occurred while rendering this view."}
      </p>
      <div className="mt-6 flex justify-center gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="mf-btn-primary rounded-xl px-5 py-2.5 text-sm font-bold"
        >
          Try again
        </button>
        <Link href="/" className="rounded-xl border border-[var(--mf-line)] px-5 py-2.5 text-sm font-bold">
          Home
        </Link>
      </div>
    </div>
  );
}

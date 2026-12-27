"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { formatBytes } from "@mediaflow/shared";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/components/providers";

interface DownloadHistory {
  items: Array<{
    id: string;
    jobId: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    expired: boolean;
    platformName: string;
    toolCategory: string;
    downloadedAt: string;
  }>;
}

interface UsageSummary {
  history: Array<{ date: string; jobsCount: number; apiCalls: number }>;
  totalJobsAllTime: number;
}

export default function HistoryPage() {
  const { user, loading } = useAuth();
  const dlQuery = useQuery({
    queryKey: ["downloads-history"],
    queryFn: () => apiFetch<DownloadHistory>("/downloads?page=1&pageSize=30"),
    enabled: Boolean(user)
  });
  const usageQuery = useQuery({
    queryKey: ["usage-summary"],
    queryFn: () => apiFetch<UsageSummary>("/usage/summary"),
    enabled: Boolean(user)
  });

  if (loading) return <div className="py-16 text-center text-sm text-[var(--mf-muted)]">Loading…</div>;
  if (!user) {
    return (
      <div className="py-16 text-center text-sm">
        Please <Link href="/auth/login" className="font-bold text-[var(--mf-blue)] underline">sign in</Link> to inspect usage history.
      </div>
    );
  }

  return (
    <div className="space-y-6 py-10">
      <div>
        <h1 className="text-3xl font-black tracking-tight">Usage &amp; Download History</h1>
        <p className="mt-1 text-sm text-[var(--mf-muted)]">
          Total jobs processed: <strong>{usageQuery.data?.totalJobsAllTime ?? "—"}</strong>
        </p>
      </div>

      <section className="mf-card rounded-3xl p-6">
        <h2 className="text-lg font-extrabold">30-day job activity</h2>
        {!usageQuery.data?.history.length ? (
          <p className="mt-3 text-xs text-[var(--mf-muted)]">No daily usage records yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--mf-line)] text-[var(--mf-muted)]">
                  <th className="pb-2">Date (UTC)</th>
                  <th className="pb-2">Jobs</th>
                  <th className="pb-2">API Calls</th>
                </tr>
              </thead>
              <tbody>
                {usageQuery.data.history.map((r) => (
                  <tr key={r.date} className="border-b border-[var(--mf-line)] last:border-0">
                    <td className="py-2 font-medium">{r.date}</td>
                    <td className="py-2">{r.jobsCount}</td>
                    <td className="py-2">{r.apiCalls}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mf-card rounded-3xl p-6">
        <h2 className="text-lg font-extrabold">Download audit log</h2>
        {!dlQuery.data?.items.length ? (
          <p className="mt-3 text-xs text-[var(--mf-muted)]">No completed file downloads recorded yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--mf-line)] text-[var(--mf-muted)]">
                  <th className="pb-2">File</th>
                  <th className="pb-2">Platform</th>
                  <th className="pb-2">Size</th>
                  <th className="pb-2">Status</th>
                  <th className="pb-2">Downloaded</th>
                </tr>
              </thead>
              <tbody>
                {dlQuery.data.items.map((d) => (
                  <tr key={d.id} className="border-b border-[var(--mf-line)] last:border-0">
                    <td className="py-2.5 font-semibold">{d.fileName}</td>
                    <td className="py-2.5">{d.platformName} ({d.toolCategory})</td>
                    <td className="py-2.5">{formatBytes(d.sizeBytes)}</td>
                    <td className="py-2.5">{d.expired ? "Expired/Cleaned" : "Active"}</td>
                    <td className="py-2.5 text-[var(--mf-muted)]">{new Date(d.downloadedAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { formatBytes } from "@mediaflow/shared";
import type { IntegrationStatus, JobStatus, PlanConfig } from "@mediaflow/types";
import { apiFetch } from "@/lib/api";
import { useAuth, useToast } from "@/components/providers";
import { IntegrationStatusBadge, JobStatusBadge } from "@/components/status-badge";

type Tab = "overview" | "users" | "jobs" | "platforms" | "plans" | "tickets" | "announcements" | "audit";

interface AdminOverview {
  metrics: {
    totalUsers: number;
    newUsers30d: number;
    activeSessions: number;
    totalJobs: number;
    completedJobs: number;
    failedJobs: number;
    storageBytes: number;
    totalRevenueInr: number;
    activeSubscriptions: number;
    openTickets: number;
    apiCalls24h: number;
  };
  queue: Record<string, number | boolean>;
  sttStatus: IntegrationStatus;
}

export default function AdminPage() {
  const { user, loading } = useAuth();
  const { pushToast } = useToast();
  const [tab, setTab] = useState<Tab>("overview");
  const [annTitle, setAnnTitle] = useState("");
  const [annMessage, setAnnMessage] = useState("");
  const [annSeverity, setAnnSeverity] = useState<"INFO" | "WARNING" | "CRITICAL">("INFO");

  const isAdmin = user && (user.role === "ADMIN" || user.role === "SUPER_ADMIN");

  const overviewQ = useQuery({
    queryKey: ["admin-overview"],
    queryFn: () => apiFetch<AdminOverview>("/admin/overview"),
    enabled: Boolean(isAdmin)
  });

  const usersQ = useQuery({
    queryKey: ["admin-users"],
    queryFn: () =>
      apiFetch<{
        items: Array<{ id: string; email: string; fullName: string; role: string; isSuspended: boolean; jobsCount: number }>;
      }>("/admin/users"),
    enabled: Boolean(isAdmin && tab === "users")
  });

  const jobsQ = useQuery({
    queryKey: ["admin-jobs"],
    queryFn: () =>
      apiFetch<{
        items: Array<{ id: string; userEmail: string; platform: string; toolCategory: string; status: JobStatus; stage: string }>;
      }>("/admin/jobs"),
    enabled: Boolean(isAdmin && tab === "jobs")
  });

  const platformsQ = useQuery({
    queryKey: ["admin-platforms"],
    queryFn: () =>
      apiFetch<{
        items: Array<{ id: string; name: string; slug: string; isEnabled: boolean; liveIntegrationStatus: IntegrationStatus }>;
      }>("/admin/platforms"),
    enabled: Boolean(isAdmin && tab === "platforms")
  });

  const plansQ = useQuery({
    queryKey: ["admin-plans"],
    queryFn: () => apiFetch<{ items: PlanConfig[] }>("/admin/plans"),
    enabled: Boolean(isAdmin && tab === "plans")
  });

  const ticketsQ = useQuery({
    queryKey: ["admin-tickets"],
    queryFn: () =>
      apiFetch<{
        items: Array<{ id: string; contactEmail: string; subject: string; category: string; status: string }>;
      }>("/admin/tickets"),
    enabled: Boolean(isAdmin && tab === "tickets")
  });

  const auditQ = useQuery({
    queryKey: ["admin-audit"],
    queryFn: () =>
      apiFetch<{
        items: Array<{ id: string; action: string; resource: string; createdAt: string; actor: { email: string } | null }>;
      }>("/admin/audit-logs"),
    enabled: Boolean(isAdmin && tab === "audit")
  });

  if (loading) return <div className="py-16 text-center text-sm text-[var(--mf-muted)]">Checking access…</div>;
  if (!isAdmin) {
    return (
      <div className="mf-card mx-auto my-14 max-w-md rounded-3xl p-8 text-center">
        <ShieldCheck className="mx-auto h-10 w-10 text-red-500" />
        <h1 className="mt-3 text-xl font-black">Admin access required</h1>
        <p className="mt-2 text-xs text-[var(--mf-muted)]">
          Sign in with an administrator account to access operations and configuration.
        </p>
        <Link href="/auth/login" className="mf-btn-primary mt-5 inline-block rounded-xl px-5 py-2.5 text-sm font-bold">
          Log in
        </Link>
      </div>
    );
  }

  const m = overviewQ.data?.metrics;

  return (
    <div className="py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black tracking-tight">Admin Dashboard</h1>
          <p className="mt-1 text-sm text-[var(--mf-muted)]">
            Protected operations console for users, jobs, integrations, plans, tickets, and audits.
          </p>
        </div>
        {overviewQ.data && (
          <div className="flex items-center gap-2 text-xs font-bold">
            <span>STT:</span>
            <IntegrationStatusBadge status={overviewQ.data.sttStatus} />
          </div>
        )}
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {(["overview", "users", "jobs", "platforms", "plans", "tickets", "announcements", "audit"] as Tab[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-xl px-4 py-2 text-xs font-bold capitalize transition ${
              tab === t
                ? "bg-[var(--mf-blue)] text-white"
                : "border border-[var(--mf-line)] bg-[var(--mf-panel)] text-[var(--mf-muted)]"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
          {[
            ["Total Users", m?.totalUsers ?? "—"],
            ["New Users (30d)", m?.newUsers30d ?? "—"],
            ["Active Sessions", m?.activeSessions ?? "—"],
            ["Total Jobs", m?.totalJobs ?? "—"],
            ["Completed Jobs", m?.completedJobs ?? "—"],
            ["Failed Jobs", m?.failedJobs ?? "—"],
            ["Storage Used", m ? formatBytes(m.storageBytes) : "—"],
            ["Revenue (INR)", m ? `₹${m.totalRevenueInr}` : "—"],
            ["Active Subs", m?.activeSubscriptions ?? "—"],
            ["Open Tickets", m?.openTickets ?? "—"],
            ["API Calls (24h)", m?.apiCalls24h ?? "—"],
            ["Queue Waiting", typeof overviewQ.data?.queue?.waiting === "number" ? overviewQ.data.queue.waiting : "—"]
          ].map(([label, val]) => (
            <div key={String(label)} className="mf-card rounded-2xl p-4">
              <p className="text-[11px] font-bold uppercase text-[var(--mf-muted)]">{label}</p>
              <p className="mt-1.5 text-2xl font-black">{val}</p>
            </div>
          ))}
        </div>
      )}

      {tab === "users" && (
        <div className="mf-card mt-6 overflow-x-auto rounded-2xl p-5">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--mf-line)] text-[var(--mf-muted)]">
                <th className="pb-2">User</th>
                <th className="pb-2">Role</th>
                <th className="pb-2">Jobs</th>
                <th className="pb-2">Status</th>
                <th className="pb-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {usersQ.data?.items.map((u) => (
                <tr key={u.id} className="border-b border-[var(--mf-line)] last:border-0">
                  <td className="py-3"><strong>{u.fullName}</strong><br /><span className="text-[var(--mf-muted)]">{u.email}</span></td>
                  <td className="py-3">{u.role}</td>
                  <td className="py-3">{u.jobsCount}</td>
                  <td className="py-3">{u.isSuspended ? "Suspended" : "Active"}</td>
                  <td className="py-3 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/admin/users/${u.id}`, {
                          method: "PATCH",
                          body: JSON.stringify({ isSuspended: !u.isSuspended })
                        });
                        pushToast(u.isSuspended ? "User unsuspended." : "User suspended.", "info");
                        void usersQ.refetch();
                      }}
                      className="font-bold text-[var(--mf-blue)] hover:underline"
                    >
                      {u.isSuspended ? "Restore" : "Suspend"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "jobs" && (
        <div className="mf-card mt-6 overflow-x-auto rounded-2xl p-5">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--mf-line)] text-[var(--mf-muted)]">
                <th className="pb-2">User</th>
                <th className="pb-2">Platform / Tool</th>
                <th className="pb-2">Status</th>
                <th className="pb-2">Stage</th>
              </tr>
            </thead>
            <tbody>
              {jobsQ.data?.items.map((j) => (
                <tr key={j.id} className="border-b border-[var(--mf-line)] last:border-0">
                  <td className="py-2.5">{j.userEmail}</td>
                  <td className="py-2.5">{j.platform} / {j.toolCategory}</td>
                  <td className="py-2.5"><JobStatusBadge status={j.status} /></td>
                  <td className="py-2.5 text-[var(--mf-muted)]">{j.stage}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "platforms" && (
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {platformsQ.data?.items.map((p) => (
            <div key={p.id} className="mf-card flex items-center justify-between gap-3 rounded-2xl p-4">
              <div>
                <strong className="block text-sm">{p.name}</strong>
                <div className="mt-1">
                  <IntegrationStatusBadge status={p.liveIntegrationStatus} />
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await apiFetch(`/admin/platforms/${p.id}`, {
                    method: "PATCH",
                    body: JSON.stringify({ isEnabled: !p.isEnabled })
                  });
                  pushToast(`${p.name} ${p.isEnabled ? "disabled" : "enabled"}.`, "info");
                  void platformsQ.refetch();
                }}
                className="rounded-xl border border-[var(--mf-line)] px-3 py-1.5 text-xs font-bold"
              >
                {p.isEnabled ? "Disable" : "Enable"}
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === "plans" && (
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          {plansQ.data?.items.map((plan) => (
            <div key={plan.id} className="mf-card space-y-2 rounded-2xl p-5 text-xs">
              <div className="flex items-center justify-between">
                <strong className="text-base">{plan.name}</strong>
                <span className="font-bold text-[var(--mf-blue)]">₹{plan.priceInrMonthly}/mo</span>
              </div>
              <p className="text-[var(--mf-muted)]">
                Daily limit: <strong>{plan.dailyJobLimit}</strong> • Max upload:{" "}
                <strong>{plan.maxUploadSizeMb} MB</strong> • Storage:{" "}
                <strong>{plan.storageQuotaMb} MB</strong> • Retention:{" "}
                <strong>{plan.retentionHours}h</strong>
              </p>
              <button
                type="button"
                onClick={async () => {
                  await apiFetch(`/admin/plans/${plan.id}`, {
                    method: "PATCH",
                    body: JSON.stringify({ isActive: !plan.isActive })
                  });
                  pushToast(`${plan.name} ${plan.isActive ? "hidden" : "activated"}.`, "info");
                  void plansQ.refetch();
                }}
                className="mt-2 rounded-lg border border-[var(--mf-line)] px-3 py-1.5 font-bold"
              >
                {plan.isActive ? "Disable plan" : "Enable plan"}
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === "tickets" && (
        <div className="mf-card mt-6 overflow-x-auto rounded-2xl p-5">
          <table className="w-full min-w-[560px] text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--mf-line)] text-[var(--mf-muted)]">
                <th className="pb-2">Subject</th>
                <th className="pb-2">Email</th>
                <th className="pb-2">Category</th>
                <th className="pb-2">Status</th>
                <th className="pb-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {ticketsQ.data?.items.map((t) => (
                <tr key={t.id} className="border-b border-[var(--mf-line)] last:border-0">
                  <td className="py-2.5 font-semibold">{t.subject}</td>
                  <td className="py-2.5">{t.contactEmail}</td>
                  <td className="py-2.5">{t.category}</td>
                  <td className="py-2.5">{t.status}</td>
                  <td className="py-2.5 text-right">
                    {t.status !== "RESOLVED" && (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/admin/tickets/${t.id}`, {
                            method: "PATCH",
                            body: JSON.stringify({ status: "RESOLVED" })
                          });
                          pushToast("Ticket marked resolved.", "success");
                          void ticketsQ.refetch();
                        }}
                        className="font-bold text-[var(--mf-blue)] hover:underline"
                      >
                        Resolve
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "announcements" && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await apiFetch("/admin/announcements", {
                method: "POST",
                body: JSON.stringify({ title: annTitle, message: annMessage, severity: annSeverity, active: true })
              });
              setAnnTitle("");
              setAnnMessage("");
              pushToast("System announcement published.", "success");
            } catch (err) {
              pushToast(err instanceof Error ? err.message : "Failed to publish.", "error");
            }
          }}
          className="mf-card mt-6 max-w-xl space-y-4 rounded-2xl p-6"
        >
          <h2 className="text-base font-extrabold">Publish system announcement</h2>
          <label className="block text-xs font-bold">
            Title
            <input required minLength={3} value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} className="mf-input mt-1 font-normal" />
          </label>
          <label className="block text-xs font-bold">
            Message
            <textarea required minLength={5} rows={3} value={annMessage} onChange={(e) => setAnnMessage(e.target.value)} className="mf-input mt-1 font-normal" />
          </label>
          <label className="block text-xs font-bold">
            Severity
            <select value={annSeverity} onChange={(e) => setAnnSeverity(e.target.value as "INFO" | "WARNING" | "CRITICAL")} className="mf-input mt-1 font-medium">
              <option value="INFO">Info</option>
              <option value="WARNING">Warning</option>
              <option value="CRITICAL">Critical</option>
            </select>
          </label>
          <button type="submit" className="mf-btn-primary rounded-xl px-5 py-2.5 text-xs font-bold">
            Publish announcement
          </button>
        </form>
      )}

      {tab === "audit" && (
        <div className="mf-card mt-6 overflow-x-auto rounded-2xl p-5">
          <table className="w-full min-w-[560px] text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--mf-line)] text-[var(--mf-muted)]">
                <th className="pb-2">Action</th>
                <th className="pb-2">Resource</th>
                <th className="pb-2">Actor</th>
                <th className="pb-2">Time</th>
              </tr>
            </thead>
            <tbody>
              {auditQ.data?.items.map((a) => (
                <tr key={a.id} className="border-b border-[var(--mf-line)] last:border-0">
                  <td className="py-2 font-mono font-semibold">{a.action}</td>
                  <td className="py-2">{a.resource}</td>
                  <td className="py-2">{a.actor?.email ?? "System"}</td>
                  <td className="py-2 text-[var(--mf-muted)]">{new Date(a.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

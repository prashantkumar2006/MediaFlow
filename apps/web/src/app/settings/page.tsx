"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Download, Loader2, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth, useTheme, useToast } from "@/components/providers";

export default function SettingsPage() {
  const router = useRouter();
  const { user, loading, refetchUser, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const { pushToast } = useToast();
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [fullName, setFullName] = useState("");
  const [bio, setBio] = useState("");
  const [saving, setSaving] = useState(false);

  const sessionsQuery = useQuery({
    queryKey: ["sessions"],
    queryFn: () =>
      apiFetch<{
        items: Array<{ id: string; userAgent: string | null; ipAddress: string | null; current: boolean; createdAt: string }>;
      }>("/auth/sessions"),
    enabled: Boolean(user)
  });

  if (loading) return <div className="py-16 text-center text-sm text-[var(--mf-muted)]">Loading settings…</div>;
  if (!user) {
    return (
      <div className="py-16 text-center text-sm">
        Please <Link href="/auth/login" className="font-bold text-[var(--mf-blue)] underline">log in</Link> to manage your settings.
      </div>
    );
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/users/profile", {
        method: "PATCH",
        body: JSON.stringify({
          fullName: fullName || user!.fullName,
          bio,
          themePreference: theme
        })
      });
      refetchUser();
      pushToast("Profile updated.", "success");
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Update failed.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleExportData() {
    try {
      const data = await apiFetch("/users/export");
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "mediaflow-data-export.json";
      a.click();
      URL.revokeObjectURL(url);
      pushToast("Data export downloaded.", "success");
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Export failed.", "error");
    }
  }

  async function handleDeleteAccount() {
    try {
      await apiFetch("/users/account", { method: "DELETE" });
      dialogRef.current?.close();
      await logout();
      pushToast("Account deactivated and files scheduled for removal.", "info");
      router.push("/");
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Deletion failed.", "error");
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-10">
      <div>
        <h1 className="text-3xl font-black tracking-tight">Profile &amp; Settings</h1>
        <p className="mt-1 text-sm text-[var(--mf-muted)]">{user.email} • Role: {user.role}</p>
      </div>

      <form onSubmit={(e) => void saveProfile(e)} className="mf-card space-y-4 rounded-3xl p-6">
        <h2 className="text-lg font-extrabold">Profile details</h2>
        <label className="block text-sm font-bold">
          Full name
          <input
            defaultValue={user.fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="mf-input mt-1.5 font-normal"
          />
        </label>
        <label className="block text-sm font-bold">
          Bio (optional)
          <textarea
            rows={2}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            className="mf-input mt-1.5 font-normal"
          />
        </label>
        <label className="block text-sm font-bold">
          Appearance
          <select
            value={theme}
            onChange={(e) => setTheme(e.target.value as "light" | "dark" | "system")}
            className="mf-input mt-1.5 font-medium"
          >
            <option value="system">Match system theme</option>
            <option value="light">Light mode</option>
            <option value="dark">Dark mode</option>
          </select>
        </label>
        <button type="submit" disabled={saving} className="mf-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold">
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          Save changes
        </button>
      </form>

      <section className="mf-card rounded-3xl p-6">
        <h2 className="text-lg font-extrabold">Active sessions</h2>
        <ul className="mt-4 space-y-2 text-xs">
          {sessionsQuery.data?.items.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--mf-line)] p-3">
              <div>
                <strong className="block">
                  {s.current ? "Current session" : "Signed-in device"}
                </strong>
                <span className="text-[var(--mf-muted)]">
                  {s.ipAddress || "IP hidden"} • {s.userAgent?.slice(0, 60) || "Browser"}
                </span>
              </div>
              {!s.current && (
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/auth/sessions/${s.id}`, { method: "DELETE" });
                    void sessionsQuery.refetch();
                    pushToast("Session revoked.", "info");
                  }}
                  className="font-bold text-red-600 hover:underline"
                >
                  Revoke
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="mf-card rounded-3xl p-6">
        <h2 className="text-lg font-extrabold">Privacy &amp; Data Rights (DPDP Act)</h2>
        <p className="mt-1 text-xs text-[var(--mf-muted)]">
          Download a JSON copy of your account records or permanently deactivate your account.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void handleExportData()}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--mf-line)] px-4 py-2.5 text-xs font-bold hover:border-[var(--mf-blue)]"
          >
            <Download className="h-4 w-4" />
            Export my data
          </button>
          <button
            type="button"
            onClick={() => dialogRef.current?.showModal()}
            className="inline-flex items-center gap-2 rounded-xl border border-red-300 px-4 py-2.5 text-xs font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
          >
            <Trash2 className="h-4 w-4" />
            Delete account
          </button>
        </div>
      </section>

      <dialog
        ref={dialogRef}
        aria-labelledby="delete-dialog-title"
        className="mf-card m-auto w-full max-w-md rounded-3xl p-6 backdrop:bg-slate-950/50"
      >
        <h3 id="delete-dialog-title" className="text-lg font-black">Delete your account?</h3>
        <p className="mt-2 text-sm text-[var(--mf-muted)]">
          This revokes all active sessions, anonymizes your email, and schedules all temporary media
          files for immediate deletion. This action cannot be undone.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="rounded-xl border border-[var(--mf-line)] px-4 py-2 text-sm font-bold"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleDeleteAccount()}
            className="rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white"
          >
            Yes, delete account
          </button>
        </div>
      </dialog>
    </div>
  );
}

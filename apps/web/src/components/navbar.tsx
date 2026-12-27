"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, Moon, ShieldCheck, Sun, X } from "lucide-react";
import { useAuth, useTheme } from "./providers";

const NAV_LINKS = [
  { href: "/platforms", label: "Platforms" },
  { href: "/workspace", label: "Workspace" },
  { href: "/pricing", label: "Pricing" },
  { href: "/support", label: "Support" }
];

export function Navbar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);

  const nextTheme = () => setTheme(theme === "dark" ? "light" : "dark");

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--mf-line)] bg-[var(--mf-panel-soft)] backdrop-blur-md">
      <div className="mx-auto flex h-[72px] max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="mf-focus flex items-center gap-2.5 rounded-lg text-lg font-extrabold tracking-tight">
          <span
            aria-hidden="true"
            className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[#1685e8] to-[#73c5ff] text-base font-black text-white shadow-[0_8px_18px_rgba(22,133,232,0.3)]"
          >
            M
          </span>
          <span>MediaFlow</span>
        </Link>

        <nav aria-label="Main navigation" className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`mf-focus rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                  active
                    ? "bg-[var(--mf-soft)] text-[var(--mf-blue)]"
                    : "text-[var(--mf-muted)] hover:text-[var(--mf-ink)]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          {user && (
            <Link
              href="/dashboard"
              className="mf-focus rounded-xl px-3.5 py-2 text-sm font-semibold text-[var(--mf-muted)] hover:text-[var(--mf-ink)]"
            >
              Dashboard
            </Link>
          )}
          {user && (user.role === "ADMIN" || user.role === "SUPER_ADMIN") && (
            <Link
              href="/admin"
              className="mf-focus inline-flex items-center gap-1 rounded-xl px-3 py-2 text-sm font-semibold text-[var(--mf-blue)]"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Admin
            </Link>
          )}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <button
            type="button"
            onClick={nextTheme}
            aria-label="Toggle dark mode"
            className="mf-focus grid h-9 w-9 place-items-center rounded-xl border border-[var(--mf-line)] bg-[var(--mf-panel)] text-[var(--mf-ink)] transition hover:border-[var(--mf-blue)]"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {user ? (
            <>
              <Link
                href="/settings"
                className="mf-focus rounded-xl border border-[var(--mf-line)] bg-[var(--mf-panel)] px-3.5 py-2 text-xs font-bold"
              >
                {user.fullName.split(" ")[0]} · {user.planTier}
              </Link>
              <button
                type="button"
                onClick={() => void logout()}
                className="mf-focus rounded-xl px-3 py-2 text-xs font-semibold text-[var(--mf-muted)] hover:text-[var(--mf-ink)]"
              >
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link
                href="/auth/login"
                className="mf-focus rounded-xl border border-[var(--mf-line)] bg-[var(--mf-panel)] px-4 py-2 text-sm font-semibold"
              >
                Log in
              </Link>
              <Link
                href="/auth/register"
                className="mf-btn-primary rounded-xl px-4 py-2 text-sm font-bold transition"
              >
                Get started
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          aria-expanded={open}
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((v) => !v)}
          className="mf-focus grid h-10 w-10 place-items-center rounded-xl border border-[var(--mf-line)] bg-[var(--mf-panel)] md:hidden"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-[var(--mf-line)] bg-[var(--mf-panel)] px-4 pb-5 pt-3 md:hidden">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-semibold hover:bg-[var(--mf-soft)]"
              >
                {item.label}
              </Link>
            ))}
            {user && (
              <>
                <Link href="/dashboard" onClick={() => setOpen(false)} className="rounded-xl px-3 py-2.5 text-sm font-semibold hover:bg-[var(--mf-soft)]">
                  Dashboard
                </Link>
                <Link href="/history" onClick={() => setOpen(false)} className="rounded-xl px-3 py-2.5 text-sm font-semibold hover:bg-[var(--mf-soft)]">
                  History
                </Link>
                <Link href="/settings" onClick={() => setOpen(false)} className="rounded-xl px-3 py-2.5 text-sm font-semibold hover:bg-[var(--mf-soft)]">
                  Settings
                </Link>
                {(user.role === "ADMIN" || user.role === "SUPER_ADMIN") && (
                  <Link href="/admin" onClick={() => setOpen(false)} className="rounded-xl px-3 py-2.5 text-sm font-semibold text-[var(--mf-blue)]">
                    Admin Dashboard
                  </Link>
                )}
              </>
            )}
            <div className="mt-3 flex items-center gap-2 border-t border-[var(--mf-line)] pt-3">
              <button
                type="button"
                onClick={nextTheme}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--mf-line)] py-2.5 text-sm font-semibold"
              >
                {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                {theme === "dark" ? "Light mode" : "Dark mode"}
              </button>
              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    void logout();
                    setOpen(false);
                  }}
                  className="flex-1 rounded-xl bg-[var(--mf-soft)] py-2.5 text-sm font-semibold text-[var(--mf-blue)]"
                >
                  Sign out
                </button>
              ) : (
                <Link
                  href="/auth/login"
                  onClick={() => setOpen(false)}
                  className="mf-btn-primary flex-1 rounded-xl py-2.5 text-center text-sm font-bold"
                >
                  Log in
                </Link>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}

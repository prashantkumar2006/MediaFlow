"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from "react";
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { WifiOff, X } from "lucide-react";
import type { AuthUser } from "@mediaflow/types";
import { apiFetch } from "@/lib/api";

type ToastType = "info" | "success" | "error";

interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}

interface ToastContextValue {
  pushToast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside Providers");
  return ctx;
}

interface ThemeContextValue {
  theme: "light" | "dark" | "system";
  setTheme: (theme: "light" | "dark" | "system") => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside Providers");
  return ctx;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  refetchUser: () => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside Providers");
  return ctx;
}

function AuthProviderInner({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const { data, isLoading, refetch } = useQuery({
    queryKey: ["auth-me"],
    queryFn: async () => {
      try {
        const res = await apiFetch<{ user: AuthUser }>("/auth/me");
        return res.user;
      } catch {
        return null;
      }
    },
    staleTime: 60_000,
    retry: false
  });

  const logout = useCallback(async () => {
    await apiFetch("/auth/logout", { method: "POST" }, false).catch(() => undefined);
    qc.setQueryData(["auth-me"], null);
    qc.clear();
  }, [qc]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: data ?? null,
      loading: isLoading,
      refetchUser: () => void refetch(),
      logout
    }),
    [data, isLoading, refetch, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false }
        }
      })
  );
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [theme, setThemeState] = useState<"light" | "dark" | "system">("system");
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem("mf-theme");
    if (saved === "light" || saved === "dark" || saved === "system") {
      setThemeState(saved);
      document.documentElement.dataset.theme = saved === "system" ? "" : saved;
    }

    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    const updateOnline = () => setOffline(!navigator.onLine);
    updateOnline();
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
    };
  }, []);

  const setTheme = useCallback((next: "light" | "dark" | "system") => {
    setThemeState(next);
    window.localStorage.setItem("mf-theme", next);
    if (next === "system") {
      delete document.documentElement.dataset.theme;
    } else {
      document.documentElement.dataset.theme = next;
    }
  }, []);

  const pushToast = useCallback((message: string, type: ToastType = "info") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeContext.Provider value={{ theme, setTheme }}>
        <ToastContext.Provider value={{ pushToast }}>
          <AuthProviderInner>
            {offline && (
              <div
                role="status"
                aria-live="polite"
                className="sticky top-0 z-50 flex items-center justify-center gap-2 bg-amber-600 px-4 py-2 text-xs font-semibold text-white"
              >
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                You are offline. Reconnect to inspect media, upload files, or view live progress.
              </div>
            )}
            {children}
            <div
              aria-live="polite"
              aria-atomic="false"
              className="fixed bottom-4 left-1/2 z-50 flex w-full max-w-md -translate-x-1/2 flex-col gap-2 px-4"
            >
              {toasts.map((t) => (
                <div
                  key={t.id}
                  role={t.type === "error" ? "alert" : "status"}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg backdrop-blur ${
                    t.type === "error"
                      ? "border-red-300 bg-red-600 text-white"
                      : t.type === "success"
                        ? "border-emerald-300 bg-emerald-600 text-white"
                        : "border-[var(--mf-line)] bg-[#10213d] text-white"
                  }`}
                >
                  <span>{t.message}</span>
                  <button
                    type="button"
                    aria-label="Dismiss notification"
                    onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                    className="rounded p-0.5 opacity-80 hover:opacity-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </AuthProviderInner>
        </ToastContext.Provider>
      </ThemeContext.Provider>
    </QueryClientProvider>
  );
}

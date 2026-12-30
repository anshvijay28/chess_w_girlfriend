"use client";

import { ArrowRight, Crown, Moon, Sun } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useAuth } from "./hooks/useAuth";
import { useSettings } from "./hooks/useSettings";

function subscribeSystemDark(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getSystemDarkSnapshot() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

const BOARD_PREVIEW_CELLS = Array.from({ length: 64 }, (_, i) => {
  const row = Math.floor(i / 8);
  const col = i % 8;
  return (row + col) % 2 === 0;
});

export default function LoginPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading, login, isLoggingIn, loginError } = useAuth();
  const { theme, toggleTheme } = useSettings();
  const systemDark = useSyncExternalStore(
    subscribeSystemDark,
    getSystemDarkSnapshot,
    () => false
  );
  const isDark = theme === "dark" || (theme === "system" && systemDark);
  const [player, setPlayer] = useState<"ansh" | "anisha">("ansh");
  const [password, setPassword] = useState("");

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "system") {
      root.removeAttribute("data-theme");
    } else {
      root.setAttribute("data-theme", theme);
    }
  }, [theme]);

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace("/hub");
    }
  }, [isAuthenticated, isLoading, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await login({ player, password });
      router.push("/hub");
    } catch {
      // error shown via loginError
    }
  }

  if (isLoading) {
    return (
      <main className="flex h-full items-center justify-center overflow-y-auto overscroll-y-contain bg-[var(--bg)] px-4">
        <div className="skeleton h-80 w-full max-w-md" />
      </main>
    );
  }

  return (
    <div
      className="h-full overflow-y-auto overscroll-y-contain bg-[var(--bg)]"
      style={{
        paddingTop: "env(safe-area-inset-top)",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
    >
      <main className="grid min-h-full bg-[var(--bg)] lg:grid-cols-12">
      <section className="relative hidden flex-col justify-between border-r border-[var(--border)] bg-[var(--surface)] p-12 lg:col-span-7 lg:flex">
        <div className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-[var(--fg)]">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)] text-[#fcfcfb]">
            <Crown className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <span>Our Games</span>
        </div>

        <div className="my-auto max-w-lg py-10">
          <div
            aria-hidden="true"
            className="mb-8 grid aspect-square w-44 grid-cols-8 overflow-hidden rounded-xl border border-[var(--border)] shadow-sm"
          >
            {BOARD_PREVIEW_CELLS.map((isLight, idx) => (
              <div
                key={idx}
                style={{
                  backgroundColor: isLight
                    ? "var(--board-light)"
                    : "var(--board-dark)",
                }}
              />
            ))}
          </div>

          <h1 className="text-4xl font-semibold tracking-tight text-[var(--fg)]">
            Private games for two.
          </h1>
          <p className="mt-3 max-w-[46ch] text-base leading-relaxed text-[var(--fg-muted)]">
            Live and untimed chess with custom piece odds, Fischer Random,
            clocks you can pause, and shared match history.
          </p>
        </div>

        <p className="font-mono text-xs text-[var(--fg-subtle)]">
          Ansh and Anisha
        </p>
      </section>

      <section className="relative flex items-center justify-center px-4 py-12 sm:px-8 lg:col-span-5">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
          title={isDark ? "Switch to light mode" : "Switch to dark mode"}
          className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--fg-muted)] transition-colors hover:text-[var(--fg)] sm:right-6 sm:top-6"
        >
          {isDark ? (
            <Sun className="h-4 w-4" strokeWidth={1.75} />
          ) : (
            <Moon className="h-4 w-4" strokeWidth={1.75} />
          )}
        </button>
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)] text-[#fcfcfb]">
              <Crown className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <span className="text-base font-semibold tracking-tight text-[var(--fg)]">
              Our Games
            </span>
          </div>

          <div className="surface-card p-6 sm:p-7">
            <h2 className="text-xl font-semibold tracking-tight text-[var(--fg)]">
              Sign in
            </h2>
            <p className="mt-1 text-sm text-[var(--fg-muted)]">
              Choose your player account to continue.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              <div className="space-y-2">
                <span className="block text-xs font-medium text-[var(--fg-muted)]">
                  Player
                </span>
                <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-1">
                  {(["ansh", "anisha"] as const).map((slug) => {
                    const active = player === slug;
                    return (
                      <button
                        key={slug}
                        type="button"
                        onClick={() => setPlayer(slug)}
                        aria-pressed={active}
                        className={`rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                          active
                            ? "bg-[var(--surface)] text-[var(--fg)] shadow-xs"
                            : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                        }`}
                      >
                        {slug === "ansh" ? "Ansh" : "Anisha"}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="login-password"
                  className="block text-xs font-medium text-[var(--fg-muted)]"
                >
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="field-input"
                  placeholder="Enter password"
                  autoComplete="current-password"
                  required
                />
                {loginError && (
                  <p className="text-xs font-medium text-[var(--danger-fg)]">
                    {loginError}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={isLoggingIn}
                className="btn-primary w-full"
              >
                <span>{isLoggingIn ? "Signing in..." : "Sign in"}</span>
                {!isLoggingIn && (
                  <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                )}
              </button>
            </form>
          </div>
        </div>
      </section>
      </main>
    </div>
  );
}

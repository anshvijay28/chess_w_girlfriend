"use client";

import {
  BookOpen,
  Code2,
  Crown,
  LogOut,
  MessageSquareHeart,
  Moon,
  Settings,
  Sun,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { useAuth } from "../hooks/useAuth";
import { useSettings } from "../hooks/useSettings";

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

export default function AppShell({
  children,
  compact = false,
}: {
  children: React.ReactNode;
  title?: string;
  compact?: boolean;
}) {
  const pathname = usePathname();
  const { player, logout } = useAuth();
  const { theme, toggleTheme } = useSettings();
  const systemDark = useSyncExternalStore(
    subscribeSystemDark,
    getSystemDarkSnapshot,
    () => false
  );
  const isDark = theme === "dark" || (theme === "system" && systemDark);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "system") {
      root.removeAttribute("data-theme");
    } else {
      root.setAttribute("data-theme", theme);
    }
  }, [theme]);

  const navLinks = [
    { href: "/hub", label: "Hub", match: (p: string) => p === "/hub" },
    { href: "/chess", label: "Chess", match: (p: string) => p.startsWith("/chess") },
    {
      href: "/reads",
      label: "Daily Read",
      match: (p: string) => p.startsWith("/reads"),
    },
    {
      href: "/settings",
      label: "Settings",
      match: (p: string) => p.startsWith("/settings"),
    },
    ...(player?.slug === "ansh"
      ? [
          {
            href: "/dev-notes",
            label: "Dev Notes",
            match: (p: string) => p.startsWith("/dev-notes"),
          },
        ]
      : []),
    ...(player?.slug === "anisha"
      ? [
          {
            href: "/send-note",
            label: "Note to Ansh",
            match: (p: string) => p.startsWith("/send-note"),
          },
        ]
      : []),
  ];

  return (
    <div className="min-h-[100dvh] bg-[var(--bg)] text-[var(--fg)]">
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-sm">
        <div
          className={`mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 ${
            compact ? "h-13" : "h-15"
          }`}
        >
          <div className="flex min-w-0 items-center gap-6">
            <Link
              href="/hub"
              className="flex shrink-0 items-center gap-2 text-sm font-semibold tracking-tight text-[var(--fg)]"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent)] text-[#fcfcfb]">
                <Crown className="h-4 w-4" strokeWidth={1.75} />
              </span>
              <span>Our Games</span>
            </Link>

            <nav
              aria-label="Primary"
              className="flex items-center gap-1 overflow-x-auto text-sm"
            >
              {navLinks.map((item) => {
                const active = item.match(pathname);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 font-medium transition-colors ${
                      active
                        ? "bg-[var(--accent-soft)] text-[var(--accent-fg)]"
                        : "text-[var(--fg-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--fg)]"
                    }`}
                  >
                    {item.href === "/reads" && (
                      <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
                    )}
                    {item.href === "/settings" && (
                      <Settings className="h-3.5 w-3.5" strokeWidth={1.75} />
                    )}
                    {item.href === "/dev-notes" && (
                      <Code2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    )}
                    {item.href === "/send-note" && (
                      <MessageSquareHeart className="h-3.5 w-3.5" strokeWidth={1.75} />
                    )}
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2 text-sm">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
              title={isDark ? "Switch to light mode" : "Switch to dark mode"}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--fg-muted)] transition-colors hover:text-[var(--fg)]"
            >
              {isDark ? (
                <Sun className="h-4 w-4" strokeWidth={1.75} />
              ) : (
                <Moon className="h-4 w-4" strokeWidth={1.75} />
              )}
            </button>
            {player && (
              <span className="hidden rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--fg-muted)] sm:inline-block">
                {player.display_name}
              </span>
            )}
            <button
              type="button"
              onClick={() => logout()}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--fg-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--fg)]"
            >
              <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main
        className={`mx-auto max-w-6xl px-4 sm:px-6 ${
          compact ? "py-3" : "py-8"
        }`}
      >
        {children}
      </main>
    </div>
  );
}

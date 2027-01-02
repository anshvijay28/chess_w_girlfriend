"use client";

import {
  BookOpen,
  ChevronDown,
  Code2,
  Crown,
  Gift,
  Home,
  LogOut,
  MessageSquareHeart,
  Moon,
  Settings,
  Sun,
  SunMoon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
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
  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const navLinks = [
    {
      href: "/hub",
      label: "Hub",
      icon: Home,
      match: (p: string) => p === "/hub",
    },
    {
      href: "/chess",
      label: "Chess",
      icon: Crown,
      match: (p: string) => p.startsWith("/chess"),
    },
    {
      href: "/tango",
      label: "Tango",
      icon: SunMoon,
      match: (p: string) => p.startsWith("/tango"),
    },
    {
      href: "/reads",
      label: "Daily Read",
      icon: BookOpen,
      match: (p: string) => p.startsWith("/reads"),
    },
    {
      href: "/wishlist",
      label: "Wishlist",
      icon: Gift,
      match: (p: string) => p.startsWith("/wishlist"),
    },
    {
      href: "/settings",
      label: "Settings",
      icon: Settings,
      match: (p: string) => p.startsWith("/settings"),
    },
    ...(player?.slug === "ansh"
      ? [
          {
            href: "/dev-notes",
            label: "Dev Notes",
            icon: Code2,
            match: (p: string) => p.startsWith("/dev-notes"),
          },
        ]
      : []),
    ...(player?.slug === "anisha"
      ? [
          {
            href: "/send-note",
            label: "Note to Ansh",
            icon: MessageSquareHeart,
            match: (p: string) => p.startsWith("/send-note"),
          },
        ]
      : []),
  ];

  const activeNav = navLinks.find((item) => item.match(pathname)) ?? navLinks[0];
  const ActiveIcon = activeNav.icon;

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--bg)] text-[var(--fg)]">
      <header
        className="relative z-30 shrink-0 border-b border-[var(--border)] bg-[var(--surface)]"
        style={{
          paddingTop: "env(safe-area-inset-top)",
          paddingLeft: "env(safe-area-inset-left)",
          paddingRight: "env(safe-area-inset-right)",
        }}
      >
        <div
          className={`mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 ${
            compact ? "h-12" : "h-14"
          }`}
        >
          <div className="flex min-w-0 items-center gap-3 md:gap-6">
            <Link
              href="/hub"
              onClick={() => setMenuOpen(false)}
              className="flex shrink-0 items-center gap-2 text-sm font-semibold tracking-tight text-[var(--fg)]"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent)] text-[#fcfcfb]">
                <Crown className="h-4 w-4" strokeWidth={1.75} />
              </span>
              <span className="hidden sm:inline">Our Games</span>
            </Link>

            {/* Mobile dropdown nav (< md) */}
            <div ref={dropdownRef} className="relative md:hidden">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-sm font-medium text-[var(--fg)] transition-colors hover:border-[var(--border-strong)]"
              >
                <ActiveIcon
                  className="h-3.5 w-3.5 text-[var(--accent)]"
                  strokeWidth={1.75}
                />
                <span>{activeNav.label}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-[var(--fg-muted)] transition-transform ${
                    menuOpen ? "rotate-180" : ""
                  }`}
                  strokeWidth={1.75}
                />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  aria-label="Navigation"
                  className="surface-card absolute left-0 top-full z-40 mt-2 w-52 p-1.5"
                  style={{ boxShadow: "var(--shadow-md)" }}
                >
                  <div className="space-y-0.5">
                    {navLinks.map((item) => {
                      const active = item.match(pathname);
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          role="menuitem"
                          onClick={() => setMenuOpen(false)}
                          className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                            active
                              ? "bg-[var(--accent-soft)] text-[var(--accent-fg)]"
                              : "text-[var(--fg-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--fg)]"
                          }`}
                        >
                          <Icon className="h-4 w-4" strokeWidth={1.75} />
                          <span>{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>

                  {player && (
                    <div className="mt-1.5 border-t border-[var(--border)] px-3 pt-2 pb-1 text-xs text-[var(--fg-subtle)]">
                      Signed in as{" "}
                      <span className="font-medium text-[var(--fg-muted)]">
                        {player.display_name}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Desktop horizontal nav (>= md) */}
            <nav
              aria-label="Primary"
              className="hidden items-center gap-1 text-sm md:flex"
            >
              {navLinks.map((item) => {
                const active = item.match(pathname);
                const Icon = item.icon;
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
                    {item.href !== "/hub" &&
                      item.href !== "/chess" &&
                      item.href !== "/tango" &&
                      item.href !== "/wishlist" && (
                        <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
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
              aria-label="Sign out"
              title="Sign out"
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--fg-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--fg)]"
            >
              <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain"
        style={{
          paddingBottom: "env(safe-area-inset-bottom)",
          paddingLeft: "env(safe-area-inset-left)",
          paddingRight: "env(safe-area-inset-right)",
        }}
      >
        <main
          className={`mx-auto w-full max-w-6xl px-4 sm:px-6 ${
            compact ? "py-3" : "py-6 sm:py-8"
          }`}
        >
          {children}
        </main>
      </div>
    </div>
  );
}

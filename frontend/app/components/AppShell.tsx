"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Code2, Heart, LogOut, MessageSquareHeart, Settings } from "lucide-react";
import { useAuth } from "../hooks/useAuth";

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

  const navLinks = [
    { href: "/hub", label: "Hub", match: (p: string) => p === "/hub" },
    { href: "/chess", label: "Chess", match: (p: string) => p.startsWith("/chess") },
    { href: "/settings", label: "Settings", match: (p: string) => p.startsWith("/settings") },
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
    <div className="min-h-screen">
      <header className="border-b border-rose-100 bg-white/70 backdrop-blur-md">
        <div
          className={`mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 ${
            compact ? "py-2.5" : "py-4"
          }`}
        >
          <div className="flex items-center gap-6">
            <Link href="/hub" className="flex items-center gap-2 text-rose-900">
              <Heart className="h-5 w-5 fill-rose-400 text-rose-400" />
              <span className="font-display text-xl">Our Games</span>
            </Link>
            <nav className="flex items-center gap-1 text-sm">
              {navLinks.map((item) => {
                const active = item.match(pathname);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 transition ${
                      active
                        ? "bg-rose-100 font-medium text-rose-900"
                        : "text-rose-700 hover:bg-rose-50"
                    }`}
                  >
                    {item.href === "/settings" && <Settings className="h-3.5 w-3.5" />}
                    {item.href === "/dev-notes" && <Code2 className="h-3.5 w-3.5" />}
                    {item.href === "/send-note" && (
                      <MessageSquareHeart className="h-3.5 w-3.5" />
                    )}
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>
          <div className="flex items-center gap-3 text-sm text-rose-700">
            <span>Hi, {player?.display_name}</span>
            <button
              type="button"
              onClick={() => logout()}
              className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 hover:bg-rose-50"
            >
              <LogOut className="h-4 w-4" />
              Out
            </button>
          </div>
        </div>
      </header>
      <main className={`mx-auto max-w-5xl px-4 ${compact ? "py-3" : "py-8"}`}>
        {children}
      </main>
    </div>
  );
}

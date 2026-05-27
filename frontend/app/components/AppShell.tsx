"use client";

import Link from "next/link";
import { Heart, LogOut } from "lucide-react";
import { useAuth } from "../hooks/useAuth";

export default function AppShell({
  children,
  title,
}: {
  children: React.ReactNode;
  title?: string;
}) {
  const { player, logout } = useAuth();

  return (
    <div className="min-h-screen">
      <header className="border-b border-rose-100 bg-white/70 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <Link href="/hub" className="flex items-center gap-2 text-rose-900">
            <Heart className="h-5 w-5 fill-rose-400 text-rose-400" />
            <span className="font-display text-xl">Our Games</span>
          </Link>
          <div className="flex items-center gap-3 text-sm text-rose-700">
            {title && <span className="hidden sm:inline">{title}</span>}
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
      <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
    </div>
  );
}

"use client";

import Link from "next/link";
import { Crown, HeartHandshake, Sparkles } from "lucide-react";
import AppShell from "../components/AppShell";
import AuthGuard from "../components/AuthGuard";
import { useStats } from "../hooks/useStats";

export default function HubPage() {
  const { stats } = useStats();

  return (
    <AuthGuard>
      <AppShell>
        <section className="card-soft mb-8 bg-gradient-to-br from-rose-50 to-white">
          <p className="text-sm uppercase tracking-wide text-rose-500">For us</p>
          <h1 className="font-display mt-1 text-3xl text-rose-900">
            Long distance, same team
          </h1>
          <p className="mt-3 text-rose-700">
            {stats?.headline ?? "Loading your story..."}
          </p>
          {stats && stats.total_games > 0 && (
            <div className="mt-4 flex flex-wrap gap-4 text-sm text-rose-800">
              <span className="inline-flex items-center gap-1">
                <Crown className="h-4 w-4 text-amber-500" />
                Ansh {stats.ansh_wins} – {stats.anisha_wins} Anisha
              </span>
              <span className="inline-flex items-center gap-1">
                <HeartHandshake className="h-4 w-4 text-rose-400" />
                {stats.total_takebacks} takebacks (we keep it cozy)
              </span>
            </div>
          )}
        </section>

        <h2 className="mb-4 font-display text-2xl text-rose-900">Pick a game</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Link href="/chess" className="card-soft group transition hover:-translate-y-0.5 hover:shadow-md">
            <div className="mb-3 text-3xl">♟️</div>
            <h3 className="font-display text-xl text-rose-900">Chess</h3>
            <p className="mt-2 text-sm text-rose-700">
              Play together with unlimited takebacks — no chess.com rules here.
            </p>
            <span className="mt-4 inline-block text-sm font-medium text-rose-500 group-hover:text-rose-600">
              Play now →
            </span>
          </Link>

          <div className="card-soft opacity-70">
            <div className="mb-3 flex items-center gap-2 text-rose-400">
              <Sparkles className="h-5 w-5" />
              <span className="text-3xl">🎲</span>
            </div>
            <h3 className="font-display text-xl text-rose-900">More games soon</h3>
            <p className="mt-2 text-sm text-rose-700">
              Word games, trivia, and little surprises — this hub will grow with us.
            </p>
          </div>
        </div>
      </AppShell>
    </AuthGuard>
  );
}

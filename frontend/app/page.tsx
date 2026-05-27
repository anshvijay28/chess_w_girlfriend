"use client";

import { Heart } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "./hooks/useAuth";

export default function LoginPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading, login, isLoggingIn, loginError } = useAuth();
  const [player, setPlayer] = useState<"ansh" | "anisha">("ansh");
  const [password, setPassword] = useState("");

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
      <main className="flex min-h-screen items-center justify-center">
        <p className="text-rose-600">Loading...</p>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="card-soft w-full max-w-md text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-rose-100">
          <Heart className="h-7 w-7 fill-rose-400 text-rose-400" />
        </div>
        <h1 className="font-display text-3xl text-rose-900">Our Games</h1>
        <p className="mt-2 text-sm text-rose-700">
          Just for us — play chess, keep score, stay close.
        </p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-4 text-left">
          <div className="flex gap-2">
            {(["ansh", "anisha"] as const).map((slug) => (
              <button
                key={slug}
                type="button"
                onClick={() => setPlayer(slug)}
                className={`flex-1 rounded-full px-4 py-2 text-sm capitalize transition ${
                  player === slug
                    ? "bg-rose-500 text-white"
                    : "bg-rose-50 text-rose-800 hover:bg-rose-100"
                }`}
              >
                {slug === "ansh" ? "Ansh" : "Anisha"}
              </button>
            ))}
          </div>

          <label className="block">
            <span className="text-sm text-rose-700">Password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-rose-200 bg-white px-4 py-3 text-rose-950 outline-none ring-rose-300 focus:ring-2"
              placeholder="Our secret"
              required
            />
          </label>

          {loginError && (
            <p className="text-sm text-red-600">{loginError}</p>
          )}

          <button type="submit" disabled={isLoggingIn} className="btn-primary w-full">
            {isLoggingIn ? "Signing in..." : "Come on in"}
          </button>
        </form>
      </div>
    </main>
  );
}

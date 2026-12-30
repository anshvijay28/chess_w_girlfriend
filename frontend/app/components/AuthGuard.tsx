"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "../hooks/useAuth";

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace("/");
    }
  }, [isAuthenticated, isLoading, router]);

  if (isLoading) {
    return (
      <div
        className="h-full overflow-hidden bg-[var(--bg)]"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="h-14 border-b border-[var(--border)] bg-[var(--surface)]" />
        <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
          <div className="skeleton h-32 w-full" />
          <div className="grid gap-6 md:grid-cols-2">
            <div className="skeleton h-44 w-full" />
            <div className="skeleton h-44 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  return <>{children}</>;
}

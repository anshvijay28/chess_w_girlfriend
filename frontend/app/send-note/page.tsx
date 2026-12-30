"use client";

import { CheckCircle2, Clock, MessageSquareHeart, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, type DevNoteCategory } from "@/lib/api";
import AppShell from "../components/AppShell";
import AuthGuard from "../components/AuthGuard";
import { useAuth } from "../hooks/useAuth";
import { useAnishaSentNotes } from "../hooks/useDevNotes";

const CATEGORIES: { value: DevNoteCategory; label: string }[] = [
  { value: "idea", label: "Feature idea" },
  { value: "bug", label: "Bug report" },
  { value: "note", label: "Note" },
  { value: "reminder", label: "Reminder" },
];

function categoryLabel(cat: DevNoteCategory) {
  return CATEGORIES.find((c) => c.value === cat)?.label ?? cat;
}

export default function SendNotePage() {
  const router = useRouter();
  const { player, isLoading: authLoading } = useAuth();
  const { sentNotes, isLoading, sendNote, isSending } = useAnishaSentNotes();

  const [content, setContent] = useState("");
  const [category, setCategory] = useState<DevNoteCategory>("idea");
  const [sentBanner, setSentBanner] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isAnisha = player?.slug === "anisha";

  useEffect(() => {
    if (!authLoading && player && !isAnisha) {
      router.replace(player.slug === "ansh" ? "/dev-notes" : "/hub");
    }
  }, [authLoading, isAnisha, player, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = content.trim();
    if (!trimmed) return;
    setError(null);
    setSentBanner(false);
    try {
      await sendNote({ content: trimmed, category });
      setContent("");
      setSentBanner(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not send note.");
    }
  }

  return (
    <AuthGuard>
      {isAnisha ? (
        <AppShell title="Note to Ansh">
          <div className="mx-auto max-w-2xl space-y-6">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--fg-muted)]">
                <MessageSquareHeart className="h-3.5 w-3.5" strokeWidth={1.75} />
                Direct to Ansh
              </div>
              <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-[var(--fg)]">
                Send a note to Ansh
              </h1>
              <p className="mt-1 text-sm text-[var(--fg-muted)]">
                Report a bug, request a feature, or leave a note. Messages go
                directly to Ansh&apos;s dev notes.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="surface-card space-y-3 p-5">
              <label
                htmlFor="anisha-note-input"
                className="block text-xs font-medium text-[var(--fg-muted)]"
              >
                Message
              </label>
              <textarea
                id="anisha-note-input"
                value={content}
                onChange={(e) => {
                  setContent(e.target.value);
                  if (sentBanner) setSentBanner(false);
                }}
                rows={3}
                maxLength={2000}
                placeholder="Write a feature request, bug report, or note..."
                className="field-input resize-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {CATEGORIES.map((cat) => {
                    const selected = category === cat.value;
                    return (
                      <button
                        key={cat.value}
                        type="button"
                        onClick={() => setCategory(cat.value)}
                        className="rounded-md border px-2.5 py-1 text-xs font-medium transition-colors"
                        style={
                          selected
                            ? {
                                borderColor: "var(--accent)",
                                background: "var(--accent-soft)",
                                color: "var(--accent-fg)",
                              }
                            : {
                                borderColor: "var(--border)",
                                background: "var(--surface)",
                                color: "var(--fg-muted)",
                              }
                        }
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="submit"
                  disabled={isSending || !content.trim()}
                  className="btn-primary"
                >
                  <Send className="h-4 w-4" strokeWidth={1.75} />
                  {isSending ? "Sending..." : "Send to Ansh"}
                </button>
              </div>
              {sentBanner && (
                <p
                  className="text-xs font-medium"
                  style={{ color: "var(--success-fg)" }}
                >
                  Note sent to Ansh.
                </p>
              )}
              {error && (
                <p className="text-xs font-medium text-[var(--danger-fg)]">
                  {error}
                </p>
              )}
            </form>

            <section className="surface-card overflow-hidden">
              <div className="border-b border-[var(--border)] px-5 py-3.5">
                <h2 className="text-sm font-semibold text-[var(--fg)]">
                  Notes you&apos;ve sent
                </h2>
              </div>

              {isLoading && (
                <div className="space-y-3 p-5">
                  <div className="skeleton h-12 w-full" />
                  <div className="skeleton h-12 w-full" />
                </div>
              )}

              {!isLoading && sentNotes.length === 0 && (
                <p className="px-5 py-8 text-center text-sm text-[var(--fg-muted)]">
                  You haven&apos;t sent any notes yet.
                </p>
              )}

              {sentNotes.length > 0 && (
                <ul className="divide-y divide-[var(--border)]">
                  {sentNotes.map((note) => (
                    <li key={note.id} className="px-5 py-4">
                      <p
                        className={`whitespace-pre-wrap text-sm leading-relaxed ${
                          note.done
                            ? "text-[var(--fg-muted)] line-through"
                            : "text-[var(--fg)]"
                        }`}
                      >
                        {note.content}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--fg-muted)]">
                          {categoryLabel(note.category)}
                        </span>
                        <span
                          className="inline-flex items-center gap-1 font-medium"
                          style={{
                            color: note.done
                              ? "var(--success-fg)"
                              : "var(--fg-subtle)",
                          }}
                        >
                          {note.done ? (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                              Done by Ansh
                            </>
                          ) : (
                            <>
                              <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />
                              Sent
                            </>
                          )}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </AppShell>
      ) : null}
    </AuthGuard>
  );
}

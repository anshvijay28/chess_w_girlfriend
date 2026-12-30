"use client";

import { CheckCircle2, Clock, MessageSquareHeart, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, type DevNoteCategory } from "@/lib/api";
import AppShell from "../components/AppShell";
import AuthGuard from "../components/AuthGuard";
import { useAuth } from "../hooks/useAuth";
import { useAnishaSentNotes } from "../hooks/useDevNotes";

const CATEGORIES: {
  value: DevNoteCategory;
  label: string;
  badgeClass: string;
}[] = [
  { value: "idea", label: "Feature idea", badgeClass: "bg-purple-100 text-purple-900" },
  { value: "bug", label: "Bug report", badgeClass: "bg-red-100 text-red-800" },
  { value: "note", label: "Note", badgeClass: "bg-rose-100 text-rose-800" },
  { value: "reminder", label: "Reminder", badgeClass: "bg-amber-100 text-amber-900" },
];

function categoryBadge(cat: DevNoteCategory) {
  return CATEGORIES.find((c) => c.value === cat) ?? CATEGORIES[0];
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
              <div className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-3 py-1 text-xs font-medium text-rose-800">
                <MessageSquareHeart className="h-3.5 w-3.5" />
                Direct to Ansh
              </div>
              <h1 className="font-display mt-2 text-3xl text-rose-900">
                Send a note to Ansh
              </h1>
              <p className="mt-1 text-sm text-rose-700">
                Report a bug, request a feature, or leave a note. Messages go directly to
                Ansh&apos;s dev notes.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="card-soft space-y-3">
              <textarea
                value={content}
                onChange={(e) => {
                  setContent(e.target.value);
                  if (sentBanner) setSentBanner(false);
                }}
                rows={3}
                maxLength={2000}
                placeholder="Write a feature request, bug report, or note..."
                className="w-full resize-none rounded-xl border border-rose-200 bg-white px-4 py-3 text-sm text-rose-950 outline-none ring-rose-300 focus:ring-2"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat.value}
                      type="button"
                      onClick={() => setCategory(cat.value)}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                        category === cat.value
                          ? `${cat.badgeClass} ring-2 ring-rose-300`
                          : "bg-rose-50 text-rose-700 hover:bg-rose-100"
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
                <button
                  type="submit"
                  disabled={isSending || !content.trim()}
                  className="btn-primary inline-flex items-center gap-1.5"
                >
                  <Send className="h-4 w-4" />
                  {isSending ? "Sending..." : "Send to Ansh"}
                </button>
              </div>
              {sentBanner && (
                <p className="text-sm font-medium text-emerald-700">
                  Note sent to Ansh.
                </p>
              )}
              {error && <p className="text-sm text-red-600">{error}</p>}
            </form>

            <section className="card-soft">
              <h2 className="font-display text-lg text-rose-900">
                Notes you&apos;ve sent
              </h2>
              {isLoading && <p className="mt-3 text-sm text-rose-600">Loading...</p>}
              {!isLoading && sentNotes.length === 0 && (
                <p className="mt-3 text-sm text-rose-600">
                  You haven&apos;t sent any notes yet.
                </p>
              )}
              {sentNotes.length > 0 && (
                <ul className="mt-3 space-y-2.5">
                  {sentNotes.map((note) => {
                    const badge = categoryBadge(note.category);
                    return (
                      <li
                        key={note.id}
                        className="rounded-xl border border-rose-100 bg-white px-4 py-3"
                      >
                        <p
                          className={`whitespace-pre-wrap text-sm ${
                            note.done ? "text-rose-500 line-through" : "text-rose-950"
                          }`}
                        >
                          {note.content}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${badge.badgeClass}`}
                          >
                            {badge.label}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 font-medium ${
                              note.done ? "text-emerald-700" : "text-rose-500"
                            }`}
                          >
                            {note.done ? (
                              <>
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Done by Ansh
                              </>
                            ) : (
                              <>
                                <Clock className="h-3.5 w-3.5" />
                                Sent
                              </>
                            )}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </AppShell>
      ) : null}
    </AuthGuard>
  );
}

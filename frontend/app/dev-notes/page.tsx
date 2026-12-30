"use client";

import {
  Check,
  CheckCircle2,
  Circle,
  Code2,
  Heart,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, type DevNote, type DevNoteCategory } from "@/lib/api";
import AppShell from "../components/AppShell";
import AuthGuard from "../components/AuthGuard";
import { useAuth } from "../hooks/useAuth";
import { useDevNotes } from "../hooks/useDevNotes";

const CATEGORIES: {
  value: DevNoteCategory;
  label: string;
  badgeClass: string;
}[] = [
  { value: "reminder", label: "Reminder", badgeClass: "bg-amber-100 text-amber-900" },
  { value: "idea", label: "Idea", badgeClass: "bg-purple-100 text-purple-900" },
  { value: "bug", label: "Bug", badgeClass: "bg-red-100 text-red-800" },
  { value: "note", label: "Note", badgeClass: "bg-rose-100 text-rose-800" },
];

type FilterMode = "open" | "from_anisha" | "done" | "all";

function categoryBadge(cat: DevNoteCategory) {
  return CATEGORIES.find((c) => c.value === cat) ?? CATEGORIES[0];
}

export default function DevNotesPage() {
  const router = useRouter();
  const { player, isLoading: authLoading } = useAuth();
  const {
    notes,
    isLoading,
    createNote,
    updateNote,
    deleteNote,
    isCreating,
    isUpdating,
  } = useDevNotes();

  const [content, setContent] = useState("");
  const [category, setCategory] = useState<DevNoteCategory>("reminder");
  const [filter, setFilter] = useState<FilterMode>("open");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");
  const [editCategory, setEditCategory] = useState<DevNoteCategory>("reminder");
  const [error, setError] = useState<string | null>(null);

  const isAnsh = player?.slug === "ansh";

  useEffect(() => {
    if (!authLoading && player && !isAnsh) {
      router.replace("/hub");
    }
  }, [authLoading, isAnsh, player, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = content.trim();
    if (!trimmed) return;
    setError(null);
    try {
      await createNote({ content: trimmed, category });
      setContent("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save note.");
    }
  }

  function startEditing(note: DevNote) {
    setEditingId(note.id);
    setEditContent(note.content);
    setEditCategory(note.category);
    setError(null);
  }

  async function handleSaveEdit(noteId: string) {
    const trimmed = editContent.trim();
    if (!trimmed) return;
    setError(null);
    try {
      await updateNote({
        noteId,
        patch: { content: trimmed, category: editCategory },
      });
      setEditingId(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update note.");
    }
  }

  async function handleToggle(noteId: string, done: boolean) {
    setError(null);
    try {
      await updateNote({ noteId, patch: { done: !done } });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update note.");
    }
  }

  async function handleDelete(noteId: string) {
    setError(null);
    try {
      await deleteNote(noteId);
      if (editingId === noteId) {
        setEditingId(null);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not delete note.");
    }
  }

  const filteredNotes = notes.filter((n) => {
    if (filter === "open") return !n.done;
    if (filter === "from_anisha") return n.author_slug === "anisha";
    if (filter === "done") return n.done;
    return true;
  });

  const openCount = notes.filter((n) => !n.done).length;
  const fromAnishaCount = notes.filter((n) => n.author_slug === "anisha").length;
  const doneCount = notes.length - openCount;

  return (
    <AuthGuard>
      {isAnsh ? (
        <AppShell title="Dev Notes">
          <div className="mx-auto max-w-2xl space-y-6">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-3 py-1 text-xs font-medium text-rose-800">
                <Code2 className="h-3.5 w-3.5" />
                Private to Ansh
              </div>
              <h1 className="font-display mt-2 text-3xl text-rose-900">Dev Notes</h1>
              <p className="mt-1 text-sm text-rose-700">
                Your dev reminders, ideas, and notes sent in by Anisha — saved in Supabase.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="card-soft space-y-3">
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={3}
                maxLength={2000}
                placeholder="Jot down a future improvement, reminder, or bug..."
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
                  disabled={isCreating || !content.trim()}
                  className="btn-primary inline-flex items-center gap-1.5"
                >
                  <Plus className="h-4 w-4" />
                  {isCreating ? "Saving..." : "Add note"}
                </button>
              </div>
              {error && <p className="text-sm text-red-600">{error}</p>}
            </form>

            <section className="card-soft">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg text-rose-900">Notes</h2>
                <div className="inline-flex flex-wrap rounded-full border border-rose-100 bg-rose-50/70 p-0.5 text-xs">
                  {(
                    [
                      { key: "open", label: `Open (${openCount})` },
                      { key: "from_anisha", label: `From Anisha (${fromAnishaCount})` },
                      { key: "done", label: `Done (${doneCount})` },
                      { key: "all", label: `All (${notes.length})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setFilter(tab.key)}
                      className={`rounded-full px-3 py-1 font-medium transition ${
                        filter === tab.key
                          ? "bg-white text-rose-900 shadow-xs"
                          : "text-rose-600 hover:text-rose-900"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {isLoading && <p className="text-sm text-rose-600">Loading notes...</p>}

              {!isLoading && filteredNotes.length === 0 && (
                <p className="text-sm text-rose-600">
                  {filter === "done"
                    ? "No completed notes yet."
                    : filter === "from_anisha"
                      ? "No notes from Anisha yet."
                      : "No open notes — all clear!"}
                </p>
              )}

              <ul className="space-y-2.5">
                {filteredNotes.map((note) => {
                  const badge = categoryBadge(note.category);
                  const isEditing = editingId === note.id;
                  const fromAnisha = note.author_slug === "anisha";

                  return (
                    <li
                      key={note.id}
                      className={`flex items-start gap-3 rounded-xl border px-3.5 py-3 transition ${
                        note.done
                          ? "border-rose-100 bg-rose-50/40 opacity-75"
                          : fromAnisha
                            ? "border-pink-200 bg-pink-50/40"
                            : "border-rose-100 bg-white"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => void handleToggle(note.id, note.done)}
                        aria-label={note.done ? "Mark as open" : "Mark as done"}
                        className="mt-0.5 shrink-0 cursor-pointer text-rose-500 hover:text-rose-700"
                      >
                        {note.done ? (
                          <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                        ) : (
                          <Circle className="h-5 w-5" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        {isEditing ? (
                          <div className="space-y-2">
                            <textarea
                              value={editContent}
                              onChange={(e) => setEditContent(e.target.value)}
                              rows={2}
                              maxLength={2000}
                              className="w-full resize-none rounded-lg border border-rose-200 bg-white px-3 py-2 text-sm text-rose-950 outline-none ring-rose-300 focus:ring-2"
                            />
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap gap-1">
                                {CATEGORIES.map((cat) => (
                                  <button
                                    key={cat.value}
                                    type="button"
                                    onClick={() => setEditCategory(cat.value)}
                                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                                      editCategory === cat.value
                                        ? `${cat.badgeClass} ring-2 ring-rose-300`
                                        : "bg-rose-50 text-rose-700"
                                    }`}
                                  >
                                    {cat.label}
                                  </button>
                                ))}
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setEditingId(null)}
                                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs text-rose-600 hover:bg-rose-50"
                                >
                                  <X className="h-3.5 w-3.5" />
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={isUpdating || !editContent.trim()}
                                  onClick={() => void handleSaveEdit(note.id)}
                                  className="inline-flex items-center gap-1 rounded-full bg-rose-500 px-3 py-1 text-xs font-medium text-white hover:bg-rose-600 disabled:opacity-50"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  Save
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <>
                            <p
                              className={`whitespace-pre-wrap text-sm ${
                                note.done ? "text-rose-500 line-through" : "text-rose-950"
                              }`}
                            >
                              {note.content}
                            </p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-rose-500">
                              {fromAnisha && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-pink-100 px-2 py-0.5 text-[11px] font-semibold text-pink-800">
                                  <Heart className="h-3 w-3 fill-pink-500 text-pink-500" />
                                  From Anisha
                                </span>
                              )}
                              <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${badge.badgeClass}`}
                              >
                                {badge.label}
                              </span>
                              <span>
                                {new Date(note.created_at).toLocaleDateString(undefined, {
                                  month: "short",
                                  day: "numeric",
                                })}
                              </span>
                            </div>
                          </>
                        )}
                      </div>

                      {!isEditing && (
                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => startEditing(note)}
                            aria-label="Edit note"
                            className="rounded-full p-1.5 text-rose-400 hover:bg-rose-50 hover:text-rose-700"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(note.id)}
                            aria-label="Delete note"
                            className="rounded-full p-1.5 text-rose-400 hover:bg-rose-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        </AppShell>
      ) : null}
    </AuthGuard>
  );
}

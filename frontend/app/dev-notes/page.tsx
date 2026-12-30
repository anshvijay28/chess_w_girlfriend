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

const CATEGORIES: { value: DevNoteCategory; label: string }[] = [
  { value: "reminder", label: "Reminder" },
  { value: "idea", label: "Idea" },
  { value: "bug", label: "Bug" },
  { value: "note", label: "Note" },
];

type FilterMode = "open" | "from_anisha" | "done" | "all";

function categoryLabel(cat: DevNoteCategory) {
  return CATEGORIES.find((c) => c.value === cat)?.label ?? cat;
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
      setError(
        err instanceof ApiError ? err.message : "Could not update note."
      );
    }
  }

  async function handleToggle(noteId: string, done: boolean) {
    setError(null);
    try {
      await updateNote({ noteId, patch: { done: !done } });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not update note."
      );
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
      setError(
        err instanceof ApiError ? err.message : "Could not delete note."
      );
    }
  }

  const filteredNotes = notes.filter((n) => {
    if (filter === "open") return !n.done;
    if (filter === "from_anisha") return n.author_slug === "anisha";
    if (filter === "done") return n.done;
    return true;
  });

  const openCount = notes.filter((n) => !n.done).length;
  const fromAnishaCount = notes.filter(
    (n) => n.author_slug === "anisha"
  ).length;
  const doneCount = notes.length - openCount;

  return (
    <AuthGuard>
      {isAnsh ? (
        <AppShell title="Dev Notes">
          <div className="mx-auto max-w-2xl space-y-6">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--fg-muted)]">
                <Code2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                Private to Ansh
              </div>
              <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-[var(--fg)]">
                Dev Notes
              </h1>
              <p className="mt-1 text-sm text-[var(--fg-muted)]">
                Reminders, feature tasks, and notes submitted by Anisha.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="surface-card space-y-3 p-5">
              <label
                htmlFor="dev-note-input"
                className="block text-xs font-medium text-[var(--fg-muted)]"
              >
                New note
              </label>
              <textarea
                id="dev-note-input"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={3}
                maxLength={2000}
                placeholder="Write a reminder, bug, or future improvement..."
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
                  disabled={isCreating || !content.trim()}
                  className="btn-primary"
                >
                  <Plus className="h-4 w-4" strokeWidth={1.75} />
                  {isCreating ? "Saving..." : "Add note"}
                </button>
              </div>
              {error && (
                <p className="text-xs font-medium text-[var(--danger-fg)]">
                  {error}
                </p>
              )}
            </form>

            <section className="surface-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-5 py-3.5">
                <h2 className="text-sm font-semibold text-[var(--fg)]">
                  Notes
                </h2>
                <div className="inline-flex flex-wrap rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 text-xs">
                  {(
                    [
                      { key: "open", label: `Open (${openCount})` },
                      {
                        key: "from_anisha",
                        label: `From Anisha (${fromAnishaCount})`,
                      },
                      { key: "done", label: `Done (${doneCount})` },
                      { key: "all", label: `All (${notes.length})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setFilter(tab.key)}
                      className="rounded-md px-2.5 py-1 font-medium transition-colors"
                      style={
                        filter === tab.key
                          ? {
                              background: "var(--surface)",
                              color: "var(--fg)",
                              boxShadow: "var(--shadow-sm)",
                            }
                          : { color: "var(--fg-muted)" }
                      }
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {isLoading && (
                <div className="space-y-3 p-5">
                  <div className="skeleton h-12 w-full" />
                  <div className="skeleton h-12 w-full" />
                </div>
              )}

              {!isLoading && filteredNotes.length === 0 && (
                <p className="px-5 py-8 text-center text-sm text-[var(--fg-muted)]">
                  {filter === "done"
                    ? "No completed notes yet."
                    : filter === "from_anisha"
                      ? "No notes from Anisha yet."
                      : "No open notes."}
                </p>
              )}

              {filteredNotes.length > 0 && (
                <ul className="divide-y divide-[var(--border)]">
                  {filteredNotes.map((note) => {
                    const isEditing = editingId === note.id;
                    const fromAnisha = note.author_slug === "anisha";

                    return (
                      <li
                        key={note.id}
                        className="flex items-start gap-3 px-5 py-4"
                        style={
                          note.done
                            ? { opacity: 0.65 }
                            : fromAnisha
                              ? { background: "var(--accent-soft)" }
                              : undefined
                        }
                      >
                        <button
                          type="button"
                          onClick={() => void handleToggle(note.id, note.done)}
                          aria-label={
                            note.done ? "Mark as open" : "Mark as done"
                          }
                          className="mt-0.5 shrink-0 cursor-pointer text-[var(--fg-subtle)] hover:text-[var(--fg)]"
                        >
                          {note.done ? (
                            <CheckCircle2
                              className="h-5 w-5"
                              style={{ color: "var(--success-fg)" }}
                              strokeWidth={1.75}
                            />
                          ) : (
                            <Circle className="h-5 w-5" strokeWidth={1.75} />
                          )}
                        </button>

                        <div className="min-w-0 flex-1">
                          {isEditing ? (
                            <div className="space-y-2.5">
                              <textarea
                                value={editContent}
                                onChange={(e) => setEditContent(e.target.value)}
                                rows={2}
                                maxLength={2000}
                                className="field-input resize-none"
                              />
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap gap-1">
                                  {CATEGORIES.map((cat) => (
                                    <button
                                      key={cat.value}
                                      type="button"
                                      onClick={() => setEditCategory(cat.value)}
                                      className="rounded-md border px-2 py-0.5 text-[11px] font-medium"
                                      style={
                                        editCategory === cat.value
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
                                  ))}
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setEditingId(null)}
                                    className="btn-secondary px-2.5 py-1 text-xs"
                                  >
                                    <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isUpdating || !editContent.trim()}
                                    onClick={() => void handleSaveEdit(note.id)}
                                    className="btn-primary px-2.5 py-1 text-xs"
                                  >
                                    <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                                    Save
                                  </button>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <>
                              <p
                                className={`whitespace-pre-wrap text-sm leading-relaxed ${
                                  note.done
                                    ? "text-[var(--fg-muted)] line-through"
                                    : "text-[var(--fg)]"
                                }`}
                              >
                                {note.content}
                              </p>
                              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[var(--fg-subtle)]">
                                {fromAnisha && (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)] px-2 py-0.5 text-[11px] font-medium text-[#fcfcfb]">
                                    <Heart className="h-3 w-3" strokeWidth={1.75} />
                                    From Anisha
                                  </span>
                                )}
                                <span className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--fg-muted)]">
                                  {categoryLabel(note.category)}
                                </span>
                                <span className="font-mono text-[11px]">
                                  {new Date(note.created_at).toLocaleDateString(
                                    undefined,
                                    { month: "short", day: "numeric" }
                                  )}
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
                              className="rounded-md p-1.5 text-[var(--fg-subtle)] hover:bg-[var(--surface-subtle)] hover:text-[var(--fg)]"
                            >
                              <Pencil className="h-4 w-4" strokeWidth={1.75} />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(note.id)}
                              aria-label="Delete note"
                              className="rounded-md p-1.5 text-[var(--fg-subtle)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-fg)]"
                            >
                              <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                            </button>
                          </div>
                        )}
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

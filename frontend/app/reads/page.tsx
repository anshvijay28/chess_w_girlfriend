"use client";

import {
  Archive,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  Flame,
  Lock,
  MessageCircle,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { useState } from "react";
import { ApiError, type DailyReadDetail } from "@/lib/api";
import AppShell from "../components/AppShell";
import AuthGuard from "../components/AuthGuard";
import { useReadArchive, useTodayRead } from "../hooks/useDailyRead";

type ReadsTab = "today" | "archive";

const RATINGS: {
  value: -1 | 0 | 1;
  label: string;
  icon: typeof ThumbsUp;
}[] = [
  { value: 1, label: "Loved it", icon: ThumbsUp },
  { value: 0, label: "Interesting", icon: Sparkles },
  { value: -1, label: "Not our vibe", icon: ThumbsDown },
];

function formatRating(rating: number | null | undefined): string | null {
  if (rating === 1) return "Loved it";
  if (rating === 0) return "Interesting";
  if (rating === -1) return "Not our vibe";
  return null;
}

function formatDateLabel(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
}

function formatFaceTimeSummary(read: DailyReadDetail): string {
  const lines = [
    `Today's Read (${read.read_date}): ${read.article.title}`,
    `${read.article.source_name} - ${read.article.url}`,
    "",
  ];
  if (read.discussion_prompts.length > 0) {
    lines.push("Discussion prompts:");
    read.discussion_prompts.forEach((q, idx) => lines.push(`${idx + 1}. ${q}`));
  }
  return lines.join("\n").trim();
}

export default function DailyReadPage() {
  const [tab, setTab] = useState<ReadsTab>("today");
  const [copied, setCopied] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const {
    todayRead,
    isLoading,
    error,
    toggleRead,
    saveRating,
    selectPick,
    isTogglingRead,
    isSavingRating,
  } = useTodayRead(tab === "today");

  const { data: archive, isLoading: archiveLoading } = useReadArchive(
    tab === "archive"
  );

  async function handleToggleRead() {
    if (!todayRead) return;
    setActionError(null);
    try {
      await toggleRead({
        dailyReadId: todayRead.id,
        isRead: !todayRead.your_response.is_read,
      });
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "Could not update read status."
      );
    }
  }

  async function handleRate(rating: -1 | 0 | 1) {
    if (!todayRead) return;
    setActionError(null);
    try {
      await saveRating({ dailyReadId: todayRead.id, rating });
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "Could not save rating."
      );
    }
  }

  async function handleSelectPick(index: number) {
    if (!todayRead || !todayRead.can_swap) return;
    if (index === (todayRead.active_pick_index ?? 0)) return;
    setActionError(null);
    try {
      await selectPick(index);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "Could not switch today's pick."
      );
    }
  }

  async function handleCopyForFaceTime() {
    if (!todayRead) return;
    try {
      await navigator.clipboard.writeText(formatFaceTimeSummary(todayRead));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setActionError("Could not copy to clipboard.");
    }
  }

  const picks = todayRead?.daily_picks ?? [];
  const activeIdx = todayRead?.active_pick_index ?? 0;

  return (
    <AuthGuard>
      <AppShell title="Daily Read">
        <div className="mx-auto max-w-3xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-[var(--fg)]">
                Daily Read
              </h1>
              <p className="mt-0.5 text-sm text-[var(--fg-muted)]">
                One curated article a day. Refreshes at 6 AM LA time.
              </p>
            </div>

            <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-1 text-sm">
              <button
                type="button"
                onClick={() => setTab("today")}
                className="inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 font-medium transition-colors"
                style={
                  tab === "today"
                    ? {
                        background: "var(--surface)",
                        color: "var(--fg)",
                        boxShadow: "var(--shadow-sm)",
                      }
                    : { color: "var(--fg-muted)" }
                }
              >
                <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
                Today
              </button>
              <button
                type="button"
                onClick={() => setTab("archive")}
                className="inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 font-medium transition-colors"
                style={
                  tab === "archive"
                    ? {
                        background: "var(--surface)",
                        color: "var(--fg)",
                        boxShadow: "var(--shadow-sm)",
                      }
                    : { color: "var(--fg-muted)" }
                }
              >
                <Archive className="h-3.5 w-3.5" strokeWidth={1.75} />
                Archive
              </button>
            </div>
          </div>

          {tab === "today" && (
            <>
              {isLoading && (
                <div className="surface-card space-y-4 p-6">
                  <div className="skeleton h-44 w-full" />
                  <div className="skeleton h-7 w-3/4" />
                  <div className="skeleton h-16 w-full" />
                  <p className="text-xs text-[var(--fg-muted)]">
                    Curating today&apos;s article from feeds. The first pick of
                    the day can take a few seconds.
                  </p>
                </div>
              )}

              {!isLoading && error && (
                <div
                  className="rounded-xl border p-4 text-sm"
                  style={{
                    background: "var(--danger-bg)",
                    borderColor: "var(--danger-border)",
                    color: "var(--danger-fg)",
                  }}
                >
                  {error instanceof ApiError
                    ? error.message
                    : "Could not load today's read right now."}
                </div>
              )}

              {todayRead && (
                <div className="space-y-5">
                  <div className="surface-card flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-[var(--fg)]">
                        {formatDateLabel(todayRead.read_date)}
                      </span>
                      {todayRead.streak > 0 && (
                        <span
                          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-xs font-semibold"
                          style={{
                            background: "var(--warn-bg)",
                            color: "var(--warn-fg)",
                          }}
                        >
                          <Flame className="h-3.5 w-3.5" strokeWidth={1.75} />
                          {todayRead.streak}-day streak
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {[todayRead.your_response, todayRead.partner_response].map(
                        (resp) => (
                          <span
                            key={resp.player.id}
                            className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-medium"
                            style={
                              resp.is_read
                                ? {
                                    background: "var(--success-bg)",
                                    borderColor: "var(--success-border)",
                                    color: "var(--success-fg)",
                                  }
                                : {
                                    background: "var(--surface-subtle)",
                                    borderColor: "var(--border)",
                                    color: "var(--fg-muted)",
                                  }
                            }
                          >
                            <CheckCircle2
                              className="h-3.5 w-3.5"
                              strokeWidth={1.75}
                            />
                            {resp.player.display_name}:{" "}
                            {resp.is_read ? "Read" : "Unread"}
                          </span>
                        )
                      )}
                    </div>
                  </div>

                  <article className="surface-card overflow-hidden">
                    {todayRead.article.image_url && (
                      <div className="h-52 w-full overflow-hidden border-b border-[var(--border)] bg-[var(--surface-subtle)] sm:h-60">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={todayRead.article.image_url}
                          alt=""
                          className="h-full w-full object-cover"
                          onError={(e) => {
                            (
                              e.currentTarget.parentElement as HTMLElement
                            ).style.display = "none";
                          }}
                        />
                      </div>
                    )}

                    <div className="space-y-4 p-6">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--fg-muted)]">
                        <span className="rounded-md bg-[var(--accent-soft)] px-2.5 py-1 font-medium text-[var(--accent-fg)]">
                          {todayRead.article.source_name}
                        </span>
                        {todayRead.article.read_time_mins && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 font-mono text-[11px]">
                            <Clock className="h-3 w-3" strokeWidth={1.75} />~
                            {todayRead.article.read_time_mins} min read
                          </span>
                        )}
                        {todayRead.article.published_at && (
                          <span className="font-mono text-[11px] text-[var(--fg-subtle)]">
                            {new Date(
                              todayRead.article.published_at
                            ).toLocaleDateString(undefined, {
                              month: "short",
                              day: "numeric",
                            })}
                          </span>
                        )}
                      </div>

                      <div>
                        <h2 className="text-2xl font-semibold leading-snug tracking-tight text-[var(--fg)] sm:text-3xl">
                          {todayRead.article.title}
                        </h2>
                        {todayRead.article.author && (
                          <p className="mt-1 text-xs text-[var(--fg-subtle)]">
                            By {todayRead.article.author}
                          </p>
                        )}
                      </div>

                      {todayRead.why_picked && (
                        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
                          <p className="text-xs font-semibold text-[var(--fg)]">
                            Why this pick
                          </p>
                          <p className="mt-1 text-sm leading-relaxed text-[var(--fg-muted)]">
                            {todayRead.why_picked}
                          </p>
                        </div>
                      )}

                      {todayRead.article.matched_topics.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {todayRead.article.matched_topics.map((topic) => (
                            <span
                              key={topic}
                              className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-xs text-[var(--fg-muted)]"
                            >
                              {topic}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <a
                            href={todayRead.article.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-primary"
                          >
                            <span>Open article</span>
                            <ExternalLink className="h-4 w-4" strokeWidth={1.75} />
                          </a>

                          <button
                            type="button"
                            onClick={() => void handleToggleRead()}
                            disabled={isTogglingRead}
                            className="btn-secondary"
                            style={
                              todayRead.your_response.is_read
                                ? {
                                    background: "var(--success-bg)",
                                    borderColor: "var(--success-border)",
                                    color: "var(--success-fg)",
                                  }
                                : undefined
                            }
                          >
                            <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                            {todayRead.your_response.is_read
                              ? "Marked read"
                              : "Mark as read"}
                          </button>
                        </div>

                        {todayRead.can_swap && picks.length > 1 ? (
                          <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-1 text-xs">
                            <button
                              type="button"
                              onClick={() =>
                                void handleSelectPick(
                                  (activeIdx - 1 + picks.length) % picks.length
                                )
                              }
                              aria-label="Previous pick"
                              title="Previous pick"
                              className="rounded-md p-1 text-[var(--fg-muted)] hover:bg-[var(--surface)] hover:text-[var(--fg)]"
                            >
                              <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </button>
                            {picks.map((pick, idx) => {
                              const active = idx === activeIdx;
                              return (
                                <button
                                  key={pick.article.id}
                                  type="button"
                                  onClick={() => void handleSelectPick(idx)}
                                  aria-pressed={active}
                                  className="rounded-md px-2.5 py-1 font-medium transition-colors"
                                  style={
                                    active
                                      ? {
                                          background: "var(--accent)",
                                          color: "#fcfcfb",
                                        }
                                      : { color: "var(--fg-muted)" }
                                  }
                                >
                                  Pick {idx + 1}
                                </button>
                              );
                            })}
                            <button
                              type="button"
                              onClick={() =>
                                void handleSelectPick((activeIdx + 1) % picks.length)
                              }
                              aria-label="Next pick"
                              title="Next pick"
                              className="rounded-md p-1 text-[var(--fg-muted)] hover:bg-[var(--surface)] hover:text-[var(--fg)]"
                            >
                              <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </button>
                          </div>
                        ) : (
                          <span
                            title={todayRead.swap_locked_reason ?? undefined}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-xs text-[var(--fg-subtle)]"
                          >
                            <Lock className="h-3 w-3" strokeWidth={1.75} />
                            Pick locked
                          </span>
                        )}
                      </div>

                      {actionError && (
                        <p className="text-xs font-medium text-[var(--danger-fg)]">
                          {actionError}
                        </p>
                      )}
                    </div>
                  </article>

                  {todayRead.discussion_prompts.length > 0 && (
                    <section className="surface-card p-6">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <MessageCircle
                            className="h-4 w-4 text-[var(--accent)]"
                            strokeWidth={1.75}
                          />
                          <h3 className="text-base font-semibold text-[var(--fg)]">
                            Discussion prompts
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCopyForFaceTime()}
                          className="btn-secondary px-2.5 py-1.5 text-xs"
                        >
                          {copied ? (
                            <>
                              <Check
                                className="h-3.5 w-3.5"
                                style={{ color: "var(--success-fg)" }}
                                strokeWidth={1.75}
                              />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                              Copy summary
                            </>
                          )}
                        </button>
                      </div>
                      <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-[var(--fg-muted)]">
                        {todayRead.discussion_prompts.map((q, idx) => (
                          <li key={idx} className="flex gap-3">
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[var(--surface-subtle)] font-mono text-xs font-semibold text-[var(--fg)]">
                              {idx + 1}
                            </span>
                            <span>{q}</span>
                          </li>
                        ))}
                      </ol>
                    </section>
                  )}

                  <section className="surface-card space-y-3.5 p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-base font-semibold text-[var(--fg)]">
                          Rate this pick
                        </h3>
                        <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
                          Ratings tune future daily picks.
                        </p>
                      </div>
                      {formatRating(todayRead.partner_response.rating) && (
                        <span className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--fg-muted)]">
                          {todayRead.partner_response.player.display_name}:{" "}
                          {formatRating(todayRead.partner_response.rating)}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {RATINGS.map((r) => {
                        const Icon = r.icon;
                        const selected =
                          todayRead.your_response.rating === r.value;
                        return (
                          <button
                            key={r.value}
                            type="button"
                            disabled={isSavingRating}
                            onClick={() => void handleRate(r.value)}
                            aria-pressed={selected}
                            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors"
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
                            <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                            {r.label}
                          </button>
                        );
                      })}
                    </div>
                  </section>
                </div>
              )}
            </>
          )}

          {tab === "archive" && (
            <section className="space-y-4">
              {archiveLoading && (
                <div className="space-y-3">
                  <div className="skeleton h-28 w-full" />
                  <div className="skeleton h-28 w-full" />
                </div>
              )}
              {!archiveLoading && (!archive || archive.length === 0) && (
                <div className="surface-card p-6 text-sm text-[var(--fg-muted)]">
                  No archived reads yet. Past articles will appear here.
                </div>
              )}
              {archive?.map((item) => (
                <article
                  key={item.id}
                  className="surface-card space-y-3 p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--fg-muted)]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[var(--fg)]">
                        {formatDateLabel(item.read_date)}
                      </span>
                      <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 font-medium text-[var(--accent-fg)]">
                        {item.article.source_name}
                      </span>
                    </div>
                    {item.both_read && (
                      <span
                        className="inline-flex items-center gap-1 font-medium"
                        style={{ color: "var(--success-fg)" }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Both read
                      </span>
                    )}
                  </div>

                  <a
                    href={item.article.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group inline-flex items-start gap-1.5 text-lg font-semibold tracking-tight text-[var(--fg)] hover:text-[var(--accent)]"
                  >
                    <span>{item.article.title}</span>
                    <ExternalLink
                      className="mt-1 h-4 w-4 shrink-0 text-[var(--fg-subtle)] group-hover:text-[var(--accent)]"
                      strokeWidth={1.75}
                    />
                  </a>

                  <div className="flex flex-wrap gap-2 pt-1 text-xs">
                    {[item.your_response, item.partner_response].map((resp) => {
                      const ratingLabel = formatRating(resp.rating);
                      return (
                        <span
                          key={resp.player.id}
                          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[var(--fg-muted)]"
                        >
                          <strong className="font-medium text-[var(--fg)]">
                            {resp.player.display_name}:
                          </strong>
                          {ratingLabel ?? (resp.is_read ? "Read" : "Unread")}
                        </span>
                      );
                    })}
                  </div>
                </article>
              ))}
            </section>
          )}
        </div>
      </AppShell>
    </AuthGuard>
  );
}

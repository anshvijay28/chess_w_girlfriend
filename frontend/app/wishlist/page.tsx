"use client";

import {
  Check,
  CheckCircle2,
  Circle,
  ExternalLink,
  Gift,
  Lock,
  Pencil,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";
import { ApiError } from "@/lib/api";
import type { WishlistItem, WishlistPriority } from "@/lib/wishlist";
import AppShell from "../components/AppShell";
import AuthGuard from "../components/AuthGuard";
import { useWishlist } from "../hooks/useWishlist";

type ActiveTab = "partner" | "mine";
type MineFilter = "active" | "received" | "all";
type PartnerFilter = "needed" | "purchased" | "all";

const PRIORITIES: { value: WishlistPriority; label: string }[] = [
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];

function priorityLabel(priority: WishlistPriority): string {
  return PRIORITIES.find((p) => p.value === priority)?.label ?? priority;
}

function priorityStyle(priority: WishlistPriority): React.CSSProperties {
  if (priority === "high") {
    return {
      background: "var(--accent-soft)",
      color: "var(--accent-fg)",
      borderColor: "var(--accent-border)",
    };
  }
  if (priority === "low") {
    return {
      background: "var(--surface-subtle)",
      color: "var(--fg-subtle)",
      borderColor: "var(--border)",
    };
  }
  return {
    background: "var(--surface-subtle)",
    color: "var(--fg-muted)",
    borderColor: "var(--border)",
  };
}

function formatLinkHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Open link";
  }
}

export default function WishlistPage() {
  const {
    overview,
    isLoading,
    createItem,
    updateItem,
    setPurchased,
    deleteItem,
    isCreating,
    isUpdating,
  } = useWishlist();

  const [activeTab, setActiveTab] = useState<ActiveTab>("mine");
  const [mineFilter, setMineFilter] = useState<MineFilter>("active");
  const [partnerFilter, setPartnerFilter] = useState<PartnerFilter>("needed");

  // Add form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [price, setPrice] = useState("");
  const [notes, setNotes] = useState("");
  const [priority, setPriority] = useState<WishlistPriority>("medium");

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editUrl, setEditUrl] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editPriority, setEditPriority] = useState<WishlistPriority>("medium");

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const myItems = overview?.mine ?? [];
  const partnerItems = overview?.partner ?? [];
  const partnerName = overview?.partner_name ?? "Partner";

  const activeMyCount = myItems.filter((i) => !i.received).length;
  const neededPartnerCount = partnerItems.filter(
    (i) => !i.received && !i.purchased
  ).length;

  const visibleMyItems = myItems.filter((item) => {
    if (mineFilter === "active") return !item.received;
    if (mineFilter === "received") return item.received;
    return true;
  });

  const visiblePartnerItems = partnerItems.filter((item) => {
    if (partnerFilter === "needed") return !item.received && !item.purchased;
    if (partnerFilter === "purchased") return Boolean(item.purchased);
    return true;
  });

  function resetAddForm() {
    setTitle("");
    setUrl("");
    setPrice("");
    setNotes("");
    setPriority("medium");
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setErrorMsg(null);
    try {
      await createItem({
        title: title.trim(),
        url: url.trim() || null,
        price: price.trim() || null,
        notes: notes.trim() || null,
        priority,
      });
      resetAddForm();
      setShowAddForm(false);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : "Could not add item."
      );
    }
  }

  function startEdit(item: WishlistItem) {
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditUrl(item.url ?? "");
    setEditPrice(item.price ?? "");
    setEditNotes(item.notes ?? "");
    setEditPriority(item.priority);
    setConfirmDeleteId(null);
    setErrorMsg(null);
  }

  async function handleSaveEdit(itemId: string) {
    if (!editTitle.trim()) return;
    setErrorMsg(null);
    try {
      await updateItem({
        itemId,
        patch: {
          title: editTitle.trim(),
          url: editUrl.trim() || null,
          price: editPrice.trim() || null,
          notes: editNotes.trim() || null,
          priority: editPriority,
        },
      });
      setEditingId(null);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : "Could not update item."
      );
    }
  }

  async function handleToggleReceived(item: WishlistItem) {
    setErrorMsg(null);
    try {
      await updateItem({
        itemId: item.id,
        patch: { received: !item.received },
      });
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : "Could not update item."
      );
    }
  }

  async function handleTogglePurchased(item: WishlistItem) {
    setErrorMsg(null);
    try {
      await setPurchased({
        itemId: item.id,
        purchased: !item.purchased,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : "Could not update purchased status."
      );
    }
  }

  async function handleDelete(itemId: string) {
    setErrorMsg(null);
    try {
      await deleteItem(itemId);
      setConfirmDeleteId(null);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : "Could not delete item."
      );
    }
  }

  return (
    <AuthGuard>
      <AppShell>
        <div className="mx-auto max-w-3xl space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-[var(--fg)]">
                Wishlist
              </h1>
              <p className="mt-1 text-sm text-[var(--fg-muted)]">
                Keep your own list up to date and browse {partnerName}&apos;s
                list for gift ideas.
              </p>
            </div>

            {activeTab === "mine" && (
              <button
                type="button"
                onClick={() => {
                  setShowAddForm((prev) => !prev);
                  setErrorMsg(null);
                }}
                className="btn-primary cursor-pointer"
              >
                {showAddForm ? (
                  <>
                    <X className="h-4 w-4" strokeWidth={1.75} />
                    <span>Close</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" strokeWidth={1.75} />
                    <span>Add item</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Primary Switcher: My Wishlist vs Partner's Wishlist */}
          <div
            role="tablist"
            aria-label="Wishlist owner"
            className="grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "mine"}
              onClick={() => {
                setActiveTab("mine");
                setErrorMsg(null);
              }}
              className="flex cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors"
              style={
                activeTab === "mine"
                  ? {
                      background: "var(--surface)",
                      color: "var(--fg)",
                      boxShadow: "var(--shadow-sm)",
                    }
                  : { color: "var(--fg-muted)" }
              }
            >
              <Gift className="h-4 w-4" strokeWidth={1.75} />
              <span>My Wishlist</span>
              <span className="rounded-md bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-xs tabular-nums text-[var(--fg-muted)]">
                {activeMyCount}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "partner"}
              onClick={() => {
                setActiveTab("partner");
                setShowAddForm(false);
                setEditingId(null);
                setErrorMsg(null);
              }}
              className="flex cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors"
              style={
                activeTab === "partner"
                  ? {
                      background: "var(--surface)",
                      color: "var(--fg)",
                      boxShadow: "var(--shadow-sm)",
                    }
                  : { color: "var(--fg-muted)" }
              }
            >
              <ShoppingBag className="h-4 w-4" strokeWidth={1.75} />
              <span>{partnerName}&apos;s Wishlist</span>
              <span className="rounded-md bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-xs tabular-nums text-[var(--fg-muted)]">
                {neededPartnerCount}
              </span>
            </button>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border px-4 py-2.5 text-sm"
              style={{
                background: "var(--danger-bg)",
                borderColor: "var(--danger-border)",
                color: "var(--danger-fg)",
              }}
            >
              {errorMsg}
            </div>
          )}

          {/* Add Item Form (My Wishlist only) */}
          {activeTab === "mine" && showAddForm && (
            <form
              onSubmit={handleCreate}
              className="surface-card space-y-4 p-5"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--fg)]">
                  New wishlist item
                </h2>
              </div>

              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="wl-title"
                    className="mb-1 block text-xs font-medium text-[var(--fg-muted)]"
                  >
                    Item name
                  </label>
                  <input
                    id="wl-title"
                    type="text"
                    required
                    maxLength={160}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Ceramic matcha bowl set"
                    className="field-input"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="wl-url"
                      className="mb-1 block text-xs font-medium text-[var(--fg-muted)]"
                    >
                      Link (optional)
                    </label>
                    <input
                      id="wl-url"
                      type="text"
                      inputMode="url"
                      maxLength={1000}
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      placeholder="https://..."
                      className="field-input"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="wl-price"
                      className="mb-1 block text-xs font-medium text-[var(--fg-muted)]"
                    >
                      Price (optional)
                    </label>
                    <input
                      id="wl-price"
                      type="text"
                      maxLength={40}
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      placeholder="e.g. $45"
                      className="field-input"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="wl-notes"
                    className="mb-1 block text-xs font-medium text-[var(--fg-muted)]"
                  >
                    Notes (optional)
                  </label>
                  <textarea
                    id="wl-notes"
                    rows={2}
                    maxLength={600}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Size, color, scent, or other preferences"
                    className="field-input"
                  />
                </div>

                <div>
                  <span className="mb-1.5 block text-xs font-medium text-[var(--fg-muted)]">
                    Priority
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {PRIORITIES.map((p) => (
                      <button
                        key={p.value}
                        type="button"
                        onClick={() => setPriority(p.value)}
                        className="cursor-pointer rounded-md border px-3 py-1.5 text-xs font-medium transition-colors"
                        style={
                          priority === p.value
                            ? {
                                background: "var(--accent-soft)",
                                color: "var(--accent-fg)",
                                borderColor: "var(--accent-border)",
                              }
                            : {
                                background: "var(--surface-subtle)",
                                color: "var(--fg-muted)",
                                borderColor: "var(--border)",
                              }
                        }
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-3">
                <button
                  type="button"
                  onClick={() => {
                    resetAddForm();
                    setShowAddForm(false);
                  }}
                  className="btn-secondary cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating || !title.trim()}
                  className="btn-primary cursor-pointer"
                >
                  {isCreating ? "Saving..." : "Save item"}
                </button>
              </div>
            </form>
          )}

          {/* Partner privacy notice */}
          {activeTab === "partner" && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-3 text-xs text-[var(--fg-muted)]">
              <Lock
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--fg-subtle)]"
                strokeWidth={1.75}
              />
              <span>
                Only you can see items you mark as purchased. {partnerName} will
                not see this status on their list.
              </span>
            </div>
          )}

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {activeTab === "mine" ? (
              <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 text-xs">
                {(
                  [
                    { key: "active", label: "Active" },
                    { key: "received", label: "Received" },
                    { key: "all", label: "All" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setMineFilter(f.key)}
                    className="cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors"
                    style={
                      mineFilter === f.key
                        ? {
                            background: "var(--surface)",
                            color: "var(--fg)",
                            boxShadow: "var(--shadow-sm)",
                          }
                        : { color: "var(--fg-muted)" }
                    }
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 text-xs">
                {(
                  [
                    { key: "needed", label: "Still needed" },
                    { key: "purchased", label: "Purchased" },
                    { key: "all", label: "All" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setPartnerFilter(f.key)}
                    className="cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors"
                    style={
                      partnerFilter === f.key
                        ? {
                            background: "var(--surface)",
                            color: "var(--fg)",
                            boxShadow: "var(--shadow-sm)",
                          }
                        : { color: "var(--fg-muted)" }
                    }
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}

            <span className="font-mono text-xs tabular-nums text-[var(--fg-subtle)]">
              {activeTab === "mine"
                ? `${visibleMyItems.length} item${visibleMyItems.length === 1 ? "" : "s"}`
                : `${visiblePartnerItems.length} item${visiblePartnerItems.length === 1 ? "" : "s"}`}
            </span>
          </div>

          {/* Items List */}
          {isLoading ? (
            <div className="surface-card space-y-3 p-5">
              <div className="skeleton h-14 w-full" />
              <div className="skeleton h-14 w-full" />
              <div className="skeleton h-14 w-full" />
            </div>
          ) : activeTab === "mine" ? (
            visibleMyItems.length === 0 ? (
              <div className="surface-card p-8 text-center">
                <p className="text-sm font-medium text-[var(--fg)]">
                  {myItems.length === 0
                    ? "Your wishlist is empty."
                    : "No items match this filter."}
                </p>
                <p className="mt-1 text-xs text-[var(--fg-muted)]">
                  {myItems.length === 0
                    ? `Add gift ideas so ${partnerName} knows what you would like.`
                    : "Switch filters or add a new item above."}
                </p>
                {myItems.length === 0 && !showAddForm && (
                  <button
                    type="button"
                    onClick={() => setShowAddForm(true)}
                    className="btn-primary mt-4 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" strokeWidth={1.75} />
                    <span>Add your first item</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="surface-card divide-y divide-[var(--border)]">
                {visibleMyItems.map((item) => {
                  const isEditing = editingId === item.id;

                  if (isEditing) {
                    return (
                      <div key={item.id} className="space-y-3 p-4 sm:p-5">
                        <div>
                          <label className="mb-1 block text-xs font-medium text-[var(--fg-muted)]">
                            Item name
                          </label>
                          <input
                            type="text"
                            maxLength={160}
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="field-input"
                          />
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-xs font-medium text-[var(--fg-muted)]">
                              Link
                            </label>
                            <input
                              type="text"
                              inputMode="url"
                              maxLength={1000}
                              value={editUrl}
                              onChange={(e) => setEditUrl(e.target.value)}
                              placeholder="https://..."
                              className="field-input"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-medium text-[var(--fg-muted)]">
                              Price
                            </label>
                            <input
                              type="text"
                              maxLength={40}
                              value={editPrice}
                              onChange={(e) => setEditPrice(e.target.value)}
                              placeholder="e.g. $45"
                              className="field-input"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-[var(--fg-muted)]">
                            Notes
                          </label>
                          <textarea
                            rows={2}
                            maxLength={600}
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            className="field-input"
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <div className="flex gap-1.5">
                            {PRIORITIES.map((p) => (
                              <button
                                key={p.value}
                                type="button"
                                onClick={() => setEditPriority(p.value)}
                                className="cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium"
                                style={
                                  editPriority === p.value
                                    ? {
                                        background: "var(--accent-soft)",
                                        color: "var(--accent-fg)",
                                        borderColor: "var(--accent-border)",
                                      }
                                    : {
                                        background: "var(--surface-subtle)",
                                        color: "var(--fg-muted)",
                                        borderColor: "var(--border)",
                                      }
                                }
                              >
                                {p.label}
                              </button>
                            ))}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="btn-secondary cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={isUpdating || !editTitle.trim()}
                              onClick={() => handleSaveEdit(item.id)}
                              className="btn-primary cursor-pointer"
                            >
                              <Check className="h-4 w-4" strokeWidth={1.75} />
                              <span>Save</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={item.id}
                      className="flex items-start gap-3 p-4 sm:p-5"
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleReceived(item)}
                        disabled={isUpdating}
                        aria-label={
                          item.received
                            ? "Mark as not received"
                            : "Mark as received"
                        }
                        title={
                          item.received
                            ? "Mark as active"
                            : "Mark as received"
                        }
                        className="mt-0.5 shrink-0 cursor-pointer text-[var(--fg-subtle)] transition-colors hover:text-[var(--accent)]"
                      >
                        {item.received ? (
                          <CheckCircle2
                            className="h-5 w-5 text-[var(--success-fg)]"
                            strokeWidth={1.75}
                          />
                        ) : (
                          <Circle className="h-5 w-5" strokeWidth={1.75} />
                        )}
                      </button>

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-sm font-medium ${
                              item.received
                                ? "text-[var(--fg-subtle)] line-through"
                                : "text-[var(--fg)]"
                            }`}
                          >
                            {item.title}
                          </span>
                          {item.price && (
                            <span className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 font-mono text-xs font-medium text-[var(--fg)]">
                              {item.price}
                            </span>
                          )}
                          <span
                            className="rounded-md border px-2 py-0.5 text-[11px] font-medium"
                            style={priorityStyle(item.priority)}
                          >
                            {priorityLabel(item.priority)}
                          </span>
                          {item.received && (
                            <span
                              className="rounded-md border px-2 py-0.5 text-[11px] font-medium"
                              style={{
                                background: "var(--success-bg)",
                                color: "var(--success-fg)",
                                borderColor: "var(--success-border)",
                              }}
                            >
                              Received
                            </span>
                          )}
                        </div>

                        {item.notes && (
                          <p className="text-sm leading-relaxed text-[var(--fg-muted)]">
                            {item.notes}
                          </p>
                        )}

                        {item.url && (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
                          >
                            <span>{formatLinkHost(item.url)}</span>
                            <ExternalLink
                              className="h-3 w-3"
                              strokeWidth={1.75}
                            />
                          </a>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {confirmDeleteId === item.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDelete(item.id)}
                              className="cursor-pointer rounded-md border px-2 py-1 text-xs font-medium"
                              style={{
                                background: "var(--danger-bg)",
                                borderColor: "var(--danger-border)",
                                color: "var(--danger-fg)",
                              }}
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="cursor-pointer rounded-md px-2 py-1 text-xs text-[var(--fg-muted)] hover:bg-[var(--surface-subtle)]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => startEdit(item)}
                              aria-label="Edit item"
                              className="cursor-pointer rounded-lg p-1.5 text-[var(--fg-subtle)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--fg)]"
                            >
                              <Pencil className="h-4 w-4" strokeWidth={1.75} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              aria-label="Delete item"
                              className="cursor-pointer rounded-lg p-1.5 text-[var(--fg-subtle)] transition-colors hover:bg-[var(--danger-bg)] hover:text-[var(--danger-fg)]"
                            >
                              <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : visiblePartnerItems.length === 0 ? (
            <div className="surface-card p-8 text-center">
              <p className="text-sm font-medium text-[var(--fg)]">
                {partnerItems.length === 0
                  ? `${partnerName} has not added any items yet.`
                  : "No items match this filter."}
              </p>
              <p className="mt-1 text-xs text-[var(--fg-muted)]">
                {partnerItems.length === 0
                  ? "Items they add will appear here automatically."
                  : "Try switching the filter above."}
              </p>
            </div>
          ) : (
            <div className="surface-card divide-y divide-[var(--border)]">
              {visiblePartnerItems.map((item) => {
                const isPurchased = Boolean(item.purchased);
                return (
                  <div
                    key={item.id}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-sm font-medium ${
                            item.received || isPurchased
                              ? "text-[var(--fg-subtle)] line-through"
                              : "text-[var(--fg)]"
                          }`}
                        >
                          {item.title}
                        </span>
                        {item.price && (
                          <span className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 font-mono text-xs font-medium text-[var(--fg)]">
                            {item.price}
                          </span>
                        )}
                        <span
                          className="rounded-md border px-2 py-0.5 text-[11px] font-medium"
                          style={priorityStyle(item.priority)}
                        >
                          {priorityLabel(item.priority)}
                        </span>
                        {item.received && (
                          <span
                            className="rounded-md border px-2 py-0.5 text-[11px] font-medium"
                            style={{
                              background: "var(--surface-subtle)",
                              color: "var(--fg-subtle)",
                              borderColor: "var(--border)",
                            }}
                          >
                            Received
                          </span>
                        )}
                      </div>

                      {item.notes && (
                        <p className="text-sm leading-relaxed text-[var(--fg-muted)]">
                          {item.notes}
                        </p>
                      )}

                      {item.url && (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
                        >
                          <span>{formatLinkHost(item.url)}</span>
                          <ExternalLink
                            className="h-3 w-3"
                            strokeWidth={1.75}
                          />
                        </a>
                      )}
                    </div>

                    {!item.received && (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => handleTogglePurchased(item)}
                        className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors"
                        style={
                          isPurchased
                            ? {
                                background: "var(--success-bg)",
                                borderColor: "var(--success-border)",
                                color: "var(--success-fg)",
                              }
                            : {
                                background: "var(--surface-subtle)",
                                borderColor: "var(--border)",
                                color: "var(--fg)",
                              }
                        }
                      >
                        {isPurchased ? (
                          <>
                            <Check className="h-3.5 w-3.5" strokeWidth={2} />
                            <span>Purchased</span>
                          </>
                        ) : (
                          <>
                            <ShoppingBag
                              className="h-3.5 w-3.5"
                              strokeWidth={1.75}
                            />
                            <span>Mark purchased</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </AppShell>
    </AuthGuard>
  );
}

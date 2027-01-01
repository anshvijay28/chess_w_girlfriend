"use client";

import {
  Crown,
  Monitor,
  Moon,
  RotateCcw,
  Sparkles,
  Sun,
  SunMoon,
  Zap,
} from "lucide-react";
import { useState } from "react";
import AppShell from "../components/AppShell";
import AuthGuard from "../components/AuthGuard";
import { useAuth } from "../hooks/useAuth";
import {
  useSettings,
  type AnimationSpeed,
  type ChessSettings,
  type TangoErrorDelayMs,
  type TangoTapOrder,
  type ThemePreference,
} from "../hooks/useSettings";

type SettingsTab = "chess" | "tango" | "general";

const TANGO_DELAY_OPTIONS: {
  value: TangoErrorDelayMs;
  label: string;
  description: string;
}[] = [
  {
    value: 0,
    label: "Instant",
    description: "Highlight violations immediately on tap.",
  },
  {
    value: 400,
    label: "Short delay (0.4s)",
    description: "Avoids red flashes when double-tapping to Moon.",
  },
  {
    value: 1000,
    label: "1 second",
    description: "Gives time to finish placing nearby tiles first.",
  },
];

const TANGO_TAP_ORDER_OPTIONS: {
  value: TangoTapOrder;
  label: string;
  description: string;
}[] = [
  {
    value: "sun-first",
    label: "Sun first",
    description: "Empty -> Sun -> Moon -> Empty",
  },
  {
    value: "moon-first",
    label: "Moon first",
    description: "Empty -> Moon -> Sun -> Empty",
  },
];

const ANIMATION_OPTIONS: {
  value: AnimationSpeed;
  title: string;
  description: string;
  icon: typeof Sparkles;
}[] = [
  {
    value: "normal",
    title: "Normal",
    description: "Smooth sliding piece animations (300ms).",
    icon: Sparkles,
  },
  {
    value: "instant",
    title: "Instant",
    description: "Pieces snap immediately with zero delay.",
    icon: Zap,
  },
];

const THEME_OPTIONS: {
  value: ThemePreference;
  label: string;
  icon: typeof Monitor;
}[] = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
];

const ARROW_COLOR_PRESETS = [
  { label: "Amber", hex: "#d97706" },
  { label: "Emerald", hex: "#059669" },
  { label: "Crimson", hex: "#e11d48" },
  { label: "Blue", hex: "#2563eb" },
  { label: "Violet", hex: "#7c3aed" },
  { label: "Slate", hex: "#475569" },
] as const;

const ARROW_SLOTS: {
  key: keyof Pick<
    ChessSettings,
    "arrowColor" | "secondaryArrowColor" | "tertiaryArrowColor"
  >;
  label: string;
  shortcut: string;
}[] = [
  {
    key: "arrowColor",
    label: "Primary arrow",
    shortcut: "Right-click and drag",
  },
  {
    key: "secondaryArrowColor",
    label: "Secondary arrow",
    shortcut: "Shift + Right-click and drag",
  },
  {
    key: "tertiaryArrowColor",
    label: "Tertiary arrow",
    shortcut: "Ctrl + Right-click and drag",
  },
];

export default function SettingsPage() {
  const { player } = useAuth();
  const {
    theme,
    setTheme,
    chessSettings,
    updateChessSettings,
    resetChessSettings,
    tangoSettings,
    updateTangoSettings,
    resetTangoSettings,
  } = useSettings();
  const [activeTab, setActiveTab] = useState<SettingsTab>("chess");

  return (
    <AuthGuard>
      <AppShell title="Settings">
        <div className="mx-auto max-w-2xl space-y-6">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--fg)]">
              Settings
            </h1>
            <p className="mt-1 text-sm text-[var(--fg-muted)]">
              Personal preferences for{" "}
              <span className="font-medium text-[var(--fg)]">
                {player?.display_name ?? "your account"}
              </span>
              . Changes only affect your own view.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Settings sections"
            className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-1 text-sm"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "chess"}
              onClick={() => setActiveTab("chess")}
              className="inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 font-medium transition-colors"
              style={
                activeTab === "chess"
                  ? {
                      background: "var(--surface)",
                      color: "var(--fg)",
                      boxShadow: "var(--shadow-sm)",
                    }
                  : { color: "var(--fg-muted)" }
              }
            >
              <Crown className="h-3.5 w-3.5" strokeWidth={1.75} />
              Chess Settings
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "tango"}
              onClick={() => setActiveTab("tango")}
              className="inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 font-medium transition-colors"
              style={
                activeTab === "tango"
                  ? {
                      background: "var(--surface)",
                      color: "var(--fg)",
                      boxShadow: "var(--shadow-sm)",
                    }
                  : { color: "var(--fg-muted)" }
              }
            >
              <SunMoon className="h-3.5 w-3.5" strokeWidth={1.75} />
              Tango Settings
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "general"}
              onClick={() => setActiveTab("general")}
              className="rounded-md px-3.5 py-1.5 font-medium transition-colors"
              style={
                activeTab === "general"
                  ? {
                      background: "var(--surface)",
                      color: "var(--fg)",
                      boxShadow: "var(--shadow-sm)",
                    }
                  : { color: "var(--fg-muted)" }
              }
            >
              General
            </button>
          </div>

          {activeTab === "chess" && (
            <div className="space-y-5">
              <section className="surface-card p-6">
                <h2 className="text-base font-semibold text-[var(--fg)]">
                  Piece animations
                </h2>
                <p className="mt-1 text-xs text-[var(--fg-muted)]">
                  Choose whether pieces glide across squares or snap immediately.
                </p>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {ANIMATION_OPTIONS.map((option) => {
                    const Icon = option.icon;
                    const selected = chessSettings.animationSpeed === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() =>
                          updateChessSettings({ animationSpeed: option.value })
                        }
                        aria-pressed={selected}
                        className="flex items-start gap-3 rounded-lg border p-4 text-left transition-colors"
                        style={
                          selected
                            ? {
                                borderColor: "var(--accent)",
                                background: "var(--accent-soft)",
                              }
                            : {
                                borderColor: "var(--border)",
                                background: "var(--surface)",
                              }
                        }
                      >
                        <div
                          className="mt-0.5 rounded-lg p-2"
                          style={
                            selected
                              ? {
                                  background: "var(--accent)",
                                  color: "#fcfcfb",
                                }
                              : {
                                  background: "var(--surface-subtle)",
                                  color: "var(--fg-muted)",
                                }
                          }
                        >
                          <Icon className="h-4 w-4" strokeWidth={1.75} />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-[var(--fg)]">
                            {option.title}
                          </p>
                          <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
                            {option.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="surface-card p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-[var(--fg)]">
                      Arrow colors
                    </h2>
                    <p className="mt-1 text-xs text-[var(--fg-muted)]">
                      Right-click and drag between squares to draw arrows.
                      Left-click the board to clear.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={resetChessSettings}
                    className="btn-secondary px-2.5 py-1.5 text-xs"
                  >
                    <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Reset defaults
                  </button>
                </div>

                <div className="mt-4 divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
                  {ARROW_SLOTS.map((slot) => {
                    const currentColor = chessSettings[slot.key];
                    return (
                      <div
                        key={slot.key}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
                      >
                        <div>
                          <p className="text-sm font-medium text-[var(--fg)]">
                            {slot.label}
                          </p>
                          <p className="text-xs text-[var(--fg-subtle)]">
                            {slot.shortcut}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          {ARROW_COLOR_PRESETS.map((preset) => {
                            const isActive =
                              currentColor.toLowerCase() === preset.hex;
                            return (
                              <button
                                key={preset.hex}
                                type="button"
                                title={preset.label}
                                aria-label={`${slot.label}: ${preset.label}`}
                                onClick={() =>
                                  updateChessSettings({
                                    [slot.key]: preset.hex,
                                  })
                                }
                                className="h-6 w-6 rounded-md transition-transform hover:scale-105"
                                style={{
                                  backgroundColor: preset.hex,
                                  outline: isActive
                                    ? "2px solid var(--fg)"
                                    : "none",
                                  outlineOffset: "2px",
                                }}
                              />
                            );
                          })}
                          <label
                            className="ml-1 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]"
                            title="Pick custom color"
                          >
                            <input
                              type="color"
                              value={currentColor}
                              onChange={(e) =>
                                updateChessSettings({
                                  [slot.key]: e.target.value,
                                })
                              }
                              className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
                            />
                            <span>Custom</span>
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {activeTab === "tango" && (
            <div className="space-y-5">
              <section className="surface-card p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-[var(--fg)]">
                      Tap cycle order
                    </h2>
                    <p className="mt-1 text-xs text-[var(--fg-muted)]">
                      Choose which symbol appears on the first tap of an empty
                      tile.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={resetTangoSettings}
                    className="btn-secondary px-2.5 py-1.5 text-xs"
                  >
                    <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Reset defaults
                  </button>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {TANGO_TAP_ORDER_OPTIONS.map((opt) => {
                    const selected = tangoSettings.tapOrder === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          updateTangoSettings({ tapOrder: opt.value })
                        }
                        aria-pressed={selected}
                        className="rounded-lg border p-4 text-left transition-colors"
                        style={
                          selected
                            ? {
                                borderColor: "var(--accent)",
                                background: "var(--accent-soft)",
                              }
                            : {
                                borderColor: "var(--border)",
                                background: "var(--surface)",
                              }
                        }
                      >
                        <p className="text-sm font-semibold text-[var(--fg)]">
                          {opt.label}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-[var(--fg-muted)]">
                          {opt.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="surface-card space-y-4 p-6">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-[var(--fg)]">
                      Rule violation highlights
                    </h2>
                    <p className="mt-1 text-xs text-[var(--fg-muted)]">
                      Highlight three-in-a-row, quota overflow, and broken = or
                      x clues during play.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={tangoSettings.showRuleErrors}
                    onClick={() =>
                      updateTangoSettings({
                        showRuleErrors: !tangoSettings.showRuleErrors,
                      })
                    }
                    className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
                    style={{
                      background: tangoSettings.showRuleErrors
                        ? "var(--accent)"
                        : "var(--border-strong)",
                    }}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-[#fcfcfb] transition-transform ${
                        tangoSettings.showRuleErrors
                          ? "translate-x-6"
                          : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                {tangoSettings.showRuleErrors && (
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    {TANGO_DELAY_OPTIONS.map((opt) => {
                      const selected = tangoSettings.errorDelayMs === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            updateTangoSettings({ errorDelayMs: opt.value })
                          }
                          aria-pressed={selected}
                          className="rounded-lg border p-3 text-left transition-colors"
                          style={
                            selected
                              ? {
                                  borderColor: "var(--accent)",
                                  background: "var(--accent-soft)",
                                }
                              : {
                                  borderColor: "var(--border)",
                                  background: "var(--surface)",
                                }
                          }
                        >
                          <p className="text-xs font-semibold text-[var(--fg)]">
                            {opt.label}
                          </p>
                          <p className="mt-1 text-[11px] leading-snug text-[var(--fg-muted)]">
                            {opt.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex items-center justify-between gap-4 border-t border-[var(--border)] pt-4">
                  <div>
                    <p className="text-sm font-medium text-[var(--fg)]">
                      Tap vibration
                    </p>
                    <p className="text-xs text-[var(--fg-muted)]">
                      Subtle haptic pulse when tapping tiles on supported
                      devices.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={tangoSettings.hapticFeedback}
                    onClick={() =>
                      updateTangoSettings({
                        hapticFeedback: !tangoSettings.hapticFeedback,
                      })
                    }
                    className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
                    style={{
                      background: tangoSettings.hapticFeedback
                        ? "var(--accent)"
                        : "var(--border-strong)",
                    }}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-[#fcfcfb] transition-transform ${
                        tangoSettings.hapticFeedback
                          ? "translate-x-6"
                          : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>
              </section>
            </div>
          )}

          {activeTab === "general" && (
            <div className="space-y-5">
              <section className="surface-card p-6">
                <h2 className="text-base font-semibold text-[var(--fg)]">
                  Appearance
                </h2>
                <p className="mt-1 text-xs text-[var(--fg-muted)]">
                  Switch between light, dark, or match your system preference.
                </p>

                <div className="mt-4 grid grid-cols-3 gap-2">
                  {THEME_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const selected = theme === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setTheme(opt.value)}
                        aria-pressed={selected}
                        className="flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors"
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
                        <Icon className="h-4 w-4" strokeWidth={1.75} />
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="surface-card space-y-2 p-6">
                <h2 className="text-base font-semibold text-[var(--fg)]">
                  Account
                </h2>
                <p className="text-sm text-[var(--fg-muted)]">
                  Signed in as{" "}
                  <span className="font-medium text-[var(--fg)]">
                    {player?.display_name ?? "unknown"}
                  </span>
                  .
                </p>
                <p className="text-xs text-[var(--fg-subtle)]">
                  Game-specific options live under each game&apos;s own settings
                  tab.
                </p>
              </section>
            </div>
          )}
        </div>
      </AppShell>
    </AuthGuard>
  );
}

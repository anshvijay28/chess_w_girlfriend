"use client";

import { RotateCcw, Sparkles, Zap } from "lucide-react";
import { useState } from "react";
import AppShell from "../components/AppShell";
import AuthGuard from "../components/AuthGuard";
import { useAuth } from "../hooks/useAuth";
import {
  useSettings,
  type AnimationSpeed,
  type ChessSettings,
} from "../hooks/useSettings";

type SettingsTab = "chess" | "general";

const ANIMATION_OPTIONS: {
  value: AnimationSpeed;
  title: string;
  description: string;
  icon: typeof Sparkles;
}[] = [
  {
    value: "normal",
    title: "Normal",
    description: "Smooth sliding piece animations (default).",
    icon: Sparkles,
  },
  {
    value: "instant",
    title: "Instant",
    description: "Pieces snap immediately with zero animation delay.",
    icon: Zap,
  },
];

const ARROW_COLOR_PRESETS = [
  { label: "Amber", hex: "#f59e0b" },
  { label: "Green", hex: "#10b981" },
  { label: "Red", hex: "#ef4444" },
  { label: "Blue", hex: "#3b82f6" },
  { label: "Purple", hex: "#8b5cf6" },
  { label: "Pink", hex: "#ec4899" },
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
    shortcut: "Right-click & drag",
  },
  {
    key: "secondaryArrowColor",
    label: "Secondary arrow",
    shortcut: "Shift + Right-click & drag",
  },
  {
    key: "tertiaryArrowColor",
    label: "Tertiary arrow",
    shortcut: "Ctrl + Right-click & drag",
  },
];

export default function SettingsPage() {
  const { player } = useAuth();
  const { chessSettings, updateChessSettings, resetChessSettings } = useSettings();
  const [activeTab, setActiveTab] = useState<SettingsTab>("chess");

  return (
    <AuthGuard>
      <AppShell title="Settings">
        <div className="mx-auto max-w-2xl space-y-6">
          <div>
            <h1 className="font-display text-3xl text-rose-900">Settings</h1>
            <p className="mt-1 text-sm text-rose-700">
              Personal preferences for{" "}
              <strong>{player?.display_name ?? "your account"}</strong> — changes
              only affect you.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Settings sections"
            className="inline-flex rounded-full border border-rose-100 bg-white/80 p-1 text-sm"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "chess"}
              onClick={() => setActiveTab("chess")}
              className={`rounded-full px-4 py-1.5 font-medium transition ${
                activeTab === "chess"
                  ? "bg-rose-500 text-white shadow-xs"
                  : "text-rose-700 hover:bg-rose-50"
              }`}
            >
              ♟️ Chess Settings
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "general"}
              onClick={() => setActiveTab("general")}
              className={`rounded-full px-4 py-1.5 font-medium transition ${
                activeTab === "general"
                  ? "bg-rose-500 text-white shadow-xs"
                  : "text-rose-700 hover:bg-rose-50"
              }`}
            >
              General
            </button>
          </div>

          {activeTab === "chess" && (
            <div className="space-y-6">
              <section className="card-soft">
                <h2 className="font-display text-lg text-rose-900">Piece animations</h2>
                <p className="mt-1 text-sm text-rose-600">
                  Choose whether pieces glide across squares or snap instantly.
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
                        className={`flex items-start gap-3 rounded-xl border p-4 text-left transition ${
                          selected
                            ? "border-rose-400 bg-rose-50/90 ring-2 ring-rose-200"
                            : "border-rose-100 bg-white hover:border-rose-200 hover:bg-rose-50/40"
                        }`}
                      >
                        <div
                          className={`mt-0.5 rounded-full p-2 ${
                            selected
                              ? "bg-rose-500 text-white"
                              : "bg-rose-100 text-rose-600"
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="font-medium text-rose-900">{option.title}</p>
                          <p className="mt-1 text-xs text-rose-600">
                            {option.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="card-soft">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg text-rose-900">Arrow colors</h2>
                    <p className="mt-1 text-sm text-rose-600">
                      Right-click &amp; drag between squares to draw arrows; left-click the
                      board to clear.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={resetChessSettings}
                    className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset defaults
                  </button>
                </div>

                <div className="mt-4 space-y-4">
                  {ARROW_SLOTS.map((slot) => {
                    const currentColor = chessSettings[slot.key];
                    return (
                      <div
                        key={slot.key}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-100 bg-white/70 px-4 py-3"
                      >
                        <div>
                          <p className="text-sm font-medium text-rose-900">
                            {slot.label}
                          </p>
                          <p className="text-xs text-rose-500">{slot.shortcut}</p>
                        </div>

                        <div className="flex items-center gap-2">
                          {ARROW_COLOR_PRESETS.map((preset) => (
                            <button
                              key={preset.hex}
                              type="button"
                              title={preset.label}
                              aria-label={`${slot.label}: ${preset.label}`}
                              onClick={() =>
                                updateChessSettings({ [slot.key]: preset.hex })
                              }
                              className={`h-6 w-6 rounded-full border-2 transition ${
                                currentColor.toLowerCase() === preset.hex
                                  ? "scale-110 border-rose-950"
                                  : "border-white shadow-xs hover:scale-105"
                              }`}
                              style={{ backgroundColor: preset.hex }}
                            />
                          ))}
                          <label
                            className="ml-1 flex cursor-pointer items-center gap-1 rounded-full border border-rose-200 bg-white px-2 py-1 text-xs text-rose-700 hover:bg-rose-50"
                            title="Pick custom color"
                          >
                            <input
                              type="color"
                              value={currentColor}
                              onChange={(e) =>
                                updateChessSettings({ [slot.key]: e.target.value })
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

          {activeTab === "general" && (
            <section className="card-soft space-y-2">
              <h2 className="font-display text-lg text-rose-900">Account</h2>
              <p className="text-sm text-rose-700">
                Signed in as <strong>{player?.display_name ?? "—"}</strong>.
              </p>
              <p className="text-xs text-rose-500">
                Game-specific options (like animations and arrow colors) live under each
                game&apos;s own settings tab.
              </p>
            </section>
          )}
        </div>
      </AppShell>
    </AuthGuard>
  );
}

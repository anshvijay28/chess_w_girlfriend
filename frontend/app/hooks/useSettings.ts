"use client";

import { useCallback, useSyncExternalStore } from "react";
import { useAuth } from "./useAuth";

export type AnimationSpeed = "normal" | "instant";
export type ThemePreference = "system" | "light" | "dark";
export type TangoTapOrder = "sun-first" | "moon-first";
export type TangoErrorDelayMs = 0 | 400 | 1000;

export type ChessSettings = {
  animationSpeed: AnimationSpeed;
  arrowColor: string;
  secondaryArrowColor: string;
  tertiaryArrowColor: string;
};

export type TangoSettings = {
  showRuleErrors: boolean;
  errorDelayMs: TangoErrorDelayMs;
  tapOrder: TangoTapOrder;
  hapticFeedback: boolean;
};

export type SystemSettings = {
  theme: ThemePreference;
  chess: ChessSettings;
  tango: TangoSettings;
};

const STORAGE_KEY_PREFIX = "cwg_settings:";
const GUEST_STORAGE_KEY = "cwg_settings:guest";
const SETTINGS_EVENT = "cwg-settings-change";

export const DEFAULT_CHESS_SETTINGS: ChessSettings = {
  animationSpeed: "normal",
  arrowColor: "#d97706",
  secondaryArrowColor: "#059669",
  tertiaryArrowColor: "#e11d48",
};

export const DEFAULT_TANGO_SETTINGS: TangoSettings = {
  showRuleErrors: true,
  errorDelayMs: 400,
  tapOrder: "sun-first",
  hapticFeedback: true,
};

const DEFAULT_SETTINGS: SystemSettings = {
  theme: "system",
  chess: DEFAULT_CHESS_SETTINGS,
  tango: DEFAULT_TANGO_SETTINGS,
};

const snapshotCache = new Map<
  string,
  { raw: string | null; parsed: SystemSettings }
>();

function isValidHexColor(val: unknown): val is string {
  return typeof val === "string" && /^#[0-9a-fA-F]{6}$/.test(val);
}

function isValidTheme(val: unknown): val is ThemePreference {
  return val === "system" || val === "light" || val === "dark";
}

function getStorageKey(playerSlug: string | null | undefined): string {
  return playerSlug ? `${STORAGE_KEY_PREFIX}${playerSlug}` : GUEST_STORAGE_KEY;
}

function readSettingsSnapshot(storageKey: string | null): SystemSettings {
  if (typeof window === "undefined" || !storageKey) {
    return DEFAULT_SETTINGS;
  }
  try {
    const raw = window.localStorage.getItem(storageKey);
    const cached = snapshotCache.get(storageKey);
    if (cached && cached.raw === raw) {
      return cached.parsed;
    }
    if (!raw) {
      snapshotCache.set(storageKey, { raw: null, parsed: DEFAULT_SETTINGS });
      return DEFAULT_SETTINGS;
    }
    const parsed = JSON.parse(raw) as {
      theme?: ThemePreference;
      chess?: Partial<ChessSettings>;
      tango?: Partial<TangoSettings>;
    };
    const rawChess = parsed.chess ?? {};
    const rawTango = parsed.tango ?? {};
    const nextErrorDelay: TangoErrorDelayMs =
      rawTango.errorDelayMs === 0 ||
      rawTango.errorDelayMs === 400 ||
      rawTango.errorDelayMs === 1000
        ? rawTango.errorDelayMs
        : DEFAULT_TANGO_SETTINGS.errorDelayMs;
    const next: SystemSettings = {
      theme: isValidTheme(parsed.theme) ? parsed.theme : "system",
      chess: {
        animationSpeed:
          rawChess.animationSpeed === "instant" ? "instant" : "normal",
        arrowColor: isValidHexColor(rawChess.arrowColor)
          ? rawChess.arrowColor
          : DEFAULT_CHESS_SETTINGS.arrowColor,
        secondaryArrowColor: isValidHexColor(rawChess.secondaryArrowColor)
          ? rawChess.secondaryArrowColor
          : DEFAULT_CHESS_SETTINGS.secondaryArrowColor,
        tertiaryArrowColor: isValidHexColor(rawChess.tertiaryArrowColor)
          ? rawChess.tertiaryArrowColor
          : DEFAULT_CHESS_SETTINGS.tertiaryArrowColor,
      },
      tango: {
        showRuleErrors:
          typeof rawTango.showRuleErrors === "boolean"
            ? rawTango.showRuleErrors
            : DEFAULT_TANGO_SETTINGS.showRuleErrors,
        errorDelayMs: nextErrorDelay,
        tapOrder:
          rawTango.tapOrder === "moon-first" ? "moon-first" : "sun-first",
        hapticFeedback:
          typeof rawTango.hapticFeedback === "boolean"
            ? rawTango.hapticFeedback
            : DEFAULT_TANGO_SETTINGS.hapticFeedback,
      },
    };
    snapshotCache.set(storageKey, { raw, parsed: next });
    return next;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function getServerSnapshot(): SystemSettings {
  return DEFAULT_SETTINGS;
}

function saveSettings(storageKey: string | null, next: SystemSettings): void {
  if (typeof window === "undefined" || !storageKey) return;
  try {
    const raw = JSON.stringify(next);
    window.localStorage.setItem(storageKey, raw);
    snapshotCache.set(storageKey, { raw, parsed: next });
    window.dispatchEvent(
      new CustomEvent(SETTINGS_EVENT, { detail: { key: storageKey } })
    );
  } catch {
    // ignore storage errors
  }
}

export function useSettings() {
  const { player } = useAuth();
  const storageKey = getStorageKey(player?.slug);

  const subscribe = useCallback(
    (callback: () => void) => {
      if (typeof window === "undefined" || !storageKey) {
        return () => {};
      }
      const onStorage = (e: StorageEvent) => {
        if (e.key === null || e.key === storageKey) {
          callback();
        }
      };
      const onCustom = (e: Event) => {
        const custom = e as CustomEvent<{ key?: string }>;
        if (!custom.detail?.key || custom.detail.key === storageKey) {
          callback();
        }
      };
      window.addEventListener("storage", onStorage);
      window.addEventListener(SETTINGS_EVENT, onCustom);
      return () => {
        window.removeEventListener("storage", onStorage);
        window.removeEventListener(SETTINGS_EVENT, onCustom);
      };
    },
    [storageKey]
  );

  const getSnapshot = useCallback(
    () => readSettingsSnapshot(storageKey),
    [storageKey]
  );

  const settings = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot
  );

  const setTheme = useCallback(
    (theme: ThemePreference) => {
      const current = readSettingsSnapshot(storageKey);
      saveSettings(storageKey, { ...current, theme });
    },
    [storageKey]
  );

  const toggleTheme = useCallback(() => {
    const current = readSettingsSnapshot(storageKey);
    const systemDark =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    const isCurrentlyDark =
      current.theme === "dark" || (current.theme === "system" && systemDark);
    saveSettings(storageKey, {
      ...current,
      theme: isCurrentlyDark ? "light" : "dark",
    });
  }, [storageKey]);

  const updateChessSettings = useCallback(
    (patch: Partial<ChessSettings>) => {
      const current = readSettingsSnapshot(storageKey);
      saveSettings(storageKey, {
        ...current,
        chess: { ...current.chess, ...patch },
      });
    },
    [storageKey]
  );

  const resetChessSettings = useCallback(() => {
    const current = readSettingsSnapshot(storageKey);
    saveSettings(storageKey, {
      ...current,
      chess: DEFAULT_CHESS_SETTINGS,
    });
  }, [storageKey]);

  const updateTangoSettings = useCallback(
    (patch: Partial<TangoSettings>) => {
      const current = readSettingsSnapshot(storageKey);
      saveSettings(storageKey, {
        ...current,
        tango: { ...current.tango, ...patch },
      });
    },
    [storageKey]
  );

  const resetTangoSettings = useCallback(() => {
    const current = readSettingsSnapshot(storageKey);
    saveSettings(storageKey, {
      ...current,
      tango: DEFAULT_TANGO_SETTINGS,
    });
  }, [storageKey]);

  return {
    settings,
    theme: settings.theme,
    setTheme,
    toggleTheme,
    chessSettings: settings.chess,
    updateChessSettings,
    resetChessSettings,
    tangoSettings: settings.tango,
    updateTangoSettings,
    resetTangoSettings,
  };
}

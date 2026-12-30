"use client";

import { useCallback, useSyncExternalStore } from "react";
import { useAuth } from "./useAuth";

export type AnimationSpeed = "normal" | "instant";

export type ChessSettings = {
  animationSpeed: AnimationSpeed;
  arrowColor: string;
  secondaryArrowColor: string;
  tertiaryArrowColor: string;
};

export type SystemSettings = {
  chess: ChessSettings;
};

const STORAGE_KEY_PREFIX = "cwg_settings:";
const SETTINGS_EVENT = "cwg-settings-change";

export const DEFAULT_CHESS_SETTINGS: ChessSettings = {
  animationSpeed: "normal",
  arrowColor: "#f59e0b",
  secondaryArrowColor: "#10b981",
  tertiaryArrowColor: "#ef4444",
};

const DEFAULT_SETTINGS: SystemSettings = {
  chess: DEFAULT_CHESS_SETTINGS,
};

const snapshotCache = new Map<
  string,
  { raw: string | null; parsed: SystemSettings }
>();

function isValidHexColor(val: unknown): val is string {
  return typeof val === "string" && /^#[0-9a-fA-F]{6}$/.test(val);
}

function getStorageKey(playerSlug: string | null | undefined): string | null {
  return playerSlug ? `${STORAGE_KEY_PREFIX}${playerSlug}` : null;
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
      chess?: Partial<ChessSettings>;
    };
    const rawChess = parsed.chess ?? {};
    const next: SystemSettings = {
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

  const updateChessSettings = useCallback(
    (patch: Partial<ChessSettings>) => {
      if (!storageKey) return;
      const current = readSettingsSnapshot(storageKey);
      saveSettings(storageKey, {
        ...current,
        chess: { ...current.chess, ...patch },
      });
    },
    [storageKey]
  );

  const resetChessSettings = useCallback(() => {
    if (!storageKey) return;
    const current = readSettingsSnapshot(storageKey);
    saveSettings(storageKey, {
      ...current,
      chess: DEFAULT_CHESS_SETTINGS,
    });
  }, [storageKey]);

  return {
    settings,
    chessSettings: settings.chess,
    updateChessSettings,
    resetChessSettings,
  };
}

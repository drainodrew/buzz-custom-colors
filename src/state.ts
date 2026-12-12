// Persistent palette state, Copy/Paste serialization, and contrast evaluation.

import {
  bestInk,
  contrastRatio,
  deriveReadableLinkColor,
  generateAccentRamp,
  generateBackgroundLadder,
  mixHex,
  normalizeHexOrNull,
  parseHex,
  suggestClearerShade,
  type ColorMode,
} from "./color.ts";
import { BUZZ_STOCK, HIGHLIGHTS, HIGHLIGHT_KEYS, type HighlightKey } from "./tokens.ts";

export const STORAGE_KEY = "buzz-custom-colors.v1";
const MAX_RECENT = 6;

export interface ModePalette {
  background: string | null;
  accent: string | null;
  highlights: Record<HighlightKey, string | null>;
}

export interface CustomColorsConfig {
  version: 1;
  light: ModePalette;
  dark: ModePalette;
  recent: string[];
}

export function createEmptyHighlights(): Record<HighlightKey, string | null> {
  return {
    selectedRow: null,
    ownMessages: null,
    sendButton: null,
    links: null,
    unreadBadges: null,
  };
}

export function createDefaultModePalette(): ModePalette {
  return {
    background: null,
    accent: null,
    highlights: createEmptyHighlights(),
  };
}

export function createDefaultConfig(): CustomColorsConfig {
  return {
    version: 1,
    light: createDefaultModePalette(),
    dark: createDefaultModePalette(),
    recent: [],
  };
}

export function isModeCustomized(palette: ModePalette): boolean {
  if (palette.background !== null || palette.accent !== null) return true;
  return HIGHLIGHT_KEYS.some((key) => palette.highlights[key] !== null);
}

export function isAnyCustomized(config: CustomColorsConfig): boolean {
  return isModeCustomized(config.light) || isModeCustomized(config.dark);
}

export function hasCustomHighlights(palette: ModePalette): boolean {
  return HIGHLIGHT_KEYS.some((key) => palette.highlights[key] !== null);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sanitizeModePalette(raw: unknown): ModePalette {
  const result = createDefaultModePalette();
  if (!isPlainObject(raw)) return result;
  result.background = normalizeHexOrNull(raw.background);
  result.accent = normalizeHexOrNull(raw.accent);
  if (isPlainObject(raw.highlights)) {
    for (const key of HIGHLIGHT_KEYS) {
      result.highlights[key] = normalizeHexOrNull(raw.highlights[key]);
    }
  }
  return result;
}

export function sanitizeConfig(raw: unknown): CustomColorsConfig {
  const defaults = createDefaultConfig();
  if (!isPlainObject(raw)) return defaults;
  const recent: string[] = [];
  if (Array.isArray(raw.recent)) {
    for (const item of raw.recent) {
      const hex = normalizeHexOrNull(item);
      if (hex && !recent.includes(hex)) recent.push(hex);
      if (recent.length >= MAX_RECENT) break;
    }
  }
  return {
    version: 1,
    light: sanitizeModePalette(raw.light),
    dark: sanitizeModePalette(raw.dark),
    recent,
  };
}

export function addRecentColor(recent: readonly string[], hex: string): string[] {
  const normalized = hex.toUpperCase();
  const next = [normalized, ...recent.filter((c) => c.toUpperCase() !== normalized)];
  return next.slice(0, MAX_RECENT);
}

/** Compact, single-line shareable JSON for Copy colors / Paste colors. */
export function serializeColorsForCopy(config: CustomColorsConfig): string {
  const packMode = (palette: ModePalette) => {
    const out: Record<string, unknown> = {};
    if (palette.background) out.bg = palette.background;
    if (palette.accent) out.accent = palette.accent;
    const hl: Record<string, string> = {};
    for (const key of HIGHLIGHT_KEYS) {
      const val = palette.highlights[key];
      if (val) hl[key] = val;
    }
    if (Object.keys(hl).length > 0) out.highlights = hl;
    return out;
  };
  return JSON.stringify({
    buzzColors: 1,
    light: packMode(config.light),
    dark: packMode(config.dark),
  });
}

export type ParseCopiedColorsResult =
  | { ok: true; config: CustomColorsConfig }
  | { ok: false; error: string };

const ALLOWED_TOP_KEYS = new Set(["buzzColors", "light", "dark"]);
const ALLOWED_MODE_KEYS = new Set(["bg", "background", "accent", "highlights"]);
const ALLOWED_HIGHLIGHT_KEYS = new Set<string>(HIGHLIGHT_KEYS);

function parseModeStrict(
  raw: unknown,
  modeName: string,
): { ok: true; palette: ModePalette } | { ok: false; error: string } {
  if (raw === undefined) {
    return { ok: true, palette: createDefaultModePalette() };
  }
  if (!isPlainObject(raw)) {
    return { ok: false, error: `Invalid ${modeName} palette: expected an object.` };
  }
  for (const key of Object.keys(raw)) {
    if (!ALLOWED_MODE_KEYS.has(key)) {
      return { ok: false, error: `Unknown field "${key}" in ${modeName} colors.` };
    }
  }
  const palette = createDefaultModePalette();
  const bgRaw = raw.bg !== undefined ? raw.bg : raw.background;
  if (bgRaw !== undefined && bgRaw !== null) {
    if (typeof bgRaw !== "string") {
      return { ok: false, error: `Invalid ${modeName} background color.` };
    }
    const parsed = parseHex(bgRaw);
    if (!parsed.ok) {
      return { ok: false, error: `Invalid ${modeName} background color "${bgRaw}".` };
    }
    palette.background = parsed.hex;
  }
  if (raw.accent !== undefined && raw.accent !== null) {
    if (typeof raw.accent !== "string") {
      return { ok: false, error: `Invalid ${modeName} accent color.` };
    }
    const parsed = parseHex(raw.accent);
    if (!parsed.ok) {
      return { ok: false, error: `Invalid ${modeName} accent color "${raw.accent}".` };
    }
    palette.accent = parsed.hex;
  }
  if (raw.highlights !== undefined && raw.highlights !== null) {
    if (!isPlainObject(raw.highlights)) {
      return { ok: false, error: `Invalid ${modeName} highlights: expected an object.` };
    }
    for (const [k, v] of Object.entries(raw.highlights)) {
      if (!ALLOWED_HIGHLIGHT_KEYS.has(k)) {
        return { ok: false, error: `Unknown highlight "${k}" in ${modeName} colors.` };
      }
      if (v === null || v === undefined) continue;
      if (typeof v !== "string") {
        return { ok: false, error: `Invalid ${modeName} highlight "${k}".` };
      }
      const parsed = parseHex(v);
      if (!parsed.ok) {
        return { ok: false, error: `Invalid ${modeName} highlight "${k}" color "${v}".` };
      }
      palette.highlights[k as HighlightKey] = parsed.hex;
    }
  }
  return { ok: true, palette };
}

/** Strict parser for Paste colors; rejects malformed strings without mutating state. */
export function parseCopiedColors(
  rawText: string,
  existingRecent: readonly string[] = [],
): ParseCopiedColorsResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { ok: false, error: "Nothing to paste. Copy colors first, then paste them here." };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: "That doesn't look like copied Buzz colors. Nothing was changed." };
  }
  if (!isPlainObject(parsed) || parsed.buzzColors !== 1) {
    return {
      ok: false,
      error: "Unrecognized color format. Use Copy colors from Custom colors to share a set.",
    };
  }
  for (const key of Object.keys(parsed)) {
    if (!ALLOWED_TOP_KEYS.has(key)) {
      return { ok: false, error: `Unknown field "${key}" in pasted colors. Nothing was changed.` };
    }
  }
  const light = parseModeStrict(parsed.light, "light");
  if (!light.ok) return light;
  const dark = parseModeStrict(parsed.dark, "dark");
  if (!dark.ok) return dark;

  let recent = [...existingRecent];
  for (const palette of [light.palette, dark.palette]) {
    if (palette.background) recent = addRecentColor(recent, palette.background);
    if (palette.accent) recent = addRecentColor(recent, palette.accent);
    for (const key of HIGHLIGHT_KEYS) {
      const val = palette.highlights[key];
      if (val) recent = addRecentColor(recent, val);
    }
  }

  return {
    ok: true,
    config: {
      version: 1,
      light: light.palette,
      dark: dark.palette,
      recent,
    },
  };
}

export interface HighlightContrastWarning {
  key: HighlightKey;
  ratio: number;
  minRatio: number;
  surfaceHex: string;
  currentHex: string;
  suggestedHex: string;
}

export interface ResolvedModePreview {
  bgApp: string;
  surfacePanel: string;
  surfaceComposer: string;
  surfaceMessage: string;
  borderStandard: string;
  textStandard: string;
  textSubtle: string;
  accentHex: string;
  selectedRowFill: string;
  selectedRowText: string;
  ownMessageFill: string;
  ownMessageText: string;
  sendButtonFill: string;
  sendButtonText: string;
  linkColor: string;
  unreadBadgeFill: string;
  unreadBadgeText: string;
  warnings: Partial<Record<HighlightKey, HighlightContrastWarning>>;
}

/**
 * Resolves the concrete preview colors and contrast warnings for a mode
 * (using stock Buzz values for any slot that has not been customized).
 */
export function resolveModePreview(
  palette: ModePalette,
  mode: ColorMode,
  hostAccentHex?: string,
): ResolvedModePreview {
  const stock = BUZZ_STOCK[mode];
  const ladder = palette.background
    ? generateBackgroundLadder(palette.background, mode)
    : null;

  const bgApp = ladder ? ladder.bgApp : stock.bgApp;
  const surfacePanel = ladder ? ladder.surfacePanel : stock.surfacePanel;
  const surfaceComposer = ladder ? ladder.surfaceComposer : stock.surfaceComposer;
  const surfaceMessage = ladder ? ladder.surfaceMessage : stock.surfaceMessage;
  const borderStandard = ladder ? ladder.borderStandard : stock.borderStandard;
  const textStandard = ladder ? ladder.textStandard : stock.textStandard;
  const textSubtle = ladder ? ladder.textSubtle : stock.textSubtle;

  const accentHex = palette.accent ?? hostAccentHex ?? stock.defaultAccent;
  const accentRamp = generateAccentRamp(accentHex, mode, surfacePanel);

  const selectedRowFill = palette.highlights.selectedRow ?? accentHex;
  const selectedRowText = bestInk(selectedRowFill);

  const ownMessageFill = palette.highlights.ownMessages ?? accentHex;
  const ownMessageText = bestInk(ownMessageFill);

  const sendButtonFill = palette.highlights.sendButton ?? accentHex;
  const sendButtonText = bestInk(sendButtonFill);

  // Links: if explicitly customized, render exact chosen color (so user sees it and gets a warning if low contrast);
  // if following accent, derive a readable link shade in the accent's hue.
  const linkColor = palette.highlights.links
    ? palette.highlights.links
    : deriveReadableLinkColor(accentRamp.steps[8], [surfacePanel, surfaceMessage], 4.6);

  const unreadBadgeFill = palette.highlights.unreadBadges ?? accentHex;
  const unreadBadgeText = bestInk(unreadBadgeFill);

  const warnings: Partial<Record<HighlightKey, HighlightContrastWarning>> = {};
  const surfacesByRole = {
    bgApp,
    surfacePanel,
    surfaceComposer,
  } as const;
  const effectiveByKey: Record<HighlightKey, string> = {
    selectedRow: selectedRowFill,
    ownMessages: ownMessageFill,
    sendButton: sendButtonFill,
    links: linkColor,
    unreadBadges: unreadBadgeFill,
  };

  for (const def of HIGHLIGHTS) {
    const currentHex = effectiveByKey[def.key];
    const surfaceHex = surfacesByRole[def.surfaceRole];
    const ratio = contrastRatio(currentHex, surfaceHex);
    // For links, also check contrast against received message bubble surface.
    const secondaryRatio =
      def.key === "links" ? contrastRatio(currentHex, surfaceMessage) : ratio;
    const bindingRatio = Math.min(ratio, secondaryRatio);
    const bindingSurface =
      def.key === "links" && secondaryRatio < ratio ? surfaceMessage : surfaceHex;

    if (bindingRatio < def.minContrast) {
      const target = def.key === "links" ? 4.6 : 3.5;
      // Suggest a shade that clears both panel and message surfaces for links.
      let suggested = suggestClearerShade(currentHex, bindingSurface, target);
      if (def.key === "links" && contrastRatio(suggested, surfacePanel) < 4.5) {
        suggested = deriveReadableLinkColor(currentHex, [surfacePanel, surfaceMessage], 4.6);
      }
      warnings[def.key] = {
        key: def.key,
        ratio: bindingRatio,
        minRatio: def.minContrast,
        surfaceHex: bindingSurface,
        currentHex,
        suggestedHex: suggested,
      };
    }
  }

  return {
    bgApp,
    surfacePanel,
    surfaceComposer,
    surfaceMessage,
    borderStandard,
    textStandard,
    textSubtle,
    accentHex,
    selectedRowFill,
    selectedRowText,
    ownMessageFill,
    ownMessageText,
    sendButtonFill,
    sendButtonText,
    linkColor,
    unreadBadgeFill,
    unreadBadgeText,
    warnings,
  };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface CustomColorsStore {
  snapshot(): CustomColorsConfig;
  subscribe(listener: () => void): () => void;
  setBackground(mode: ColorMode, hex: string | null, recordRecent?: boolean): void;
  setAccent(mode: ColorMode, hex: string | null, recordRecent?: boolean): void;
  setHighlight(
    mode: ColorMode,
    key: HighlightKey,
    hex: string | null,
    recordRecent?: boolean,
  ): void;
  recordRecent(hex: string): void;
  resetHighlightsToAccent(mode: ColorMode): void;
  replaceAll(next: CustomColorsConfig): void;
  resetAll(): void;
}

export function createCustomColorsStore(storage?: StorageLike | null): CustomColorsStore {
  let state: CustomColorsConfig = createDefaultConfig();

  if (storage) {
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (raw) {
        state = sanitizeConfig(JSON.parse(raw));
      }
    } catch {
      state = createDefaultConfig();
    }
  }

  const listeners = new Set<() => void>();

  const persist = (next: CustomColorsConfig) => {
    state = next;
    if (storage) {
      try {
        if (!isAnyCustomized(next) && next.recent.length === 0) {
          storage.removeItem(STORAGE_KEY);
        } else {
          storage.setItem(STORAGE_KEY, JSON.stringify(next));
        }
      } catch {
        // Ignore storage quota / private mode failures; live preview still works.
      }
    }
    for (const listener of listeners) listener();
  };

  const updateMode = (
    mode: ColorMode,
    updater: (palette: ModePalette) => ModePalette,
    recentHex?: string | null,
  ) => {
    const nextPalette = updater(state[mode]);
    const nextRecent = recentHex ? addRecentColor(state.recent, recentHex) : state.recent;
    persist({
      ...state,
      [mode]: nextPalette,
      recent: nextRecent,
    });
  };

  return {
    snapshot: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setBackground: (mode, hex, record = false) => {
      const norm = hex ? normalizeHexOrNull(hex) : null;
      updateMode(
        mode,
        (p) => ({ ...p, background: norm }),
        record && norm ? norm : null,
      );
    },
    setAccent: (mode, hex, record = false) => {
      const norm = hex ? normalizeHexOrNull(hex) : null;
      updateMode(
        mode,
        (p) => ({ ...p, accent: norm }),
        record && norm ? norm : null,
      );
    },
    setHighlight: (mode, key, hex, record = false) => {
      const norm = hex ? normalizeHexOrNull(hex) : null;
      updateMode(
        mode,
        (p) => ({
          ...p,
          highlights: {
            ...p.highlights,
            [key]: norm,
          },
        }),
        record && norm ? norm : null,
      );
    },
    recordRecent: (hex) => {
      const norm = normalizeHexOrNull(hex);
      if (!norm) return;
      persist({ ...state, recent: addRecentColor(state.recent, norm) });
    },
    resetHighlightsToAccent: (mode) => {
      updateMode(mode, (p) => ({
        ...p,
        highlights: createEmptyHighlights(),
      }));
    },
    replaceAll: (next) => {
      persist(sanitizeConfig(next));
    },
    resetAll: () => {
      persist({
        ...createDefaultConfig(),
        recent: state.recent,
      });
    },
  };
}

export function mixOverlayHover(hex: string, mode: ColorMode): string {
  return mixHex(hex, mode === "dark" ? "#FFFFFF" : "#000000", 0.06);
}

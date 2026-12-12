// Persistent palette state, Copy/Paste serialization, and contrast evaluation.

import {
  bestInk,
  contrastRatio,
  deriveReadableLinkColor,
  generateAccentRamp,
  generateBackgroundLadder,
  generateConversationLadder,
  mixHex,
  normalizeHexOrNull,
  parseHex,
  suggestClearerShadeMulti,
  type ColorMode,
} from "./color.ts";
import { BUZZ_STOCK, HIGHLIGHTS, HIGHLIGHT_KEYS, type HighlightKey } from "./tokens.ts";

export const STORAGE_KEY = "buzz-custom-colors.v1";
const MAX_RECENT = 6;

export interface ModePalette {
  background: string | null;
  conversation: string | null;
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
    conversation: null,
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
  if (
    palette.background !== null ||
    palette.conversation !== null ||
    palette.accent !== null
  ) {
    return true;
  }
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
  result.conversation = normalizeHexOrNull(raw.conversation);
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
    if (palette.conversation) out.conversation = palette.conversation;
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
const ALLOWED_MODE_KEYS = new Set([
  "bg",
  "background",
  "conversation",
  "threadBg",
  "threadBackground",
  "accent",
  "highlights",
]);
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
  const convRaw =
    raw.conversation !== undefined
      ? raw.conversation
      : raw.threadBg !== undefined
        ? raw.threadBg
        : raw.threadBackground;
  if (convRaw !== undefined && convRaw !== null) {
    if (typeof convRaw !== "string") {
      return { ok: false, error: `Invalid ${modeName} conversation color.` };
    }
    const parsed = parseHex(convRaw);
    if (!parsed.ok) {
      return {
        ok: false,
        error: `Invalid ${modeName} conversation color "${convRaw}".`,
      };
    }
    palette.conversation = parsed.hex;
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
    if (palette.conversation) recent = addRecentColor(recent, palette.conversation);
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

export interface AccentContrastWarning {
  ratio: number;
  minRatio: number;
  surfaceHex: string;
  currentHex: string;
  suggestedHex: string;
  /**
   * "accent": a single clearer accent shade reaches >= 3:1 on every accent-following surface.
   * "highlights": background and conversation are incompatible for one shared accent color,
   * so the one-click fix adjusts only the affected accent-following highlights individually
   * while preserving the user's accent and any explicit highlight overrides.
   */
  fixMode: "accent" | "highlights";
  /** Per-highlight clearer shades for affectedKeys when fixMode === "highlights". */
  suggestedHighlights: Partial<Record<HighlightKey, string>>;
  affectedKeys: readonly HighlightKey[];
}

export interface ResolvedModePreview {
  bgApp: string;
  surfacePanel: string;
  surfaceComposer: string;
  surfaceMessage: string;
  borderStandard: string;
  textStandard: string;
  textSubtle: string;
  hasCustomConversation: boolean;
  conversationSurface: string;
  conversationComposer: string;
  conversationMessage: string;
  conversationBorder: string;
  conversationText: string;
  conversationTextSubtle: string;
  conversationLinkColor: string;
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
  accentWarning: AccentContrastWarning | null;
  warnings: Partial<Record<HighlightKey, HighlightContrastWarning>>;
}

const ACCENT_FILL_HIGHLIGHT_KEYS = [
  "selectedRow",
  "ownMessages",
  "sendButton",
  "unreadBadges",
] as const satisfies readonly HighlightKey[];

/**
 * Returns the exact set of surfaces a highlight role is evaluated against,
 * shared between SettingsPanel warnings and PickerPopover live contrast status.
 */
export function getHighlightCheckSurfaces(
  key: HighlightKey,
  resolved: Pick<
    ResolvedModePreview,
    | "bgApp"
    | "surfacePanel"
    | "surfaceComposer"
    | "surfaceMessage"
    | "hasCustomConversation"
    | "conversationSurface"
    | "conversationComposer"
    | "conversationMessage"
  >,
): readonly string[] {
  if (key === "links") {
    if (resolved.hasCustomConversation) {
      return [resolved.conversationSurface, resolved.conversationMessage];
    }
    return [resolved.surfacePanel, resolved.surfaceMessage, resolved.bgApp];
  }
  if (key === "ownMessages") {
    return [resolved.conversationSurface];
  }
  if (key === "sendButton") {
    return [resolved.conversationComposer];
  }
  // selectedRow and unreadBadges sit on the app/sidebar background.
  return [resolved.bgApp];
}

/**
 * Returns the surfaces evaluated for an accent color (covering the fill
 * highlights that currently follow the accent). When `palette` is omitted,
 * returns all fill surfaces across window and conversation.
 */
export function getAccentCheckSurfaces(
  resolved: Pick<
    ResolvedModePreview,
    | "bgApp"
    | "surfacePanel"
    | "surfaceComposer"
    | "surfaceMessage"
    | "hasCustomConversation"
    | "conversationSurface"
    | "conversationComposer"
    | "conversationMessage"
  >,
  palette?: Pick<ModePalette, "highlights">,
): readonly string[] {
  const keys = palette
    ? ACCENT_FILL_HIGHLIGHT_KEYS.filter((k) => palette.highlights[k] === null)
    : ACCENT_FILL_HIGHLIGHT_KEYS;
  const out: string[] = [];
  for (const key of keys) {
    for (const s of getHighlightCheckSurfaces(key, resolved)) {
      if (!out.includes(s)) out.push(s);
    }
  }
  return out;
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

  const hasCustomConversation = palette.conversation !== null;
  const convLadder = palette.conversation
    ? generateConversationLadder(palette.conversation, mode, accentHex)
    : null;

  const conversationSurface = convLadder ? convLadder.surfacePanel : surfacePanel;
  const conversationComposer = convLadder
    ? convLadder.surfaceComposer
    : surfaceComposer;
  const conversationMessage = convLadder
    ? convLadder.surfaceMessage
    : surfaceMessage;
  const conversationBorder = convLadder
    ? convLadder.borderStandard
    : borderStandard;
  const conversationText = convLadder ? convLadder.textStandard : textStandard;
  const conversationTextSubtle = convLadder ? convLadder.textSubtle : textSubtle;

  const selectedRowFill = palette.highlights.selectedRow ?? accentHex;
  const selectedRowText = bestInk(selectedRowFill);

  const ownMessageFill = palette.highlights.ownMessages ?? accentHex;
  const ownMessageText = bestInk(ownMessageFill);

  const sendButtonFill = palette.highlights.sendButton ?? accentHex;
  const sendButtonText = bestInk(sendButtonFill);

  // Links: if explicitly customized, render exact chosen color (so user sees it and gets a warning if low contrast);
  // if following accent, derive the exact same readable link shade that buildThemeStylesheet emits.
  const linkColor = palette.highlights.links
    ? palette.highlights.links
    : deriveReadableLinkColor(
        accentRamp.steps[8],
        [bgApp, surfacePanel, surfaceMessage, surfaceComposer],
        4.55,
      );

  const conversationLinkColor = palette.highlights.links
    ? palette.highlights.links
    : convLadder
      ? deriveReadableLinkColor(
          accentRamp.steps[8],
          [
            convLadder.surfacePanel,
            convLadder.surfaceMessage,
            convLadder.surfaceComposer,
            convLadder.affordanceSubtleHover,
          ],
          4.55,
        )
      : linkColor;

  const unreadBadgeFill = palette.highlights.unreadBadges ?? accentHex;
  const unreadBadgeText = bestInk(unreadBadgeFill);

  const surfaceRef = {
    bgApp,
    surfacePanel,
    surfaceComposer,
    surfaceMessage,
    hasCustomConversation,
    conversationSurface,
    conversationComposer,
    conversationMessage,
  };
  const effectiveByKey: Record<HighlightKey, string> = {
    selectedRow: selectedRowFill,
    ownMessages: ownMessageFill,
    sendButton: sendButtonFill,
    links: conversationLinkColor,
    unreadBadges: unreadBadgeFill,
  };

  const warnings: Partial<Record<HighlightKey, HighlightContrastWarning>> = {};
  for (const def of HIGHLIGHTS) {
    const currentHex = effectiveByKey[def.key];
    const checkSurfaces = getHighlightCheckSurfaces(def.key, surfaceRef);
    let bindingRatio = Infinity;
    let bindingSurface = checkSurfaces[0];
    for (const s of checkSurfaces) {
      const r = contrastRatio(currentHex, s);
      if (r < bindingRatio) {
        bindingRatio = r;
        bindingSurface = s;
      }
    }

    if (bindingRatio < def.minContrast) {
      const target = def.key === "links" ? 4.6 : 3.5;
      const suggested =
        def.key === "links"
          ? deriveReadableLinkColor(currentHex, checkSurfaces, 4.6)
          : suggestClearerShadeMulti(currentHex, checkSurfaces, target);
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

  // Accent-level warning (visible even when Highlights is collapsed): triggers
  // whenever any fill highlight currently following the accent falls below 3:1.
  const accentFollowingFillKeys = ACCENT_FILL_HIGHLIGHT_KEYS.filter(
    (key) => palette.highlights[key] === null,
  );

  let accentWarning: AccentContrastWarning | null = null;
  const affectedFollowing = accentFollowingFillKeys.filter((k) => warnings[k] !== undefined);
  if (affectedFollowing.length > 0) {
    let worstRatio = Infinity;
    let worstSurface = bgApp;
    const surfacesToClear: string[] = [];
    for (const key of accentFollowingFillKeys) {
      for (const s of getHighlightCheckSurfaces(key, surfaceRef)) {
        if (!surfacesToClear.includes(s)) surfacesToClear.push(s);
        const r = contrastRatio(accentHex, s);
        if (r < worstRatio) {
          worstRatio = r;
          worstSurface = s;
        }
      }
    }
    if (worstRatio < 3.0) {
      const singleSuggested = suggestClearerShadeMulti(
        accentHex,
        surfacesToClear,
        3.5,
        3.0,
      );
      const singleMinRatio = Math.min(
        ...surfacesToClear.map((s) => contrastRatio(singleSuggested, s)),
      );
      const canFixWithSingleAccent = singleMinRatio >= 3.0;
      const suggestedHighlights: Partial<Record<HighlightKey, string>> = {};
      if (!canFixWithSingleAccent) {
        for (const key of affectedFollowing) {
          const w = warnings[key];
          if (w) suggestedHighlights[key] = w.suggestedHex;
        }
      }
      accentWarning = {
        ratio: worstRatio,
        minRatio: 3.0,
        surfaceHex: worstSurface,
        currentHex: accentHex,
        suggestedHex: singleSuggested,
        fixMode: canFixWithSingleAccent ? "accent" : "highlights",
        suggestedHighlights,
        affectedKeys: affectedFollowing,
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
    hasCustomConversation,
    conversationSurface,
    conversationComposer,
    conversationMessage,
    conversationBorder,
    conversationText,
    conversationTextSubtle,
    conversationLinkColor,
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
    accentWarning,
    warnings,
  };
}

/**
 * Applies an AccentContrastWarning one-click fix to a ModePalette.
 * - When `warning.fixMode === "accent"`, updates the mode's accent color.
 * - When `warning.fixMode === "highlights"` (incompatible backgrounds), adjusts only
 *   the affected accent-following highlights individually and preserves the accent
 *   plus every explicit highlight override.
 */
export function applyAccentContrastFix(
  palette: ModePalette,
  warning: AccentContrastWarning,
): ModePalette {
  if (warning.fixMode === "highlights") {
    const nextHighlights = { ...palette.highlights };
    for (const key of warning.affectedKeys) {
      const suggested = warning.suggestedHighlights[key];
      if (nextHighlights[key] === null && suggested) {
        nextHighlights[key] = normalizeHexOrNull(suggested);
      }
    }
    return {
      ...palette,
      highlights: nextHighlights,
    };
  }
  return {
    ...palette,
    accent: normalizeHexOrNull(warning.suggestedHex),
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
  subscribeReset(listener: (previous: CustomColorsConfig) => void): () => void;
  setBackground(mode: ColorMode, hex: string | null, recordRecent?: boolean): void;
  setConversation(mode: ColorMode, hex: string | null, recordRecent?: boolean): void;
  setAccent(mode: ColorMode, hex: string | null, recordRecent?: boolean): void;
  setHighlight(
    mode: ColorMode,
    key: HighlightKey,
    hex: string | null,
    recordRecent?: boolean,
  ): void;
  applyAccentFix(mode: ColorMode, warning: AccentContrastWarning): void;
  recordRecent(hex: string): void;
  resetHighlightsToAccent(mode: ColorMode): void;
  replaceAll(next: CustomColorsConfig): void;
  resetAll(): CustomColorsConfig;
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
  const resetListeners = new Set<(previous: CustomColorsConfig) => void>();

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
    subscribeReset: (listener) => {
      resetListeners.add(listener);
      return () => {
        resetListeners.delete(listener);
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
    setConversation: (mode, hex, record = false) => {
      const norm = hex ? normalizeHexOrNull(hex) : null;
      updateMode(
        mode,
        (p) => ({ ...p, conversation: norm }),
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
    applyAccentFix: (mode, warning) => {
      const nextPalette = applyAccentContrastFix(state[mode], warning);
      let nextRecent = state.recent;
      if (warning.fixMode === "highlights") {
        for (const key of warning.affectedKeys) {
          const applied = nextPalette.highlights[key];
          if (applied && state[mode].highlights[key] === null) {
            nextRecent = addRecentColor(nextRecent, applied);
          }
        }
      } else if (nextPalette.accent) {
        nextRecent = addRecentColor(nextRecent, nextPalette.accent);
      }
      persist({
        ...state,
        [mode]: nextPalette,
        recent: nextRecent,
      });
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
      const previous = state;
      persist({
        ...createDefaultConfig(),
        recent: state.recent,
      });
      if (isAnyCustomized(previous)) {
        for (const listener of resetListeners) listener(previous);
      }
      return previous;
    },
  };
}

export function mixOverlayHover(hex: string, mode: ColorMode): string {
  return mixHex(hex, mode === "dark" ? "#FFFFFF" : "#000000", 0.06);
}

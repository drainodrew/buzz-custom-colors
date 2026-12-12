// Single table of Buzz CSS tokens and preset swatches derived from Buzz's own ramps.

import type { ColorMode } from "./color.ts";

export type HighlightKey =
  | "selectedRow"
  | "ownMessages"
  | "sendButton"
  | "links"
  | "unreadBadges";

export interface SwatchPreset {
  id: string;
  label: string;
  hex: string | null; // null = stock Buzz default
  previewHex: string;
}

export interface HighlightDefinition {
  key: HighlightKey;
  number: 1 | 2 | 3 | 4 | 5;
  label: string;
  minContrast: number;
  surfaceRole: "bgApp" | "surfacePanel" | "surfaceComposer";
  tokens: readonly string[];
}

/** Stock Buzz defaults used for live preview and contrast calculation when not overridden. */
export const BUZZ_STOCK: Record<
  ColorMode,
  {
    bgApp: string;
    surfacePanel: string;
    surfaceComposer: string;
    surfaceMessage: string;
    textStandard: string;
    textSubtle: string;
    borderStandard: string;
    defaultAccent: string;
  }
> = {
  light: {
    bgApp: "#F1F1F2",
    surfacePanel: "#FFFFFF",
    surfaceComposer: "#FFFFFF",
    surfaceMessage: "#F3F3F4",
    textStandard: "#0F0F0F",
    textSubtle: "#525252",
    borderStandard: "#E8E8E8",
    defaultAccent: "#1475E1",
  },
  dark: {
    bgApp: "#101010",
    surfacePanel: "#1A1A1A",
    surfaceComposer: "#232323",
    surfaceMessage: "#292929",
    textStandard: "#FFFFFF",
    textSubtle: "#C7C7C7",
    borderStandard: "#333333",
    defaultAccent: "#1475E1",
  },
};

/**
 * Background presets sourced directly from Buzz's own tokens.css ramps:
 * Light: Default + step 3 of bee, magenta, iris, cobalt, jade.
 * Dark: Default + step 4 of bee, magenta, iris, cobalt, jade (distinct at swatch size).
 */
export const BACKGROUND_PRESETS: Record<ColorMode, readonly SwatchPreset[]> = {
  light: [
    { id: "default", label: "Buzz default", hex: null, previewHex: "#F1F1F2" },
    { id: "bee", label: "Warm", hex: "#FAF3DF", previewHex: "#FAF3DF" },
    { id: "magenta", label: "Blush", hex: "#FFEEF3", previewHex: "#FFEEF3" },
    { id: "iris", label: "Lavender", hex: "#F0F2FF", previewHex: "#F0F2FF" },
    { id: "cobalt", label: "Sky", hex: "#ECF4FF", previewHex: "#ECF4FF" },
    { id: "jade", label: "Sage", hex: "#E2F9F0", previewHex: "#E2F9F0" },
  ],
  dark: [
    { id: "default", label: "Buzz default", hex: null, previewHex: "#101010" },
    { id: "bee", label: "Warm dark", hex: "#312B1C", previewHex: "#312B1C" },
    { id: "magenta", label: "Plum dark", hex: "#38252C", previewHex: "#38252C" },
    { id: "iris", label: "Indigo dark", hex: "#272A3C", previewHex: "#272A3C" },
    { id: "cobalt", label: "Navy dark", hex: "#212C3A", previewHex: "#212C3A" },
    { id: "jade", label: "Pine dark", hex: "#1E3029", previewHex: "#1E3029" },
  ],
};

/**
 * Conversation presets: "Follows background" (null) followed by the exact same
 * Light/Dark tints as Background.
 */
export const CONVERSATION_PRESETS: Record<ColorMode, readonly SwatchPreset[]> = {
  light: [
    { id: "same", label: "Follows background", hex: null, previewHex: "#FFFFFF" },
    ...BACKGROUND_PRESETS.light.slice(1),
  ],
  dark: [
    { id: "same", label: "Follows background", hex: null, previewHex: "#1A1A1A" },
    ...BACKGROUND_PRESETS.dark.slice(1),
  ],
};

/**
 * Canonical Buzz Accent presets (matching ACCENTS in shared/design-system/tokens/brand.ts
 * and step-9 hex values in shared/design-system/styles/tokens.css).
 */
export const ACCENT_PRESETS: Record<ColorMode, readonly SwatchPreset[]> = {
  light: [
    { id: "bee", label: "Honey", hex: "#F5C518", previewHex: "#F5C518" },
    { id: "magenta", label: "Magenta", hex: "#DF1E85", previewHex: "#DF1E85" },
    { id: "iris", label: "Iris", hex: "#5F55FA", previewHex: "#5F55FA" },
    { id: "cobalt", label: "Cobalt", hex: "#1475E1", previewHex: "#1475E1" },
    { id: "citrus", label: "Citrus", hex: "#BEDA36", previewHex: "#BEDA36" },
    { id: "mono", label: "Mono", hex: "#1A1A1A", previewHex: "#1A1A1A" },
  ],
  dark: [
    { id: "bee", label: "Honey", hex: "#F5C518", previewHex: "#F5C518" },
    { id: "magenta", label: "Magenta", hex: "#DF1E85", previewHex: "#DF1E85" },
    { id: "iris", label: "Iris", hex: "#5F55FA", previewHex: "#5F55FA" },
    { id: "cobalt", label: "Cobalt", hex: "#1475E1", previewHex: "#1475E1" },
    { id: "citrus", label: "Citrus", hex: "#BEDA36", previewHex: "#BEDA36" },
    { id: "mono", label: "Mono", hex: "#E6E6E6", previewHex: "#E6E6E6" },
  ],
};

/**
 * Centralized token table: every Buzz CSS custom property overridden by this plugin,
 * grouped by the five highlight roles and background/accent layers.
 */
export const HIGHLIGHTS: readonly HighlightDefinition[] = [
  {
    key: "selectedRow",
    number: 1,
    label: "Selected row",
    minContrast: 3.0,
    surfaceRole: "bgApp",
    tokens: [
      "--surface-sidebar-selected",
      "--text-sidebar-selected",
      "--surface-navigation-selected",
      "--text-navigation-selected",
      "--affordance-navigation-selected",
      "--text-row-selected",
      "--text-row-selected-subtle",
      "--text-row-selected-metadata",
      "--affordance-sidebar-hover",
      "--text-sidebar-hover",
    ],
  },
  {
    key: "ownMessages",
    number: 2,
    label: "Your messages",
    minContrast: 3.0,
    surfaceRole: "surfacePanel",
    tokens: [
      "--surface-message-own",
      "--surface-message-own-hover",
      "--text-message-own",
      "--text-message-link-own",
      "--text-mention-own",
      "--icon-subtle-own",
      "--text-metadata-own",
      "--icon-success-own",
      "--icon-categorical-purple-own",
      "--surface-text-selection-own",
      "--text-on-selection-own",
      "--affordance-reaction-self",
      "--text-reaction-self",
      "--affordance-reaction-self-own",
      "--text-reaction-self-own",
    ],
  },
  {
    key: "sendButton",
    number: 3,
    label: "Send button",
    minContrast: 3.0,
    surfaceRole: "surfaceComposer",
    tokens: [
      "--affordance-accent-prominent",
      "--affordance-accent-prominent-hover",
      "--affordance-accent-prominent-pressed",
      "--text-on-accent",
    ],
  },
  {
    key: "links",
    number: 4,
    label: "Links and mentions",
    minContrast: 4.5,
    surfaceRole: "surfacePanel",
    tokens: [
      "--text-message-link",
      "--text-link",
      "--accent-link",
      "--accent-link-hover",
      "--affordance-link-hover",
      "--affordance-mention-self",
      "--affordance-mention-self-hover",
      "--text-mention-self",
    ],
  },
  {
    key: "unreadBadges",
    number: 5,
    label: "Unread dots and counts",
    minContrast: 3.0,
    surfaceRole: "bgApp",
    tokens: [
      "--surface-corner-count",
      "--text-corner-count",
      "--text-unread-divider",
      "--border-unread-divider",
      "--text-dock-count",
    ],
  },
];

export const HIGHLIGHT_KEYS: readonly HighlightKey[] = HIGHLIGHTS.map((h) => h.key);

export const BACKGROUND_TOKEN_LIST = [
  "--bg-app",
  "--surface-base",
  "--surface-panel",
  "--bg-panel",
  "--surface-composer",
  "--surface-popover",
  "--bg-float",
  "--surface-inset",
  "--surface-inset-subtle",
  "--surface-preview-paper",
  "--surface-sheet-card",
  "--bg-chrome-selected",
  "--surface-message",
  "--surface-message-hover",
  "--surface-message-raised",
  "--surface-message-raised-hover",
  "--border-standard",
  "--border-primary",
  "--border-message-thread",
  "--border-prominent",
  "--border-focus",
  "--affordance-subtle",
  "--affordance-subtle-hover",
  "--affordance-subtle-pressed",
  "--affordance-navigation-quiet",
  "--affordance-row-hover",
  "--affordance-panel-hover",
  "--affordance-floating-hover",
  "--affordance-popover-selected",
  "--affordance-floating-control",
  "--affordance-floating-control-hover",
  "--affordance-floating-control-pressed",
  "--affordance-chrome",
  "--affordance-chrome-hover",
  "--affordance-selected",
  "--text-standard",
  "--text-primary",
  "--text-accent",
  "--text-subtle",
  "--text-secondary",
  "--text-metadata",
  "--text-tertiary",
  "--text-quiet-control",
  "--text-unavailable",
  "--text-disabled",
  "--text-danger",
  "--text-call-leave",
  "--text-warning",
  "--text-success",
  "--text-search-match",
  "--surface-search-match",
  "--text-categorical-purple",
  "--text-categorical-blue",
  "--text-categorical-green",
  "--text-categorical-amber",
  "--text-navigation",
  "--text-navigation-unread",
  "--text-row",
  "--text-row-subtle",
  "--text-row-metadata",
  "--text-row-selected-detail",
  "--text-control-selected",
  "--text-chrome-subtle",
  "--text-mention",
  "--text-inverse",
  "--text-on-prominent",
  "--surface-inverse",
  "--affordance-prominent",
  "--icon-subtle",
  "--texture-dots-color",
] as const;

export const ACCENT_TOKEN_LIST = [
  "--accent-1",
  "--accent-2",
  "--accent-3",
  "--accent-4",
  "--accent-5",
  "--accent-6",
  "--accent-7",
  "--accent-8",
  "--accent-9",
  "--accent-10",
  "--accent-11",
  "--accent-12",
  "--accent-contrast",
  "--accent-ink",
  "--accent-pressed",
  "--accent-link",
  "--accent-link-hover",
  "--accent-overlay",
  "--accent-overlay-hover",
  "--accent-overlay-soft",
  "--accent-overlay-quiet",
  "--accent-overlay-highlight",
  "--surface-message-highlight",
] as const;

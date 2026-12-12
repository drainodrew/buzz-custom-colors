// Generates the Buzz theme override stylesheet and the plugin's scoped UI stylesheet.

import {
  bestInk,
  contrastRatio,
  deriveReadableInk,
  deriveReadableLinkColor,
  generateAccentRamp,
  generateBackgroundLadder,
  generateConversationLadder,
  mixHex,
  type ColorMode,
} from "./color.ts";
import { isModeCustomized, type CustomColorsConfig, type ModePalette } from "./state.ts";
import { BUZZ_STOCK } from "./tokens.ts";

export const THEME_STYLE_ID = "buzz-custom-colors-theme";
export const UI_STYLE_ID = "buzz-custom-colors-ui";

function modeSelectors(mode: ColorMode): string {
  // Outranks :root[data-color-mode][data-color-level] (0,3,0) in Buzz tokens.css
  // without touching nested [data-accent] swatch previews inside native Appearance.
  return [
    `html:root[data-color-mode="${mode}"]`,
    `html:root[data-color-mode="${mode}"][data-accent]`,
    `html:root[data-color-mode="${mode}"][data-color-level]`,
    `html:root[data-color-mode="${mode}"][data-color-level][data-accent]`,
  ].join(",\n");
}

function levelSelectors(mode: ColorMode, level: "touch" | "high"): string {
  return [
    `html:root[data-color-mode="${mode}"][data-color-level="${level}"]`,
    `html:root[data-color-mode="${mode}"][data-color-level="${level}"][data-accent]`,
  ].join(",\n");
}

function conversationSurfaceSelectors(
  mode: ColorMode,
  level?: "touch" | "high",
): string {
  const prefix = level
    ? `html:root[data-color-mode="${mode}"][data-color-level="${level}"]`
    : `html:root[data-color-mode="${mode}"]`;
  return [
    `${prefix} div:has(> [data-channel-history])`,
    `${prefix} [data-reading-surface][aria-label="Thread"]`,
    `${prefix} [data-reading-surface]:has([data-thread-history-frame], [data-message-scroller])`,
    `${prefix} [data-channel-timeline]`,
    `${prefix} [data-thread-history-frame]`,
    `${prefix} [data-message-scroller]`,
  ].join(",\n");
}

function conversationBackdropSelectors(mode: ColorMode): string {
  const prefix = `html:root[data-color-mode="${mode}"]`;
  return [
    `${prefix} div:has(> [data-channel-history])`,
    `${prefix} [data-reading-surface][aria-label="Thread"]`,
    `${prefix} [data-reading-surface]:has([data-thread-history-frame], [data-message-scroller])`,
    `${prefix} [data-channel-timeline]:not([data-channel-history] *, [data-reading-surface] *)`,
    `${prefix} [data-thread-history-frame]:not([data-channel-history] *, [data-reading-surface] *)`,
    `${prefix} [data-message-scroller]:not([data-channel-history] *, [data-reading-surface] *)`,
  ].join(",\n");
}

function conversationComposerSelectors(mode: ColorMode): string {
  const prefix = `html:root[data-color-mode="${mode}"]`;
  return [
    `${prefix} div:has(> [data-channel-history]) [data-composer-surface]`,
    `${prefix} [data-reading-surface][aria-label="Thread"] [data-composer-surface]`,
    `${prefix} [data-reading-surface]:has([data-thread-history-frame], [data-message-scroller]) [data-composer-surface]`,
  ].join(",\n");
}

function conversationThreadHeaderSelectors(mode: ColorMode): string {
  const prefix = `html:root[data-color-mode="${mode}"]`;
  return [
    `${prefix} [data-reading-surface][aria-label="Thread"] > :is(header, .panel-header)`,
    `${prefix} [data-reading-surface]:has([data-thread-history-frame], [data-message-scroller]) > :is(header, .panel-header)`,
  ].join(",\n");
}

function buildModeCss(
  mode: ColorMode,
  palette: ModePalette,
  hostAccentHex?: string,
): string {
  if (!isModeCustomized(palette)) return "";

  const vars: string[] = [];
  const extraRules: string[] = [];
  const stock = BUZZ_STOCK[mode];

  // 1. Background ladder (when customized)
  const ladder = palette.background
    ? generateBackgroundLadder(palette.background, mode)
    : null;

  if (ladder) {
    vars.push(
      `--bg-app: ${ladder.bgApp};`,
      `--surface-base: ${ladder.surfaceBase};`,
      `--surface-panel: ${ladder.surfacePanel};`,
      `--bg-panel: ${ladder.surfacePanel};`,
      `--surface-composer: ${ladder.surfaceComposer};`,
      `--surface-popover: ${ladder.surfacePopover};`,
      `--bg-float: ${ladder.surfacePopover};`,
      `--surface-inset: ${ladder.surfaceInset};`,
      `--surface-inset-subtle: ${ladder.surfaceInsetSubtle};`,
      `--surface-preview-paper: ${ladder.surfacePanel};`,
      `--surface-sheet-card: ${ladder.surfaceSheetCard};`,
      `--bg-chrome-selected: ${ladder.surfacePanel};`,
      `--surface-message: ${ladder.surfaceMessage};`,
      `--surface-message-hover: ${ladder.surfaceMessageHover};`,
      `--surface-message-raised: ${ladder.surfaceMessageRaised};`,
      `--surface-message-raised-hover: ${ladder.surfaceMessageRaisedHover};`,
      `--surface-search-match: ${ladder.surfaceSearchMatch};`,
      `--surface-inverse: ${ladder.textStandard};`,
      `--affordance-prominent: ${ladder.textStandard};`,
      `--border-standard: ${ladder.borderStandard};`,
      `--border-primary: ${ladder.borderStandard};`,
      `--border-message-thread: ${ladder.borderMessageThread};`,
      `--border-prominent: ${ladder.borderProminent};`,
      `--border-focus: ${ladder.borderFocus};`,
      `--affordance-subtle: ${ladder.affordanceSubtle};`,
      `--affordance-subtle-hover: ${ladder.affordanceSubtleHover};`,
      `--affordance-subtle-pressed: ${ladder.affordanceSubtlePressed};`,
      `--affordance-navigation-quiet: ${ladder.affordanceNavigationQuiet};`,
      `--affordance-row-hover: ${ladder.affordanceRowHover};`,
      `--affordance-panel-hover: ${ladder.affordanceSubtle};`,
      `--affordance-floating-hover: ${ladder.affordanceSubtleHover};`,
      `--affordance-popover-selected: ${ladder.affordanceSelected};`,
      `--affordance-floating-control: ${ladder.affordanceFloatingControl};`,
      `--affordance-floating-control-hover: ${ladder.affordanceFloatingControlHover};`,
      `--affordance-floating-control-pressed: ${ladder.affordanceFloatingControlPressed};`,
      `--affordance-chrome: ${ladder.affordanceChrome};`,
      `--affordance-chrome-hover: ${ladder.affordanceChromeHover};`,
      `--affordance-selected: ${ladder.affordanceSelected};`,
      `--text-standard: ${ladder.textStandard};`,
      `--text-primary: ${ladder.textStandard};`,
      `--text-accent: ${ladder.textStandard};`,
      `--text-subtle: ${ladder.textSubtle};`,
      `--text-secondary: ${ladder.textSubtle};`,
      `--text-metadata: ${ladder.textMetadata};`,
      `--text-tertiary: ${ladder.textMetadata};`,
      `--text-quiet-control: ${ladder.textQuietControl};`,
      `--text-unavailable: ${ladder.textUnavailable};`,
      `--text-disabled: ${ladder.textDisabled};`,
      `--text-danger: ${ladder.textDanger};`,
      `--text-call-leave: ${ladder.textCallLeave};`,
      `--text-warning: ${ladder.textWarning};`,
      `--text-success: ${ladder.textSuccess};`,
      `--text-search-match: ${ladder.textSearchMatch};`,
      `--text-categorical-purple: ${ladder.textCategoricalPurple};`,
      `--text-categorical-blue: ${ladder.textCategoricalBlue};`,
      `--text-categorical-green: ${ladder.textCategoricalGreen};`,
      `--text-categorical-amber: ${ladder.textCategoricalAmber};`,
      `--text-navigation: ${ladder.textNavigation};`,
      `--text-navigation-unread: ${ladder.textNavigationUnread};`,
      `--text-row: ${ladder.textNavigation};`,
      `--text-row-subtle: ${ladder.textSubtle};`,
      `--text-row-metadata: ${ladder.textMetadata};`,
      `--text-row-selected-detail: ${ladder.textStandard};`,
      `--text-control-selected: ${ladder.textStandard};`,
      `--text-chrome-subtle: ${ladder.textSubtle};`,
      `--text-mention: ${ladder.textStandard};`,
      `--text-inverse: ${ladder.textInverse};`,
      `--text-on-prominent: ${ladder.textInverse};`,
      `--icon-subtle: ${ladder.textSubtle};`,
      `--texture-dots-color: ${ladder.textureDotsColor};`,
    );

    if (mode === "dark") {
      extraRules.push(
        `html:root[data-color-mode="dark"] [data-composer-surface] {\n` +
          `  --affordance-subtle: ${ladder.affordanceFloatingControl};\n` +
          `  --affordance-subtle-hover: ${ladder.affordanceFloatingControlHover};\n` +
          `  --affordance-subtle-pressed: ${ladder.affordanceFloatingControlPressed};\n` +
          `}`,
      );
    }
  }

  const refBgApp = ladder ? ladder.bgApp : stock.bgApp;
  const refPanel = ladder ? ladder.surfacePanel : stock.surfacePanel;
  const refMessage = ladder ? ladder.surfaceMessage : stock.surfaceMessage;
  const refComposer = ladder ? ladder.surfaceComposer : stock.surfaceComposer;
  const linkSurfaces = [refBgApp, refPanel, refMessage, refComposer];

  // 2. Accent 12-step OKLCH ramp (when customized)
  const accentRamp = palette.accent
    ? generateAccentRamp(palette.accent, mode, refPanel)
    : null;

  if (accentRamp) {
    for (let i = 0; i < 12; i++) {
      vars.push(`--accent-${i + 1}: ${accentRamp.steps[i]};`);
    }
    const overlayBase = accentRamp.usesDarkInk
      ? "rgb(0 0 0 / 10%)"
      : "rgb(255 255 255 / 16%)";
    const overlayHover = accentRamp.usesDarkInk
      ? "rgb(0 0 0 / 16%)"
      : "rgb(255 255 255 / 22%)";
    const overlaySoft = accentRamp.usesDarkInk
      ? "rgb(0 0 0 / 6%)"
      : "rgb(255 255 255 / 10%)";
    const overlayQuiet = accentRamp.usesDarkInk
      ? "rgb(0 0 0 / 4%)"
      : "rgb(255 255 255 / 8%)";

    // Always derive links against window, panel, received bubble, and composer surfaces.
    const safeLink = deriveReadableLinkColor(accentRamp.steps[8], linkSurfaces, 4.55);

    vars.push(
      `--accent-contrast: ${accentRamp.contrast};`,
      `--accent-ink: ${accentRamp.ink};`,
      `--accent-pressed: ${accentRamp.pressed};`,
      `--accent-link: ${safeLink};`,
      `--accent-link-hover: ${accentRamp.linkHover};`,
      `--accent-overlay: ${overlayBase};`,
      `--accent-overlay-hover: ${overlayHover};`,
      `--accent-overlay-soft: ${overlaySoft};`,
      `--accent-overlay-quiet: ${overlayQuiet};`,
      `--accent-overlay-highlight: ${overlayBase};`,
      `--surface-message-highlight: ${accentRamp.steps[2]};`,
      `--surface-sidebar-selected: ${accentRamp.steps[8]};`,
      `--text-sidebar-selected: ${accentRamp.contrast};`,
      `--affordance-sidebar-hover: ${mode === "dark" ? accentRamp.steps[2] : accentRamp.steps[1]};`,
      `--text-sidebar-hover: ${accentRamp.steps[11]};`,
      `--affordance-accent-prominent: ${accentRamp.steps[8]};`,
      `--affordance-accent-prominent-hover: ${accentRamp.steps[9]};`,
      `--affordance-accent-prominent-pressed: ${accentRamp.pressed};`,
      `--text-on-accent: ${accentRamp.contrast};`,
      `--text-link: ${safeLink};`,
      `--text-message-link: ${safeLink};`,
      `--text-unread-divider: ${safeLink};`,
      `--border-unread-divider: ${accentRamp.steps[7]};`,
      `--surface-corner-count: ${accentRamp.steps[8]};`,
      `--text-corner-count: ${accentRamp.contrast};`,
      `--text-dock-count: ${safeLink};`,
    );

    // Keep own message bubble text, metadata, and links >= 4.5:1 in both Vibe levels.
    const touchOwnSurface = accentRamp.steps[3];
    const touchOwnInk = bestInk(touchOwnSurface);
    const touchOwnLink = deriveReadableLinkColor(
      accentRamp.steps[8],
      [touchOwnSurface],
      4.55,
    );
    const touchOwnMeta = deriveReadableInk([touchOwnSurface], touchOwnInk, 0.25, 4.55);

    extraRules.push(
      `${levelSelectors(mode, "touch")} {\n` +
        `  --surface-message-own: ${touchOwnSurface};\n` +
        `  --text-message-own: ${touchOwnInk};\n` +
        `  --text-message-link-own: ${touchOwnLink};\n` +
        `  --text-metadata-own: ${touchOwnMeta};\n` +
        `  --icon-subtle-own: ${touchOwnMeta};\n` +
        `  --text-mention-own: ${touchOwnInk};\n` +
        `  --affordance-reaction-self: ${accentRamp.steps[8]};\n` +
        `  --text-reaction-self: ${accentRamp.ink};\n` +
        `}`,
      `${levelSelectors(mode, "high")} {\n` +
        `  --surface-message-own: ${accentRamp.steps[8]};\n` +
        `  --text-message-own: ${accentRamp.ink};\n` +
        `  --text-message-link-own: ${accentRamp.ink};\n` +
        `  --text-mention-own: ${accentRamp.ink};\n` +
        `  --icon-subtle-own: ${accentRamp.ink};\n` +
        `  --text-metadata-own: ${accentRamp.ink};\n` +
        `  --icon-success-own: ${accentRamp.ink};\n` +
        `  --icon-categorical-purple-own: ${accentRamp.ink};\n` +
        `  --surface-text-selection-own: ${accentRamp.ink};\n` +
        `  --text-on-selection-own: ${accentRamp.steps[8]};\n` +
        `}`,
    );
  } else if (ladder) {
    // Background customized without custom accent: derive readable message & panel links
    // from the active stock accent so links never vanish on opposite-polarity backgrounds.
    const safeLink = deriveReadableLinkColor(
      hostAccentHex ?? stock.defaultAccent,
      linkSurfaces,
      4.55,
    );
    vars.push(
      `--accent-link: ${safeLink};`,
      `--text-link: ${safeLink};`,
      `--text-message-link: ${safeLink};`,
      `--text-unread-divider: ${safeLink};`,
      `--text-dock-count: ${safeLink};`,
    );

    // In Vibe "Chillin'" (touch), stock --surface-message-own stays var(--accent-4)
    // (mode-side tint), so pair own-bubble metadata/links with Buzz's accent text steps
    // instead of letting flipped background text bleed into the own bubble.
    extraRules.push(
      `${levelSelectors(mode, "touch")} {\n` +
        `  --text-metadata-own: var(--accent-11);\n` +
        `  --icon-subtle-own: var(--accent-11);\n` +
        `  --text-mention-own: var(--accent-12);\n` +
        `  --text-message-link-own: var(--accent-12);\n` +
        `}`,
    );
  }

  // 3. Individual Highlight overrides (highest priority within the mode)
  const { selectedRow, ownMessages, sendButton, links, unreadBadges } =
    palette.highlights;

  if (selectedRow) {
    const ramp = generateAccentRamp(selectedRow, mode, refPanel);
    const ink = bestInk(selectedRow);
    vars.push(
      `--surface-sidebar-selected: ${selectedRow};`,
      `--text-sidebar-selected: ${ink};`,
      `--surface-navigation-selected: ${selectedRow};`,
      `--text-navigation-selected: ${ink};`,
      `--affordance-navigation-selected: ${selectedRow};`,
      `--text-row-selected: ${ink};`,
      `--text-row-selected-subtle: ${ink};`,
      `--text-row-selected-metadata: ${ink};`,
      `--text-row-selected-detail: ${ink};`,
      `--affordance-sidebar-hover: ${mode === "dark" ? ramp.steps[2] : ramp.steps[1]};`,
      `--text-sidebar-hover: ${bestInk(mode === "dark" ? ramp.steps[2] : ramp.steps[1])};`,
    );
  }

  if (ownMessages) {
    const ink = bestInk(ownMessages);
    const hover = mixHex(ownMessages, mode === "dark" ? "#FFFFFF" : "#000000", 0.06);
    const ownVars = [
      `  --surface-message-own: ${ownMessages};`,
      `  --surface-message-own-hover: ${hover};`,
      `  --text-message-own: ${ink};`,
      `  --text-message-link-own: ${ink};`,
      `  --text-mention-own: ${ink};`,
      `  --icon-subtle-own: ${ink};`,
      `  --text-metadata-own: ${ink};`,
      `  --icon-success-own: ${ink};`,
      `  --icon-categorical-purple-own: ${ink};`,
      `  --surface-text-selection-own: ${ink};`,
      `  --text-on-selection-own: ${ownMessages};`,
      `  --affordance-reaction-self: ${ownMessages};`,
      `  --text-reaction-self: ${ink};`,
    ].join("\n");
    // Apply across every data-color-level when explicitly customized by the user.
    extraRules.push(
      `${modeSelectors(mode)},\n` +
        `${levelSelectors(mode, "touch")},\n` +
        `${levelSelectors(mode, "high")} {\n` +
        `${ownVars}\n` +
        `}`,
    );
  }

  if (sendButton) {
    const ramp = generateAccentRamp(sendButton, mode, refPanel);
    const ink = bestInk(sendButton);
    vars.push(
      `--affordance-accent-prominent: ${sendButton};`,
      `--affordance-accent-prominent-hover: ${ramp.steps[9]};`,
      `--affordance-accent-prominent-pressed: ${ramp.pressed};`,
      `--text-on-accent: ${ink};`,
    );
  }

  if (links) {
    const ramp = generateAccentRamp(links, mode, refPanel);
    const ink = bestInk(links);
    const rootLink =
      palette.conversation &&
      (contrastRatio(links, refBgApp) < 4.5 || contrastRatio(links, refPanel) < 4.5)
        ? deriveReadableLinkColor(links, [refBgApp, refPanel], 4.55)
        : links;
    vars.push(
      `--text-message-link: ${rootLink};`,
      `--text-link: ${rootLink};`,
      `--accent-link: ${rootLink};`,
      `--accent-link-hover: ${ramp.linkHover};`,
      `--affordance-link-hover: ${ramp.linkHover};`,
      `--affordance-mention-self: ${links};`,
      `--affordance-mention-self-hover: ${ramp.steps[9]};`,
      `--text-mention-self: ${ink};`,
    );
  }

  if (unreadBadges) {
    const ramp = generateAccentRamp(unreadBadges, mode, refPanel);
    const ink = bestInk(unreadBadges);
    vars.push(
      `--surface-corner-count: ${unreadBadges};`,
      `--text-corner-count: ${ink};`,
      `--text-unread-divider: ${unreadBadges};`,
      `--border-unread-divider: ${ramp.steps[7]};`,
      `--text-dock-count: ${unreadBadges};`,
    );
    extraRules.push(
      `html:root[data-color-mode="${mode}"] [data-tile-unread-dot],\n` +
        `html:root[data-color-mode="${mode}"] [data-channel-needs-you] {\n` +
        `  --affordance-accent-prominent: ${unreadBadges};\n` +
        `  --surface-corner-count: ${unreadBadges};\n` +
        `  --text-corner-count: ${ink};\n` +
        `}`,
    );
  }

  // 4. Independent Conversation / Thread background (scoped to message & replies containers only)
  if (palette.conversation) {
    const effectiveAccentHex =
      palette.accent ?? hostAccentHex ?? stock.defaultAccent;
    const convLadder = generateConversationLadder(
      palette.conversation,
      mode,
      effectiveAccentHex,
    );
    const convLinkSurfaces = [
      convLadder.surfacePanel,
      convLadder.surfaceMessage,
      convLadder.surfaceMessageHover,
      convLadder.surfaceMessageRaised,
      convLadder.surfaceComposer,
      convLadder.affordanceSubtle,
      convLadder.affordanceSubtleHover,
      convLadder.affordanceSelected,
      convLadder.affordanceFloatingControl,
      convLadder.affordanceFloatingControlHover,
      convLadder.surfaceMessageHighlight,
      convLadder.affordanceMessageHighlight,
    ];
    const convLink = links
      ? links
      : deriveReadableLinkColor(effectiveAccentHex, convLinkSurfaces, 4.55);
    const convUnreadDivider = unreadBadges
      ? deriveReadableLinkColor(
          unreadBadges,
          [convLadder.surfacePanel, convLadder.surfaceMessage],
          4.55,
        )
      : deriveReadableLinkColor(
          effectiveAccentHex,
          [convLadder.surfacePanel, convLadder.surfaceMessage],
          4.55,
        );
    const convBorderUnread = mixHex(
      convUnreadDivider,
      convLadder.surfacePanel,
      0.22,
    );

    // Snapshot :root panel chrome tokens so standalone ThreadPanel headers rendered inside
    // [data-reading-surface] inherit the exact same panel chrome as the channel header
    // (whether Buzz stock or a custom Background ladder) without altering any Buzz :root token.
    const chromePanel = ladder ? ladder.surfacePanel : stock.surfacePanel;
    const chromeBase = ladder ? ladder.surfaceBase : stock.bgApp;
    const chromeText = ladder ? ladder.textStandard : stock.textStandard;
    const chromeSubtle = ladder ? ladder.textSubtle : stock.textSubtle;
    const chromeMetadata = ladder
      ? ladder.textMetadata
      : mode === "dark"
        ? "#A4A4A4"
        : "#5F5F5F";
    const chromeQuiet = ladder ? ladder.textQuietControl : "#808080";
    const chromeDisabled = ladder
      ? ladder.textDisabled
      : mode === "dark"
        ? "#737373"
        : "#959595";
    const chromeBorder = ladder ? ladder.borderStandard : stock.borderStandard;
    const chromeBorderProminent = ladder
      ? ladder.borderProminent
      : mode === "dark"
        ? "#525252"
        : "#CCCCCC";
    const chromeBorderFocus = ladder ? ladder.borderFocus : stock.textStandard;
    const chromeAffSubtle = ladder
      ? ladder.affordanceSubtle
      : mode === "dark"
        ? "#262626"
        : "#F3F3F4";
    const chromeAffHover = ladder
      ? ladder.affordanceSubtleHover
      : mode === "dark"
        ? "#2E2E2E"
        : "#EBEBEC";
    const chromeAffPressed = ladder
      ? ladder.affordanceSubtlePressed
      : mode === "dark"
        ? "#383838"
        : "#DFDFE2";
    const chromeAffChrome = ladder
      ? ladder.affordanceChrome
      : mode === "dark"
        ? "#262626"
        : "#EBEBEC";
    const chromeAffChromeHover = ladder
      ? ladder.affordanceChromeHover
      : mode === "dark"
        ? "#2E2E2E"
        : "#E2E2E4";
    const chromeAffSelected = ladder
      ? ladder.affordanceSelected
      : mode === "dark"
        ? "#333333"
        : "#E5E5E7";
    const chromeLink = links
      ? contrastRatio(links, refBgApp) < 4.5 || contrastRatio(links, refPanel) < 4.5
        ? deriveReadableLinkColor(links, [refBgApp, refPanel], 4.55)
        : links
      : deriveReadableLinkColor(effectiveAccentHex, linkSurfaces, 4.55);

    vars.push(
      `--bcc-chrome-surface-panel: var(--surface-panel, ${chromePanel});`,
      `--bcc-chrome-bg-panel: var(--bg-panel, ${chromePanel});`,
      `--bcc-chrome-surface-base: var(--surface-base, ${chromeBase});`,
      `--bcc-chrome-text-standard: var(--text-standard, ${chromeText});`,
      `--bcc-chrome-text-primary: var(--text-primary, ${chromeText});`,
      `--bcc-chrome-text-subtle: var(--text-subtle, ${chromeSubtle});`,
      `--bcc-chrome-text-secondary: var(--text-secondary, ${chromeSubtle});`,
      `--bcc-chrome-text-metadata: var(--text-metadata, ${chromeMetadata});`,
      `--bcc-chrome-text-tertiary: var(--text-tertiary, ${chromeMetadata});`,
      `--bcc-chrome-text-quiet-control: var(--text-quiet-control, ${chromeQuiet});`,
      `--bcc-chrome-text-chrome-subtle: var(--text-chrome-subtle, ${chromeSubtle});`,
      `--bcc-chrome-text-control-selected: var(--text-control-selected, ${chromeText});`,
      `--bcc-chrome-text-disabled: var(--text-disabled, ${chromeDisabled});`,
      `--bcc-chrome-text-unavailable: var(--text-unavailable, ${chromeDisabled});`,
      `--bcc-chrome-text-link: var(--text-link, ${chromeLink});`,
      `--bcc-chrome-icon-subtle: var(--icon-subtle, ${chromeSubtle});`,
      `--bcc-chrome-border-standard: var(--border-standard, ${chromeBorder});`,
      `--bcc-chrome-border-primary: var(--border-primary, ${chromeBorder});`,
      `--bcc-chrome-border-prominent: var(--border-prominent, ${chromeBorderProminent});`,
      `--bcc-chrome-border-focus: var(--border-focus, ${chromeBorderFocus});`,
      `--bcc-chrome-affordance-subtle: var(--affordance-subtle, ${chromeAffSubtle});`,
      `--bcc-chrome-affordance-subtle-hover: var(--affordance-subtle-hover, ${chromeAffHover});`,
      `--bcc-chrome-affordance-subtle-pressed: var(--affordance-subtle-pressed, ${chromeAffPressed});`,
      `--bcc-chrome-affordance-chrome: var(--affordance-chrome, ${chromeAffChrome});`,
      `--bcc-chrome-affordance-chrome-hover: var(--affordance-chrome-hover, ${chromeAffChromeHover});`,
      `--bcc-chrome-affordance-selected: var(--affordance-selected, ${chromeAffSelected});`,
      `--bcc-chrome-affordance-panel-hover: var(--affordance-panel-hover, ${chromeAffSubtle});`,
    );

    const convVars = [
      `--surface-panel: ${convLadder.surfacePanel};`,
      `--bg-panel: ${convLadder.surfacePanel};`,
      `--surface-base: ${convLadder.surfacePanel};`,
      `--surface-composer: ${convLadder.surfaceComposer};`,
      `--surface-popover: ${convLadder.surfacePopover};`,
      `--bg-float: ${convLadder.surfacePopover};`,
      `--surface-inset: ${convLadder.surfaceInset};`,
      `--surface-inset-subtle: ${convLadder.surfaceInsetSubtle};`,
      `--surface-preview-paper: ${convLadder.surfacePanel};`,
      `--surface-sheet-card: ${convLadder.surfaceSheetCard};`,
      `--surface-message: ${convLadder.surfaceMessage};`,
      `--surface-message-hover: ${convLadder.surfaceMessageHover};`,
      `--surface-message-raised: ${convLadder.surfaceMessageRaised};`,
      `--surface-message-raised-hover: ${convLadder.surfaceMessageRaisedHover};`,
      `--surface-message-highlight: ${convLadder.surfaceMessageHighlight};`,
      `--surface-search-match: ${convLadder.surfaceSearchMatch};`,
      `--surface-find-match: ${convLadder.surfaceFindMatch};`,
      `--surface-find-match-active: ${convLadder.surfaceFindMatchActive};`,
      `--surface-text-selection: ${convLadder.surfaceTextSelection};`,
      `--surface-inverse: ${convLadder.textStandard};`,
      `--affordance-prominent: ${convLadder.textStandard};`,
      `--border-standard: ${convLadder.borderStandard};`,
      `--border-primary: ${convLadder.borderStandard};`,
      `--border-message-thread: ${convLadder.borderMessageThread};`,
      `--border-prominent: ${convLadder.borderProminent};`,
      `--border-focus: ${convLadder.borderFocus};`,
      `--border-unread-divider: ${convBorderUnread};`,
      `--affordance-subtle: ${convLadder.affordanceSubtle};`,
      `--affordance-subtle-hover: ${convLadder.affordanceSubtleHover};`,
      `--affordance-subtle-pressed: ${convLadder.affordanceSubtlePressed};`,
      `--affordance-row-hover: ${convLadder.affordanceSubtle};`,
      `--affordance-panel-hover: ${convLadder.affordanceSubtle};`,
      `--affordance-floating-hover: ${convLadder.affordanceSubtleHover};`,
      `--affordance-popover-selected: ${convLadder.affordanceSelected};`,
      `--affordance-selected: ${convLadder.affordanceSelected};`,
      `--affordance-reaction: ${convLadder.affordanceReaction};`,
      `--affordance-agent-preview: ${convLadder.affordanceReaction};`,
      `--affordance-reaction-self-own: ${convLadder.surfaceMessage};`,
      `--affordance-mention: ${convLadder.affordanceMention};`,
      `--affordance-mention-hover: ${convLadder.affordanceMentionHover};`,
      `--affordance-message-highlight: ${convLadder.affordanceMessageHighlight};`,
      `--affordance-chrome: ${convLadder.affordanceChrome};`,
      `--affordance-chrome-hover: ${convLadder.affordanceChromeHover};`,
      `--affordance-floating-control: ${convLadder.affordanceFloatingControl};`,
      `--affordance-floating-control-hover: ${convLadder.affordanceFloatingControlHover};`,
      `--affordance-floating-control-pressed: ${convLadder.affordanceFloatingControlPressed};`,
      `--text-standard: ${convLadder.textStandard};`,
      `--text-primary: ${convLadder.textStandard};`,
      `--text-accent: ${convLadder.textStandard};`,
      `--text-subtle: ${convLadder.textSubtle};`,
      `--text-secondary: ${convLadder.textSubtle};`,
      `--text-metadata: ${convLadder.textMetadata};`,
      `--text-tertiary: ${convLadder.textMetadata};`,
      `--text-quiet-control: ${convLadder.textQuietControl};`,
      `--text-unavailable: ${convLadder.textUnavailable};`,
      `--text-disabled: ${convLadder.textDisabled};`,
      `--text-danger: ${convLadder.textDanger};`,
      `--text-call-leave: ${convLadder.textCallLeave};`,
      `--text-warning: ${convLadder.textWarning};`,
      `--text-success: ${convLadder.textSuccess};`,
      `--text-search-match: ${convLadder.textSearchMatch};`,
      `--text-on-find-match: ${convLadder.textOnFindMatch};`,
      `--text-on-selection: ${convLadder.textOnSelection};`,
      `--text-categorical-purple: ${convLadder.textCategoricalPurple};`,
      `--text-categorical-blue: ${convLadder.textCategoricalBlue};`,
      `--text-categorical-green: ${convLadder.textCategoricalGreen};`,
      `--text-categorical-amber: ${convLadder.textCategoricalAmber};`,
      `--text-mention: ${convLadder.textStandard};`,
      `--text-reaction-self-own: ${convLadder.textStandard};`,
      `--text-control-selected: ${convLadder.textStandard};`,
      `--text-chrome-subtle: ${convLadder.textSubtle};`,
      `--text-inverse: ${convLadder.textInverse};`,
      `--text-on-prominent: ${convLadder.textInverse};`,
      `--text-link: ${convLink};`,
      `--text-message-link: ${convLink};`,
      `--accent-link: ${convLink};`,
      `--accent-link-hover: ${convLadder.affordanceSubtleHover};`,
      `--affordance-link-hover: ${convLadder.affordanceSubtleHover};`,
      `--text-unread-divider: ${convUnreadDivider};`,
      `--icon-subtle: ${convLadder.textSubtle};`,
      `--scrollbar-thumb: ${convLadder.scrollbarThumb};`,
      `--scrollbar-thumb-quiet: ${convLadder.scrollbarThumbQuiet};`,
      `color: ${convLadder.textStandard};`,
    ];

    extraRules.push(
      `${conversationSurfaceSelectors(mode)} {\n  ${convVars.join("\n  ")}\n}`,
      `${conversationBackdropSelectors(mode)} {\n  background-color: ${convLadder.surfacePanel};\n}`,
      `${conversationThreadHeaderSelectors(mode)} {\n` +
        `  background-color: var(--bcc-chrome-surface-panel);\n` +
        `  color: var(--bcc-chrome-text-standard);\n` +
        `  --surface-panel: var(--bcc-chrome-surface-panel);\n` +
        `  --bg-panel: var(--bcc-chrome-bg-panel);\n` +
        `  --surface-base: var(--bcc-chrome-surface-base);\n` +
        `  --text-standard: var(--bcc-chrome-text-standard);\n` +
        `  --text-primary: var(--bcc-chrome-text-primary);\n` +
        `  --text-accent: var(--bcc-chrome-text-standard);\n` +
        `  --text-subtle: var(--bcc-chrome-text-subtle);\n` +
        `  --text-secondary: var(--bcc-chrome-text-secondary);\n` +
        `  --text-metadata: var(--bcc-chrome-text-metadata);\n` +
        `  --text-tertiary: var(--bcc-chrome-text-tertiary);\n` +
        `  --text-quiet-control: var(--bcc-chrome-text-quiet-control);\n` +
        `  --text-chrome-subtle: var(--bcc-chrome-text-chrome-subtle);\n` +
        `  --text-control-selected: var(--bcc-chrome-text-control-selected);\n` +
        `  --text-disabled: var(--bcc-chrome-text-disabled);\n` +
        `  --text-unavailable: var(--bcc-chrome-text-unavailable);\n` +
        `  --text-link: var(--bcc-chrome-text-link);\n` +
        `  --icon-subtle: var(--bcc-chrome-icon-subtle);\n` +
        `  --border-standard: var(--bcc-chrome-border-standard);\n` +
        `  --border-primary: var(--bcc-chrome-border-primary);\n` +
        `  --border-prominent: var(--bcc-chrome-border-prominent);\n` +
        `  --border-focus: var(--bcc-chrome-border-focus);\n` +
        `  --affordance-subtle: var(--bcc-chrome-affordance-subtle);\n` +
        `  --affordance-subtle-hover: var(--bcc-chrome-affordance-subtle-hover);\n` +
        `  --affordance-subtle-pressed: var(--bcc-chrome-affordance-subtle-pressed);\n` +
        `  --affordance-chrome: var(--bcc-chrome-affordance-chrome);\n` +
        `  --affordance-chrome-hover: var(--bcc-chrome-affordance-chrome-hover);\n` +
        `  --affordance-selected: var(--bcc-chrome-affordance-selected);\n` +
        `  --affordance-panel-hover: var(--bcc-chrome-affordance-panel-hover);\n` +
        `}`,
      `${conversationComposerSelectors(mode)} {\n` +
        `  --affordance-subtle: ${convLadder.isDarkSurface ? convLadder.affordanceFloatingControl : convLadder.affordanceSubtle};\n` +
        `  --affordance-subtle-hover: ${convLadder.isDarkSurface ? convLadder.affordanceFloatingControlHover : convLadder.affordanceSubtleHover};\n` +
        `  --affordance-subtle-pressed: ${convLadder.isDarkSurface ? convLadder.affordanceFloatingControlPressed : convLadder.affordanceSubtlePressed};\n` +
        `}`,
    );

    // When neither Accent nor Your messages is customized, keep stock "touch" (Chillin')
    // own-bubble text/links/metadata paired with Buzz's accent ramp instead of inheriting
    // opposite-polarity conversation text tokens.
    if (!palette.accent && !ownMessages) {
      extraRules.push(
        `${conversationSurfaceSelectors(mode, "touch")} {\n` +
          `  --text-metadata-own: var(--accent-11);\n` +
          `  --icon-subtle-own: var(--accent-11);\n` +
          `  --text-mention-own: var(--accent-12);\n` +
          `  --text-message-link-own: var(--accent-12);\n` +
          `  --affordance-mention-own: var(--accent-overlay);\n` +
          `  --affordance-mention-own-hover: var(--accent-overlay-hover);\n` +
          `  --affordance-reaction-own: var(--accent-overlay);\n` +
          `  --surface-text-selection-own: var(--accent-12);\n` +
          `  --text-on-selection-own: var(--accent-4);\n` +
          `}`,
      );
    }
  }

  const parts: string[] = [];
  if (vars.length > 0) {
    parts.push(`${modeSelectors(mode)} {\n  ${vars.join("\n  ")}\n}`);
  }
  parts.push(...extraRules);
  return parts.join("\n\n");
}

/** Builds the complete live CSS override string for Light + Dark modes. */
export function buildThemeStylesheet(
  config: CustomColorsConfig,
  hostAccents?: Partial<Record<ColorMode, string>>,
): string {
  const blocks = [
    buildModeCss("light", config.light, hostAccents?.light),
    buildModeCss("dark", config.dark, hostAccents?.dark),
  ].filter(Boolean);
  return blocks.join("\n\n");
}

/** Scoped CSS for the Custom Colors settings UI and color picker popover. */
export const PLUGIN_UI_CSS = `
.bcc-root {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  color: var(--text-standard, #0f0f0f);
  font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif);
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
  container-type: inline-size;
}
.bcc-root *, .bcc-root *::before, .bcc-root *::after,
.bcc-popover, .bcc-popover * {
  box-sizing: border-box;
}
.bcc-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
.bcc-header-title-wrap {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.5rem 0.75rem;
  min-width: 0;
}
.bcc-title {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
  line-height: 1.3;
  color: var(--text-standard, #0f0f0f);
}
.bcc-subtitle {
  margin: 0;
  font-size: 0.875rem;
  color: var(--text-subtle, #525252);
}
.bcc-mode-switch {
  display: inline-flex;
  align-items: center;
  padding: 0.1875rem;
  border-radius: 9999px;
  background: var(--affordance-subtle, #f1f1f2);
  border: 1px solid var(--border-standard, #e8e8e8);
  gap: 0.125rem;
}
.bcc-mode-btn {
  min-height: max(2rem, 32px);
  min-width: max(3.75rem, 48px);
  padding: 0.25rem 0.875rem;
  border-radius: 9999px;
  border: none;
  background: transparent;
  color: var(--text-subtle, #525252);
  font: inherit;
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
}
.bcc-mode-btn[aria-checked="true"] {
  background: var(--surface-panel, #ffffff);
  color: var(--text-standard, #0f0f0f);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
}
.bcc-mode-btn:focus-visible,
.bcc-swatch:focus-visible,
.bcc-pill-btn:focus-visible,
.bcc-row-picker-btn:focus-visible,
.bcc-text-btn:focus-visible,
.bcc-fix-btn:focus-visible,
.bcc-undo-btn:focus-visible,
.bcc-icon-btn:focus-visible,
.bcc-hex-input:focus-visible,
.bcc-paste-input:focus-visible,
.bcc-shade-area:focus-visible,
.bcc-hue-track:focus-visible {
  outline: 2px solid var(--border-focus, #000000);
  outline-offset: 2px;
}
.bcc-card {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(15rem, 0.95fr);
  border: 1px solid var(--border-standard, #e8e8e8);
  border-radius: 1rem;
  background: var(--surface-panel, #ffffff);
  overflow: visible;
  min-width: 0;
}
@container (max-width: 40rem) {
  .bcc-card {
    grid-template-columns: minmax(0, 1fr);
  }
  .bcc-preview-col {
    order: -1;
    border-left: none !important;
    border-bottom: 1px solid var(--border-standard, #e8e8e8);
  }
}
@media (max-width: 720px) {
  .bcc-card {
    grid-template-columns: minmax(0, 1fr);
  }
  .bcc-preview-col {
    order: -1;
    border-left: none !important;
    border-bottom: 1px solid var(--border-standard, #e8e8e8);
  }
}
.bcc-controls-col {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.bcc-section {
  padding: 1.125rem 1.25rem;
  border-bottom: 1px solid var(--border-standard, #e8e8e8);
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
}
.bcc-section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 0.75rem;
}
.bcc-section-label {
  font-size: 0.9375rem;
  font-weight: 600;
  margin: 0;
  color: var(--text-standard, #0f0f0f);
}
.bcc-section-hint {
  font-size: 0.8125rem;
  margin: 0.125rem 0 0;
  color: var(--text-subtle, #525252);
}
.bcc-swatch-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.625rem;
}
.bcc-swatch {
  position: relative;
  width: 2.125rem;
  height: 2.125rem;
  min-width: 32px;
  min-height: 32px;
  padding: 0;
  border-radius: 9999px;
  border: 1px solid rgba(128, 128, 128, 0.35);
  background: transparent;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.bcc-swatch-inner {
  width: 100%;
  height: 100%;
  border-radius: 9999px;
  display: block;
}
.bcc-swatch[aria-checked="true"] {
  border: 2.5px solid var(--text-standard, #0f0f0f);
  padding: 2px;
}
.bcc-swatch-plus {
  border: 1.5px dashed var(--text-subtle, #525252);
  color: var(--text-standard, #0f0f0f);
  background: transparent;
  font-size: 1.25rem;
  line-height: 1;
}
.bcc-pill-btn {
  min-height: max(2.125rem, 32px);
  min-width: 32px;
  padding: 0.375rem 0.875rem;
  border-radius: 9999px;
  border: 1px solid var(--border-prominent, #b3b3b3);
  background: var(--surface-panel, #ffffff);
  color: var(--text-standard, #0f0f0f);
  font: inherit;
  font-size: 0.8125rem;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}
.bcc-pill-btn:hover {
  background: var(--affordance-subtle-hover, #f1f1f2);
}
.bcc-highlights-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin-top: 0.25rem;
}
.bcc-highlight-item {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.bcc-highlight-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 0.75rem;
  min-height: max(2.25rem, 32px);
}
.bcc-highlight-name {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--text-standard, #0f0f0f);
  min-width: 0;
}
.bcc-num-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.25rem;
  height: 1.25rem;
  border-radius: 9999px;
  background: #141414;
  color: #ffffff;
  font-size: 0.75rem;
  font-weight: 700;
  flex-shrink: 0;
  border: 1.5px solid #ffffff;
}
.bcc-row-picker-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: max(2.125rem, 32px);
  min-width: max(7.5rem, 96px);
  padding: 0.25rem 0.625rem;
  border-radius: 9999px;
  border: 1px solid var(--border-standard, #d4d4d4);
  background: var(--surface-panel, #ffffff);
  color: var(--text-standard, #0f0f0f);
  font: inherit;
  font-size: 0.8125rem;
  font-weight: 500;
  cursor: pointer;
  justify-content: space-between;
}
.bcc-row-picker-btn:hover {
  background: var(--affordance-subtle, #f5f5f6);
}
.bcc-row-picker-left {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}
.bcc-row-dot {
  width: 1.125rem;
  height: 1.125rem;
  border-radius: 9999px;
  border: 1px solid rgba(128, 128, 128, 0.35);
  flex-shrink: 0;
}
.bcc-warning-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 0.75rem;
  padding: 0.625rem 0.75rem;
  border-radius: 0.625rem;
  background: #fdf2d6;
  color: #2c1e00;
  border: 1px solid #e7c97a;
  font-size: 0.8125rem;
}
.bcc-fix-btn {
  min-height: max(2rem, 32px);
  min-width: 32px;
  padding: 0.25rem 0.75rem;
  border-radius: 9999px;
  border: 1px solid #8a6d1f;
  background: #ffffff;
  color: #141414;
  font: inherit;
  font-size: 0.8125rem;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}
.bcc-fix-btn:hover {
  background: #f5f5f5;
}
.bcc-footer {
  padding: 0.875rem 1.25rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
}
.bcc-footer-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.75rem;
}
.bcc-text-btn {
  min-height: max(2rem, 32px);
  min-width: 32px;
  padding: 0.25rem 0.5rem;
  border: none;
  border-radius: 0.375rem;
  background: transparent;
  color: var(--text-standard, #0f0f0f);
  font: inherit;
  font-size: 0.8125rem;
  font-weight: 600;
  cursor: pointer;
}
.bcc-text-btn:hover:not(:disabled) {
  text-decoration: underline;
}
.bcc-text-btn:disabled {
  color: var(--text-disabled, #959595);
  cursor: default;
}
.bcc-paste-box {
  padding: 0 1.25rem 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.bcc-paste-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
}
.bcc-paste-input {
  flex: 1 1 12rem;
  min-width: 0;
  min-height: max(2.125rem, 32px);
  padding: 0.375rem 0.625rem;
  border-radius: 0.5rem;
  border: 1px solid var(--border-prominent, #b3b3b3);
  background: var(--surface-panel, #ffffff);
  color: var(--text-standard, #0f0f0f);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.8125rem;
}
.bcc-status-row {
  padding: 0 1.25rem 0.875rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.75rem;
}
.bcc-status-msg {
  font-size: 0.8125rem;
  color: var(--text-subtle, #525252);
  margin: 0;
}
.bcc-status-error {
  color: var(--text-danger, #a9252c);
  font-weight: 500;
}
.bcc-undo-btn {
  min-height: max(2rem, 32px);
  min-width: 32px;
  padding: 0.25rem 0.625rem;
  border-radius: 9999px;
  border: 1px solid var(--border-prominent, #b3b3b3);
  background: var(--surface-panel, #ffffff);
  color: var(--text-standard, #0f0f0f);
  font: inherit;
  font-size: 0.8125rem;
  font-weight: 600;
  cursor: pointer;
}
.bcc-undo-btn:hover {
  background: var(--affordance-subtle-hover, #f1f1f2);
}
.bcc-preview-col {
  padding: 1.125rem 1.25rem;
  border-left: 1px solid var(--border-standard, #e8e8e8);
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
}
.bcc-preview-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--text-subtle, #525252);
}
.bcc-preview-window {
  display: grid;
  grid-template-columns: minmax(5.25rem, 0.72fr) minmax(0, 1.38fr);
  gap: 0.5rem;
  padding: 0.625rem;
  border-radius: 0.75rem;
  border: 1px solid rgba(128, 128, 128, 0.25);
  min-height: 14.5rem;
  font-size: 0.75rem;
  overflow: hidden;
  container-type: inline-size;
}
@container (max-width: 17rem) {
  .bcc-preview-window {
    grid-template-columns: minmax(0, 1fr);
  }
}
.bcc-preview-sidebar {
  display: flex;
  flex-direction: column;
  gap: 0.3125rem;
  padding: 0.25rem 0.125rem;
  min-width: 0;
}
.bcc-preview-channel-hdr {
  font-size: 0.6875rem;
  font-weight: 600;
  opacity: 0.78;
  padding: 0 0.4rem 0.15rem;
}
.bcc-preview-row {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.25rem;
  padding: 0.3125rem 0.5rem;
  border-radius: 9999px;
  font-weight: 500;
  min-width: 0;
}
.bcc-preview-unread-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.125rem;
  height: 1.125rem;
  padding: 0 0.3rem;
  border-radius: 9999px;
  font-size: 0.6875rem;
  font-weight: 700;
  flex-shrink: 0;
}
.bcc-preview-chat {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.5rem;
  border-radius: 0.625rem;
  min-width: 0;
}
.bcc-preview-messages {
  display: flex;
  flex-direction: column;
  gap: 0.4375rem;
}
.bcc-preview-bubble {
  position: relative;
  padding: 0.375rem 0.625rem;
  border-radius: 0.75rem;
  line-height: 1.35;
  max-width: 92%;
  word-break: break-word;
}
.bcc-preview-bubble-own {
  align-self: flex-end;
}
.bcc-preview-bubble-received {
  align-self: flex-start;
}
.bcc-preview-composer {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.375rem;
  padding: 0.25rem 0.25rem 0.25rem 0.625rem;
  border-radius: 9999px;
}
.bcc-preview-send {
  width: 1.375rem;
  height: 1.375rem;
  border-radius: 9999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 0.75rem;
  flex-shrink: 0;
}
.bcc-preview-callout {
  position: absolute;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.125rem;
  height: 1.125rem;
  border-radius: 9999px;
  background: #141414;
  color: #ffffff;
  font-size: 0.6875rem;
  font-weight: 700;
  border: 1.5px solid #ffffff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.28);
  pointer-events: none;
  z-index: 2;
}
.bcc-preview-caption {
  margin: 0;
  font-size: 0.75rem;
  line-height: 1.45;
  color: var(--text-subtle, #525252);
}

/* Popover color picker (Screen 2) */
.bcc-popover {
  position: fixed;
  z-index: 1200;
  width: min(18rem, calc(100vw - 1.5rem));
  max-height: calc(100vh - 1.5rem);
  overflow-y: auto;
  padding: 0.875rem;
  border-radius: 1rem;
  border: 1px solid var(--border-standard, #e0e0e0);
  background: var(--surface-popover, #ffffff);
  color: var(--text-standard, #0f0f0f);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.18), 0 2px 6px rgba(0, 0, 0, 0.08);
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif);
}
.bcc-shade-area {
  position: relative;
  width: 100%;
  height: 9.25rem;
  border-radius: 0.625rem;
  cursor: crosshair;
  touch-action: none;
  user-select: none;
  overflow: hidden;
  border: 1px solid rgba(128, 128, 128, 0.25);
}
.bcc-shade-thumb {
  position: absolute;
  width: 1rem;
  height: 1rem;
  border-radius: 9999px;
  border: 2px solid #ffffff;
  box-shadow: 0 0 0 1.5px rgba(0, 0, 0, 0.55), 0 1px 4px rgba(0, 0, 0, 0.35);
  transform: translate(-50%, -50%);
  pointer-events: none;
}
.bcc-hue-track {
  position: relative;
  width: 100%;
  height: 0.875rem;
  border-radius: 9999px;
  background: linear-gradient(
    to right,
    #ff0000 0%,
    #ffff00 17%,
    #00ff00 33%,
    #00ffff 50%,
    #0000ff 67%,
    #ff00ff 83%,
    #ff0000 100%
  );
  cursor: ew-resize;
  touch-action: none;
  user-select: none;
}
.bcc-hue-thumb {
  position: absolute;
  top: 50%;
  width: 1.125rem;
  height: 1.125rem;
  border-radius: 9999px;
  border: 2px solid #ffffff;
  box-shadow: 0 0 0 1.5px rgba(0, 0, 0, 0.5), 0 1px 4px rgba(0, 0, 0, 0.3);
  transform: translate(-50%, -50%);
  pointer-events: none;
}
.bcc-hex-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.bcc-hex-field {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.25rem 0.625rem;
  min-height: max(2.25rem, 32px);
  border-radius: 0.625rem;
  border: 1px solid var(--border-prominent, #b3b3b3);
  background: var(--surface-panel, #ffffff);
}
.bcc-hex-chip {
  width: 1.125rem;
  height: 1.125rem;
  border-radius: 0.25rem;
  border: 1px solid rgba(128, 128, 128, 0.35);
  flex-shrink: 0;
}
.bcc-hex-input {
  width: 100%;
  min-width: 0;
  border: none;
  background: transparent;
  color: var(--text-standard, #0f0f0f);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.875rem;
  outline: none;
}
.bcc-icon-btn {
  position: relative;
  width: 2.25rem;
  height: 2.25rem;
  min-width: 32px;
  min-height: 32px;
  border-radius: 0.625rem;
  border: 1px solid var(--border-prominent, #b3b3b3);
  background: var(--surface-panel, #ffffff);
  color: var(--text-standard, #0f0f0f);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  overflow: hidden;
}
.bcc-icon-btn:hover {
  background: var(--affordance-subtle-hover, #f1f1f2);
}
.bcc-native-color-input {
  position: absolute;
  inset: 0;
  opacity: 0;
  width: 100%;
  height: 100%;
  cursor: pointer;
}
.bcc-hex-error {
  margin: -0.375rem 0 0;
  font-size: 0.75rem;
  color: var(--text-danger, #a9252c);
}
.bcc-recent-wrap {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}
.bcc-recent-label {
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--text-subtle, #525252);
}
.bcc-recent-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
}
.bcc-recent-swatch {
  width: 2rem;
  height: 2rem;
  min-width: 32px;
  min-height: 32px;
  border-radius: 9999px;
  border: 1px solid rgba(128, 128, 128, 0.35);
  cursor: pointer;
  padding: 0;
}
.bcc-popover-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding-top: 0.5rem;
  border-top: 1px solid var(--border-standard, #e8e8e8);
  font-size: 0.75rem;
}
.bcc-contrast-line {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  color: var(--text-standard, #0f0f0f);
  min-width: 0;
}
.bcc-popover-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
.bcc-fallback-toast {
  position: fixed;
  left: 50%;
  bottom: 1.25rem;
  transform: translateX(-50%);
  z-index: 1400;
  display: inline-flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0.875rem;
  border-radius: 9999px;
  border: 1px solid var(--border-prominent, #b3b3b3);
  background: var(--surface-popover, #1a1a1a);
  color: var(--text-standard, #ffffff);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.24);
  font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif);
  font-size: 0.8125rem;
  font-weight: 500;
}
.bcc-fallback-toast-btn {
  min-height: 32px;
  min-width: 32px;
  padding: 0.25rem 0.625rem;
  border-radius: 9999px;
  border: 1px solid currentColor;
  background: transparent;
  color: inherit;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.bcc-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
`;

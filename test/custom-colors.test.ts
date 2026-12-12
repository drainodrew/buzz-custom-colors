import assert from "node:assert/strict";
import test from "node:test";
import {
  bestInk,
  contrastRatio,
  generateAccentRamp,
  generateBackgroundLadder,
  hexToHsv,
  hexToOklch,
  hsvToHex,
  oklchToHex,
  parseHex,
  suggestClearerShade,
  type ColorMode,
} from "../src/color.ts";
import {
  createCustomColorsStore,
  createDefaultConfig,
  getAccentCheckSurfaces,
  getHighlightCheckSurfaces,
  isAnyCustomized,
  parseCopiedColors,
  resolveModePreview,
  serializeColorsForCopy,
  STORAGE_KEY,
  type StorageLike,
} from "../src/state.ts";
import {
  buildThemeStylesheet,
  PLUGIN_UI_CSS,
  THEME_STYLE_ID,
  UI_STYLE_ID,
} from "../src/stylesheet.ts";
import { BACKGROUND_PRESETS, HIGHLIGHTS, HIGHLIGHT_KEYS } from "../src/tokens.ts";

function createMemoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
  };
}

// AC #2: 3-digit and 6-digit hex parsing with or without "#", rejecting invalid input cleanly.
test("AC2: parseHex accepts 3- and 6-digit hex with or without # and rejects malformed input", () => {
  assert.deepEqual(parseHex("#f0a"), { ok: true, hex: "#FF00AA" });
  assert.deepEqual(parseHex("abc"), { ok: true, hex: "#AABBCC" });
  assert.deepEqual(parseHex("  #1475e1  "), { ok: true, hex: "#1475E1" });
  assert.deepEqual(parseHex("FEFAEC"), { ok: true, hex: "#FEFAEC" });

  for (const bad of ["", "   ", "#12", "#1234", "#12345", "#1234567", "#GGGGGG", "blue", "#12Z"]) {
    const res = parseHex(bad);
    assert.equal(res.ok, false, `Expected "${bad}" to be rejected`);
    if (!res.ok) {
      assert.ok(res.error.length > 5, `Expected clear error message for "${bad}"`);
    }
  }
});

// Round-trip HSV and OKLCH conversions stay accurate.
test("HSV and OKLCH conversions round-trip cleanly", () => {
  const samples = ["#FEFAEC", "#4A3728", "#96D8E8", "#1475E1", "#DF1E85", "#000000", "#FFFFFF"];
  for (const hex of samples) {
    const hsv = hexToHsv(hex);
    assert.equal(hsvToHex(hsv), hex);

    const oklch = hexToOklch(hex);
    const back = oklchToHex(oklch);
    // Allow 1-channel rounding tolerance for OKLCH float conversion
    const r1 = Number.parseInt(hex.slice(1, 3), 16);
    const g1 = Number.parseInt(hex.slice(3, 5), 16);
    const b1 = Number.parseInt(hex.slice(5, 7), 16);
    const r2 = Number.parseInt(back.slice(1, 3), 16);
    const g2 = Number.parseInt(back.slice(3, 5), 16);
    const b2 = Number.parseInt(back.slice(5, 7), 16);
    assert.ok(
      Math.abs(r1 - r2) <= 2 && Math.abs(g1 - g2) <= 2 && Math.abs(b1 - b2) <= 2,
      `OKLCH round-trip drifted for ${hex} -> ${back}`,
    );
  }
});

// AC #3: Body text on EVERY surface the control can recolor measures >= 4.5:1 across Light and Dark.
test("AC3: body text measures >= 4.5:1 across every recolored surface for all color grid samples in Light and Dark", () => {
  // Cover full RGB cube grid (7x7x7 = 343 colors) plus notorious mid-tone worst cases (#767676, #808080, #FF0000, #FFFF00, #00FF00, etc.)
  const levels = [0, 42, 85, 118, 128, 170, 212, 255];
  const colors: string[] = [
    "#757575",
    "#767676",
    "#777777",
    "#FEFAEC",
    "#4A3728",
    "#96D8E8",
    "#241C16",
    "#F5C518",
    "#BEDA36",
  ];
  for (const r of levels) {
    for (const g of levels) {
      for (const b of levels) {
        colors.push(
          `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`.toUpperCase(),
        );
      }
    }
  }

  for (const mode of ["light", "dark"] as const) {
    for (const hex of colors) {
      const ladder = generateBackgroundLadder(hex, mode);
      const surfaces = [
        ["bgApp", ladder.bgApp],
        ["surfaceBase", ladder.surfaceBase],
        ["surfacePanel", ladder.surfacePanel],
        ["surfaceComposer", ladder.surfaceComposer],
        ["surfacePopover", ladder.surfacePopover],
        ["surfaceInset", ladder.surfaceInset],
        ["surfaceInsetSubtle", ladder.surfaceInsetSubtle],
        ["surfaceSheetCard", ladder.surfaceSheetCard],
        ["surfaceMessage", ladder.surfaceMessage],
        ["surfaceMessageHover", ladder.surfaceMessageHover],
        ["surfaceMessageRaised", ladder.surfaceMessageRaised],
        ["affordanceSubtle", ladder.affordanceSubtle],
        ["affordanceSelected", ladder.affordanceSelected],
      ] as const;

      for (const [name, surface] of surfaces) {
        const standardRatio = contrastRatio(ladder.textStandard, surface);
        assert.ok(
          standardRatio >= 4.5,
          `${mode} bg=${hex} ${name}=${surface}: textStandard=${ladder.textStandard} contrast ${standardRatio.toFixed(2)} < 4.5`,
        );
        const subtleRatio = contrastRatio(ladder.textSubtle, surface);
        assert.ok(
          subtleRatio >= 4.5,
          `${mode} bg=${hex} ${name}=${surface}: textSubtle=${ladder.textSubtle} contrast ${subtleRatio.toFixed(2)} < 4.5`,
        );
        const metaRatio = contrastRatio(ladder.textMetadata, surface);
        assert.ok(
          metaRatio >= 4.5,
          `${mode} bg=${hex} ${name}=${surface}: textMetadata=${ladder.textMetadata} contrast ${metaRatio.toFixed(2)} < 4.5`,
        );
      }

      // Also check accent ramp ink contrast >= 4.5:1 on step 9 and step 11/12 on steps 1 & 4.
      const ramp = generateAccentRamp(hex, mode, ladder.surfacePanel);
      assert.ok(
        contrastRatio(ramp.ink, ramp.steps[8]) >= 4.5,
        `${mode} accent=${hex}: ink contrast < 4.5`,
      );
      assert.ok(
        contrastRatio(ramp.link, ladder.surfacePanel) >= 4.5,
        `${mode} accent=${hex}: link contrast on panel < 4.5`,
      );
    }
  }
});

// AC #4: Highlight under 3:1 triggers warning with working clearer-shade fix; choice is never silently changed.
test("AC4: low-contrast highlight shows warning with working one-press fix without mutating user choice", () => {
  // Exact scenario from Reachy's Screen 4: dark background #241C16 + selected row #4A3728 (~1.5:1)
  const config = createDefaultConfig();
  config.dark.background = "#241C16";
  config.dark.accent = "#96D8E8";
  config.dark.highlights.selectedRow = "#4A3728";

  const preview = resolveModePreview(config.dark, "dark");
  // User's choice is preserved verbatim (never blocked or silently changed).
  assert.equal(preview.selectedRowFill, "#4A3728");

  const warning = preview.warnings.selectedRow;
  assert.ok(warning, "Expected low-contrast warning for #4A3728 on #241C16");
  assert.ok(warning.ratio >= 1.4 && warning.ratio <= 1.7, `Unexpected ratio ${warning.ratio}`);
  assert.ok(
    contrastRatio(warning.suggestedHex, "#241C16") >= 3.0,
    `Suggested fix ${warning.suggestedHex} did not clear 3:1`,
  );

  // Applying the one-press fix clears the warning.
  config.dark.highlights.selectedRow = warning.suggestedHex;
  const fixedPreview = resolveModePreview(config.dark, "dark");
  assert.equal(fixedPreview.warnings.selectedRow, undefined);

  // Also test suggestClearerShade on both light and dark extremes.
  for (const [hl, bg, target] of [
    ["#F5F5F5", "#FFFFFF", 3.5],
    ["#181818", "#101010", 3.5],
    ["#808080", "#7A7A7A", 3.5],
    ["#E8D5C4", "#FEFAEC", 4.6],
  ] as const) {
    const fixed = suggestClearerShade(hl, bg, target);
    assert.ok(
      contrastRatio(fixed, bg) >= target - 0.05,
      `suggestClearerShade(${hl}, ${bg}, ${target}) -> ${fixed} got ${contrastRatio(fixed, bg)}`,
    );
  }
});

// AC #1 & #5: Persistence across restarts, immediate CSS emission, and one-press Reset.
test("AC1 & AC5: store persists across restarts and Reset restores stock colors cleanly", () => {
  const storage = createMemoryStorage();
  const store1 = createCustomColorsStore(storage);
  assert.equal(isAnyCustomized(store1.snapshot()), false);
  assert.equal(buildThemeStylesheet(store1.snapshot()), "");

  store1.setBackground("light", "#FEFAEC", true);
  store1.setAccent("light", "#4A3728", true);
  store1.setHighlight("light", "ownMessages", "#96D8E8", true);
  store1.setBackground("dark", "#241C16", true);

  // Verify persisted in storage
  assert.ok(storage.data.has(STORAGE_KEY));

  // Simulate app restart with a fresh store reading the same storage
  const store2 = createCustomColorsStore(storage);
  assert.equal(store2.snapshot().light.background, "#FEFAEC");
  assert.equal(store2.snapshot().light.accent, "#4A3728");
  assert.equal(store2.snapshot().light.highlights.ownMessages, "#96D8E8");
  assert.equal(store2.snapshot().dark.background, "#241C16");

  const css = buildThemeStylesheet(store2.snapshot());
  assert.match(css, /--bg-app:\s*#FEFAEC;/);
  assert.match(css, /--surface-message-own:\s*#96D8E8;/);
  assert.match(css, /--bg-app:\s*#241C16;/);
  assert.match(css, /--text-standard:\s*#000000;/);
  assert.match(css, /--text-standard:\s*#FFFFFF;/);

  // Reset restores stock colors and emits empty stylesheet
  store2.resetAll();
  assert.equal(isAnyCustomized(store2.snapshot()), false);
  assert.equal(buildThemeStylesheet(store2.snapshot()), "");
});

// AC #8: Copy colors -> Paste colors round-trip + malformed paste rejected cleanly.
test("AC8: Copy/Paste reproduces identical palette and rejects malformed pastes without mutating state", () => {
  const storage = createMemoryStorage();
  const source = createCustomColorsStore(storage);
  source.setBackground("light", "#FEFAEC");
  source.setAccent("light", "#4A3728");
  source.setHighlight("light", "selectedRow", "#4A3728");
  source.setHighlight("light", "ownMessages", "#96D8E8");
  source.setHighlight("light", "sendButton", "#1475E1");
  source.setHighlight("light", "links", "#02468E");
  source.setHighlight("light", "unreadBadges", "#DF1E85");
  source.setBackground("dark", "#241C16");
  source.setAccent("dark", "#96D8E8");

  const copied = serializeColorsForCopy(source.snapshot());
  const parsed = parseCopiedColors(copied);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.deepEqual(parsed.config.light, source.snapshot().light);
    assert.deepEqual(parsed.config.dark, source.snapshot().dark);
  }

  for (const malformed of [
    "",
    "not json at all",
    "{}",
    JSON.stringify({ buzzColors: 2, light: {} }),
    JSON.stringify({ buzzColors: 1, light: { bg: "not-a-hex" } }),
    JSON.stringify({ buzzColors: 1, light: { unknownKey: "#fff" } }),
    JSON.stringify({ buzzColors: 1, dark: { highlights: { bogus: "#fff" } } }),
  ]) {
    const res = parseCopiedColors(malformed);
    assert.equal(res.ok, false, `Expected malformed paste to fail: ${malformed}`);
  }
});

// AC #9 & F4: Plugin activation, Mac reset shortcut aliases, toast + Undo, fallback toast, and zero DOM residue on disable.
test("AC9 & F4: built plugin.js registers Settings card + Mac Reset shortcut with Undo toast and cleans up all DOM on disable", async () => {
  type FakeEl = {
    id: string;
    className: string;
    textContent: string;
    children: FakeEl[];
    attrs: Record<string, string>;
    listeners: Record<string, Array<() => void>>;
    parent?: FakeEl[];
    setAttribute: (k: string, v: string) => void;
    appendChild: (child: FakeEl) => FakeEl;
    addEventListener: (ev: string, fn: () => void) => void;
    remove: () => void;
  };

  const headChildren: FakeEl[] = [];
  const bodyChildren: FakeEl[] = [];
  const storage = createMemoryStorage();

  const makeEl = (): FakeEl => {
    const el: FakeEl = {
      id: "",
      className: "",
      textContent: "",
      children: [],
      attrs: {},
      listeners: {},
      setAttribute(k, v) {
        this.attrs[k] = v;
      },
      appendChild(child) {
        child.parent = this.children;
        this.children.push(child);
        return child;
      },
      addEventListener(ev, fn) {
        (this.listeners[ev] ??= []).push(fn);
      },
      remove() {
        const list = this.parent;
        if (!list) return;
        const idx = list.indexOf(this);
        if (idx >= 0) list.splice(idx, 1);
      },
    };
    return el;
  };

  const fakeDoc = {
    documentElement: {
      dataset: { colorMode: "light", accent: "cobalt" } as Record<string, string>,
      classList: { contains: () => false },
    },
    head: {
      appendChild(el: FakeEl) {
        el.parent = headChildren;
        headChildren.push(el);
        return el;
      },
    },
    body: {
      appendChild(el: FakeEl) {
        el.parent = bodyChildren;
        bodyChildren.push(el);
        return el;
      },
    },
    getElementById(id: string) {
      return [...headChildren, ...bodyChildren].find((c) => c.id === id) ?? null;
    },
    createElement(_tag: string) {
      return makeEl();
    },
  };

  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevDocument = (globalThis as Record<string, unknown>).document;
  (globalThis as Record<string, unknown>).window = { localStorage: storage };
  (globalThis as Record<string, unknown>).document = fakeDoc;

  try {
    const mod = await import("../plugin.js");
    assert.equal(typeof mod.apply, "function");
    assert.ok(Array.isArray(mod.inject));

    const cleanups: Array<() => void> = [];
    const registeredCards: Array<{ id: string; title: string; group?: string }> = [];
    const registeredShortcuts: Array<{
      id: string;
      binding: ReadonlyArray<{ key: string; mod?: boolean; shift?: boolean; alt?: boolean }>;
      allowInModal?: boolean;
      allowInEditable?: boolean;
      run: () => void;
    }> = [];
    const toasts: Array<{ message: string; action?: { label: string; onClick: () => void } }> = [];

    const fakeCtx = {
      react: {},
      reflect: {
        get: (name: string) =>
          name === "ui"
            ? {
                toast: (opts: { message: string; action?: { label: string; onClick: () => void } }) => {
                  toasts.push(opts);
                  return () => {};
                },
              }
            : undefined,
      },
      effect: (fn: () => void | (() => void)) => {
        const stop = fn();
        if (typeof stop === "function") cleanups.push(stop);
      },
      settingsCards: {
        register: (card: { id: string; title: string; group?: string }) => {
          registeredCards.push(card);
        },
      },
      shortcuts: {
        register: (shortcut: (typeof registeredShortcuts)[number]) => {
          registeredShortcuts.push(shortcut);
        },
      },
    };

    // Pre-seed a custom theme in storage to verify cold-start reapplication
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        light: {
          background: "#FEFAEC",
          accent: "#4A3728",
          highlights: {
            selectedRow: null,
            ownMessages: "#96D8E8",
            sendButton: null,
            links: null,
            unreadBadges: null,
          },
        },
        dark: {
          background: null,
          accent: null,
          highlights: {
            selectedRow: null,
            ownMessages: null,
            sendButton: null,
            links: null,
            unreadBadges: null,
          },
        },
        recent: [],
      }),
    );

    mod.apply(fakeCtx);

    assert.equal(registeredCards.length, 1);
    assert.equal(registeredCards[0].id, "custom-colors");
    assert.equal(registeredCards[0].group, "App");

    assert.equal(registeredShortcuts.length, 1);
    const resetShortcut = registeredShortcuts[0];
    assert.equal(resetShortcut.id, "reset-colors");
    assert.equal(resetShortcut.allowInModal, true);
    assert.equal(resetShortcut.allowInEditable, true);
    assert.ok(
      resetShortcut.binding.some((b) => b.key === "0" && b.mod && b.shift && !b.alt),
      "Expected Cmd/Ctrl+Shift+0 primary binding",
    );
    assert.ok(
      resetShortcut.binding.some((b) => b.key === ")" && b.mod && b.shift && !b.alt),
      "Expected Shift+0 ')' character alias for macOS/US keyboards",
    );
    assert.ok(
      resetShortcut.binding.some((b) => b.key === "‚" && b.mod && b.shift && b.alt),
      "Expected macOS Option+Shift+0 alias",
    );

    const themeStyle = fakeDoc.getElementById(THEME_STYLE_ID);
    const uiStyle = fakeDoc.getElementById(UI_STYLE_ID);
    assert.ok(themeStyle, "Theme stylesheet should be mounted");
    assert.ok(uiStyle, "UI stylesheet should be mounted");
    assert.match(themeStyle.textContent, /--bg-app:\s*#FEFAEC;/);

    // Trigger blind keyboard recovery shortcut -> clears theme stylesheet & emits Undo toast
    resetShortcut.run();
    assert.equal(themeStyle.textContent, "");
    assert.equal(toasts.length, 1);
    assert.match(toasts[0].message, /Restored Buzz default colors/i);
    assert.equal(toasts[0].action?.label, "Undo");

    // Pressing Undo restores the previous custom theme immediately
    toasts[0].action?.onClick();
    assert.match(themeStyle.textContent, /--bg-app:\s*#FEFAEC;/);

    // Disable / remove plugin -> all injected style tags removed cleanly
    for (const stop of cleanups) stop();
    assert.equal(fakeDoc.getElementById(THEME_STYLE_ID), null);
    assert.equal(fakeDoc.getElementById(UI_STYLE_ID), null);
    assert.equal(headChildren.length, 0);

    // Verify fallback toast mounts & cleans up cleanly when host ui.toast is absent
    const fallbackCleanups: Array<() => void> = [];
    const fallbackShortcuts: typeof registeredShortcuts = [];
    mod.apply({
      ...fakeCtx,
      reflect: { get: () => undefined },
      effect: (fn: () => void | (() => void)) => {
        const stop = fn();
        if (typeof stop === "function") fallbackCleanups.push(stop);
      },
      shortcuts: {
        register: (s: (typeof registeredShortcuts)[number]) => fallbackShortcuts.push(s),
      },
    });
    fallbackShortcuts[0].run();
    assert.equal(bodyChildren.length, 1, "Expected accessible fallback toast in document.body");
    assert.equal(bodyChildren[0].attrs.role, "status");
    for (const stop of fallbackCleanups) stop();
    assert.equal(bodyChildren.length, 0, "Expected fallback toast removed on plugin disable");
    assert.equal(headChildren.length, 0);
  } finally {
    if (prevWindow === undefined) delete (globalThis as Record<string, unknown>).window;
    else (globalThis as Record<string, unknown>).window = prevWindow;
    if (prevDocument === undefined) delete (globalThis as Record<string, unknown>).document;
    else (globalThis as Record<string, unknown>).document = prevDocument;
  }
});

// F1 & F3: Full 576-combination contrast sweep against Buzz stock Light/Dark + High/Touch baselines.
test("F1 & F3: every text and link token stays readable across 16 backgrounds x 9 accents x 2 modes x 2 Vibe levels", () => {
  const BUZZ_BASELINES: Record<string, Record<string, string>> = {
    "light:high": {
      "--bg-app": "#f1f1f2",
      "--surface-panel": "#ffffff",
      "--surface-message": "#f3f3f4",
      "--surface-composer": "#ffffff",
      "--surface-message-own": "#1475e1",
      "--surface-inverse": "#191919",
      "--affordance-prominent": "#000000",
      "--affordance-accent-prominent": "#1475e1",
      "--surface-sidebar-selected": "#1475e1",
      "--surface-corner-count": "#1475e1",
      "--surface-search-match": "#ffee9c",
      "--accent-4": "#dfecfe",
      "--accent-9": "#1475e1",
      "--accent-11": "#264975",
      "--accent-12": "#1e2f45",
      "--accent-ink": "#ffffff",
      "--accent-link": "#02468e",
      "--text-standard": "#0f0f0f",
      "--text-subtle": "#525252",
      "--text-metadata": "#5f5f5f",
      "--text-quiet-control": "#808080",
      "--text-unavailable": "#959595",
      "--text-disabled": "#959595",
      "--text-danger": "#a9252c",
      "--text-call-leave": "#dc3e42",
      "--text-warning": "#4f3422",
      "--text-success": "#1e6a49",
      "--text-search-match": "#4f3422",
      "--text-message-link": "#02468e",
      "--text-link": "#0f0f0f",
      "--text-navigation": "#404040",
      "--text-message-own": "#ffffff",
      "--text-message-link-own": "#ffffff",
      "--text-metadata-own": "#ffffff",
      "--text-inverse": "#ffffff",
      "--text-on-prominent": "#ffffff",
      "--text-on-accent": "#ffffff",
      "--text-sidebar-selected": "#ffffff",
      "--text-corner-count": "#ffffff",
      "--text-categorical-purple": "#402060",
      "--text-categorical-blue": "#113264",
      "--text-categorical-green": "#193b2d",
      "--text-categorical-amber": "#4f3422",
    },
    "light:touch": {
      "--bg-app": "#f1f1f2",
      "--surface-panel": "#ffffff",
      "--surface-message": "#f3f3f4",
      "--surface-composer": "#ffffff",
      "--surface-message-own": "#dfecfe",
      "--surface-inverse": "#191919",
      "--affordance-prominent": "#000000",
      "--affordance-accent-prominent": "#1475e1",
      "--surface-sidebar-selected": "#1475e1",
      "--surface-corner-count": "#1475e1",
      "--surface-search-match": "#ffee9c",
      "--accent-4": "#dfecfe",
      "--accent-9": "#1475e1",
      "--accent-11": "#264975",
      "--accent-12": "#1e2f45",
      "--accent-ink": "#ffffff",
      "--accent-link": "#02468e",
      "--text-standard": "#0f0f0f",
      "--text-subtle": "#525252",
      "--text-metadata": "#5f5f5f",
      "--text-quiet-control": "#808080",
      "--text-unavailable": "#959595",
      "--text-disabled": "#959595",
      "--text-danger": "#a9252c",
      "--text-call-leave": "#dc3e42",
      "--text-warning": "#4f3422",
      "--text-success": "#1e6a49",
      "--text-search-match": "#4f3422",
      "--text-message-link": "#02468e",
      "--text-link": "#0f0f0f",
      "--text-navigation": "#404040",
      "--text-message-own": "#1e2f45",
      "--text-message-link-own": "#02468e",
      "--text-metadata-own": "#5f5f5f",
      "--text-inverse": "#ffffff",
      "--text-on-prominent": "#ffffff",
      "--text-on-accent": "#ffffff",
      "--text-sidebar-selected": "#ffffff",
      "--text-corner-count": "#ffffff",
      "--text-categorical-purple": "#402060",
      "--text-categorical-blue": "#113264",
      "--text-categorical-green": "#193b2d",
      "--text-categorical-amber": "#4f3422",
    },
    "dark:high": {
      "--bg-app": "#101010",
      "--surface-panel": "#1a1a1a",
      "--surface-message": "#292929",
      "--surface-composer": "#232323",
      "--surface-message-own": "#1475e1",
      "--surface-inverse": "#c7c7c7",
      "--affordance-prominent": "#ffffff",
      "--affordance-accent-prominent": "#1475e1",
      "--surface-sidebar-selected": "#1475e1",
      "--surface-corner-count": "#1475e1",
      "--surface-search-match": "#3f2700",
      "--accent-4": "#212c3a",
      "--accent-9": "#1475e1",
      "--accent-11": "#b1d1fa",
      "--accent-12": "#e8f2fe",
      "--accent-ink": "#ffffff",
      "--accent-link": "#afd1fe",
      "--text-standard": "#ffffff",
      "--text-subtle": "#c7c7c7",
      "--text-metadata": "#a4a4a4",
      "--text-quiet-control": "#808080",
      "--text-unavailable": "#595959",
      "--text-disabled": "#595959",
      "--text-danger": "#ffd1d9",
      "--text-call-leave": "#ec5d5e",
      "--text-warning": "#ffe7b3",
      "--text-success": "#b1f1cb",
      "--text-search-match": "#ffe7b3",
      "--text-message-link": "#afd1fe",
      "--text-link": "#ffffff",
      "--text-navigation": "#c7c7c7",
      "--text-message-own": "#ffffff",
      "--text-message-link-own": "#ffffff",
      "--text-metadata-own": "#ffffff",
      "--text-inverse": "#000000",
      "--text-on-prominent": "#000000",
      "--text-on-accent": "#ffffff",
      "--text-sidebar-selected": "#ffffff",
      "--text-corner-count": "#ffffff",
      "--text-categorical-purple": "#ecd9fa",
      "--text-categorical-blue": "#c2e6ff",
      "--text-categorical-green": "#b1f1cb",
      "--text-categorical-amber": "#ffe7b3",
    },
    "dark:touch": {
      "--bg-app": "#101010",
      "--surface-panel": "#1a1a1a",
      "--surface-message": "#292929",
      "--surface-composer": "#232323",
      "--surface-message-own": "#212c3a",
      "--surface-inverse": "#c7c7c7",
      "--affordance-prominent": "#ffffff",
      "--affordance-accent-prominent": "#1475e1",
      "--surface-sidebar-selected": "#1475e1",
      "--surface-corner-count": "#1475e1",
      "--surface-search-match": "#3f2700",
      "--accent-4": "#212c3a",
      "--accent-9": "#1475e1",
      "--accent-11": "#b1d1fa",
      "--accent-12": "#e8f2fe",
      "--accent-ink": "#ffffff",
      "--accent-link": "#afd1fe",
      "--text-standard": "#ffffff",
      "--text-subtle": "#c7c7c7",
      "--text-metadata": "#a4a4a4",
      "--text-quiet-control": "#808080",
      "--text-unavailable": "#595959",
      "--text-disabled": "#595959",
      "--text-danger": "#ffd1d9",
      "--text-call-leave": "#ec5d5e",
      "--text-warning": "#ffe7b3",
      "--text-success": "#b1f1cb",
      "--text-search-match": "#ffe7b3",
      "--text-message-link": "#afd1fe",
      "--text-link": "#ffffff",
      "--text-navigation": "#c7c7c7",
      "--text-message-own": "#e8f2fe",
      "--text-message-link-own": "#afd1fe",
      "--text-metadata-own": "#a4a4a4",
      "--text-inverse": "#000000",
      "--text-on-prominent": "#000000",
      "--text-on-accent": "#ffffff",
      "--text-sidebar-selected": "#ffffff",
      "--text-corner-count": "#ffffff",
      "--text-categorical-purple": "#ecd9fa",
      "--text-categorical-blue": "#c2e6ff",
      "--text-categorical-green": "#b1f1cb",
      "--text-categorical-amber": "#ffe7b3",
    },
  };

  function applyPluginCss(
    baseVars: Record<string, string>,
    css: string,
    mode: ColorMode,
    level: "high" | "touch",
  ): Record<string, string> {
    const out = { ...baseVars };
    const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
    const ruleRe = /([^{}]+)\{([^{}]+)\}/g;
    let match: RegExpExecArray | null;
    while ((match = ruleRe.exec(clean)) !== null) {
      const selectors = match[1].split(",").map((s) => s.trim());
      const matches = selectors.some((sel) => {
        if (sel.includes(" ")) return false;
        if (!sel.includes(`[data-color-mode="${mode}"]`)) return false;
        const levelMatch = sel.match(/\[data-color-level="([^"]+)"\]/);
        if (levelMatch && levelMatch[1] !== level) return false;
        return true;
      });
      if (!matches) continue;
      for (const decl of match[2].split(";")) {
        const colon = decl.indexOf(":");
        if (colon === -1) continue;
        const k = decl.slice(0, colon).trim();
        const v = decl.slice(colon + 1).trim();
        if (k.startsWith("--")) out[k] = v;
      }
    }
    const resolved: Record<string, string> = {};
    const resolve = (k: string, depth = 0): string => {
      if (depth > 10) return out[k] ?? "";
      const v = out[k] ?? "";
      const vm = v.match(/^var\((--[a-zA-Z0-9_-]+)\)$/);
      return vm ? resolve(vm[1], depth + 1) : v;
    };
    for (const k of Object.keys(out)) resolved[k] = resolve(k);
    return resolved;
  }

  const bgs: Array<string | null> = [
    null, "#808080", "#777777", "#6A6A6A", "#4A3728", "#241C16", "#000000", "#FF0000",
    "#00AA00", "#1475E1", "#7A6245", "#FEFAEC", "#FAF3DF", "#96D8E8", "#FFFFFF", "#F5C518",
  ];
  const acs: Array<string | null> = [
    null, "#96D8E8", "#F5C518", "#FFFFFF", "#808080", "#FEFAEC", "#FF0000", "#4A3728", "#000000",
  ];
  const textTokens = [
    "--text-standard",
    "--text-subtle",
    "--text-metadata",
    "--text-quiet-control",
    "--text-unavailable",
    "--text-disabled",
    "--text-danger",
    "--text-call-leave",
    "--text-warning",
    "--text-success",
    "--text-search-match",
    "--text-message-link",
    "--text-link",
    "--text-navigation",
    "--text-categorical-purple",
    "--text-categorical-blue",
    "--text-categorical-green",
    "--text-categorical-amber",
  ];
  const surfaceTokens = ["--bg-app", "--surface-panel", "--surface-message", "--surface-composer"];
  const pairedTokens: ReadonlyArray<readonly [string, string]> = [
    ["--text-message-own", "--surface-message-own"],
    ["--text-message-link-own", "--surface-message-own"],
    ["--text-metadata-own", "--surface-message-own"],
    ["--text-inverse", "--surface-inverse"],
    ["--text-on-prominent", "--affordance-prominent"],
    ["--text-on-accent", "--affordance-accent-prominent"],
    ["--text-sidebar-selected", "--surface-sidebar-selected"],
    ["--text-corner-count", "--surface-corner-count"],
    ["--text-search-match", "--surface-search-match"],
  ];

  for (const mode of ["light", "dark"] as const) {
    for (const level of ["high", "touch"] as const) {
      const base = BUZZ_BASELINES[`${mode}:${level}`];
      for (const bg of bgs) {
        for (const ac of acs) {
          if (!bg && !ac) continue;
          const cfg = createDefaultConfig();
          cfg[mode].background = bg;
          cfg[mode].accent = ac;
          const css = buildThemeStylesheet(cfg);
          const vars = applyPluginCss(base, css, mode, level);

          const assertPair = (fgTok: string, bgTok: string) => {
            const fg = vars[fgTok];
            const bgc = vars[bgTok];
            if (!fg?.startsWith("#") || !bgc?.startsWith("#")) return;
            const ratio = contrastRatio(fg, bgc);
            const baseRatio = contrastRatio(base[fgTok], base[bgTok]);
            const threshold = Math.min(4.5, baseRatio - 0.01);
            assert.ok(
              ratio >= threshold,
              `${mode}/${level} bg=${bg} ac=${ac} ${fgTok}(${fg}) on ${bgTok}(${bgc}) = ${ratio.toFixed(2)} < ${threshold.toFixed(2)}`,
            );
          };

          for (const fgTok of textTokens) {
            for (const bgTok of surfaceTokens) {
              assertPair(fgTok, bgTok);
            }
          }
          for (const [fgTok, bgTok] of pairedTokens) {
            assertPair(fgTok, bgTok);
          }

          // Preview linkColor must match emitted --text-message-link exactly
          const preview = resolveModePreview(cfg[mode], mode);
          assert.equal(
            preview.linkColor.toUpperCase(),
            vars["--text-message-link"].toUpperCase(),
            `${mode} bg=${bg} ac=${ac}: preview linkColor must match --text-message-link`,
          );
        }
      }
    }
  }
});

// F2: Accent low-contrast warning fires even with Highlights collapsed and one-press fix clears it.
test("F2: Accent row warns on low-contrast accent against background and one-press fix clears all following warnings", () => {
  const cases: Array<{ mode: ColorMode; bg: string | null; accent: string }> = [
    { mode: "light", bg: null, accent: "#96D8E8" },
    { mode: "light", bg: "#FEFAEC", accent: "#F5C518" },
    { mode: "dark", bg: "#241C16", accent: "#2A211A" },
    { mode: "dark", bg: null, accent: "#181818" },
  ];
  for (const c of cases) {
    const cfg = createDefaultConfig();
    cfg[c.mode].background = c.bg;
    cfg[c.mode].accent = c.accent;
    const resolved = resolveModePreview(cfg[c.mode], c.mode);
    assert.ok(
      resolved.accentWarning,
      `Expected accentWarning for ${c.mode} bg=${c.bg} accent=${c.accent}`,
    );
    assert.ok(resolved.accentWarning.ratio < 3.0);

    // Picker accent check surfaces must produce the exact same worst-case ratio as accentWarning
    const accentCheck = getAccentCheckSurfaces(resolved);
    const pickerMin = Math.min(
      ...accentCheck.map((s) => contrastRatio(c.accent, s)),
    );
    assert.ok(
      Math.abs(pickerMin - resolved.accentWarning.ratio) < 0.001,
      `Accent picker ratio (${pickerMin}) diverged from banner ratio (${resolved.accentWarning.ratio})`,
    );

    // Applying the one-press fix clears accentWarning and all following fill highlight warnings
    cfg[c.mode].accent = resolved.accentWarning.suggestedHex;
    const fixed = resolveModePreview(cfg[c.mode], c.mode);
    assert.equal(fixed.accentWarning, null);
    assert.equal(fixed.warnings.selectedRow, undefined);
    assert.equal(fixed.warnings.ownMessages, undefined);
    assert.equal(fixed.warnings.sendButton, undefined);
    assert.equal(fixed.warnings.unreadBadges, undefined);
  }
});

// AC #7, #10, F5 & F6: 32px min-height at 80% scale, Buzz ink parity, distinct dark presets, Reset Undo, and picker/row surface parity.
test("AC7, AC10, F5 & F6: controls stay >= 32px at 80% scale, cobalt/magenta use white ink, dark presets are distinct, and Reset supports Undo", () => {
  assert.match(PLUGIN_UI_CSS, /min-width:\s*32px;/);
  assert.match(PLUGIN_UI_CSS, /min-height:\s*32px;/);
  assert.match(PLUGIN_UI_CSS, /min-height:\s*max\([^;]+,\s*32px\);/);
  assert.match(PLUGIN_UI_CSS, /@container\s*\(max-width:/);
  assert.match(PLUGIN_UI_CSS, /\.bcc-preview-col\s*\{[^}]*order:\s*-1;/);
  assert.equal(HIGHLIGHTS.length, 5);
  assert.equal(HIGHLIGHT_KEYS.length, 5);

  // F6: Buzz ink parity on stock cobalt (#1475E1) and magenta (#DF1E85) while keeping >= 4.5:1
  assert.equal(bestInk("#1475E1"), "#FFFFFF");
  assert.equal(bestInk("#DF1E85"), "#FFFFFF");
  assert.equal(bestInk("#FEFAEC"), "#000000");
  assert.equal(bestInk("#241C16"), "#FFFFFF");

  // F6: All 6 Dark background presets must have distinct swatch colors
  const darkPreviewHexes = new Set(BACKGROUND_PRESETS.dark.map((p) => p.previewHex.toUpperCase()));
  assert.equal(darkPreviewHexes.size, BACKGROUND_PRESETS.dark.length);

  // F6: Highlight picker surfaces match highlight warning surfaces exactly
  const cfg = createDefaultConfig();
  cfg.light.background = "#FEFAEC";
  cfg.light.highlights.links = "#FAF3DF";
  const resolved = resolveModePreview(cfg.light, "light");
  assert.ok(resolved.warnings.links);
  const linkCheck = getHighlightCheckSurfaces("links", resolved);
  const pickerLinkMin = Math.min(
    ...linkCheck.map((s) => contrastRatio("#FAF3DF", s)),
  );
  assert.ok(Math.abs(pickerLinkMin - resolved.warnings.links.ratio) < 0.001);

  // F6: Store resetAll notifies reset listeners and returns previous snapshot for Undo
  const store = createCustomColorsStore(createMemoryStorage());
  store.setBackground("light", "#FEFAEC");
  store.setAccent("dark", "#96D8E8");
  let undoSnapshot: ReturnType<typeof store.snapshot> | null = null;
  const unsub = store.subscribeReset((prev) => {
    undoSnapshot = prev;
  });
  const returned = store.resetAll();
  assert.equal(isAnyCustomized(store.snapshot()), false);
  assert.ok(undoSnapshot);
  assert.deepEqual(returned, undoSnapshot);
  store.replaceAll(returned);
  assert.equal(store.snapshot().light.background, "#FEFAEC");
  assert.equal(store.snapshot().dark.accent, "#96D8E8");
  unsub();
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  bestInk,
  contrastRatio,
  generateAccentRamp,
  generateBackgroundLadder,
  generateConversationLadder,
  hexToHsv,
  hexToOklch,
  hsvToHex,
  oklchToHex,
  parseHex,
  suggestClearerShade,
  type ColorMode,
} from "../src/color.ts";
import {
  applyAccentContrastFix,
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
import {
  BACKGROUND_PRESETS,
  CONVERSATION_PRESETS,
  HIGHLIGHTS,
  HIGHLIGHT_KEYS,
} from "../src/tokens.ts";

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

// Helper: resolves CSS custom properties as seen at :root, inside a conversation container,
// inside the conversation composer, and on a standalone ThreadPanel header.
function resolveCascadeVars(
  baseVars: Record<string, string>,
  css: string,
  mode: ColorMode,
  level: "high" | "touch",
  scope: "root" | "conversation" | "threadHeader" | "composer",
): Record<string, string> {
  const rootRaw = { ...baseVars };
  const convRaw: Record<string, string> = {};
  const headerRaw: Record<string, string> = {};
  const composerRaw: Record<string, string> = {};
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const ruleRe = /([^{}]+)\{([^{}]+)\}/g;
  const splitTopLevelCommas = (input: string): string[] => {
    const out: string[] = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < input.length; i++) {
      const ch = input[i];
      if (ch === "(") depth++;
      else if (ch === ")") depth = Math.max(0, depth - 1);
      else if (ch === "," && depth === 0) {
        out.push(input.slice(start, i).trim());
        start = i + 1;
      }
    }
    out.push(input.slice(start).trim());
    return out.filter(Boolean);
  };
  let match: RegExpExecArray | null;
  while ((match = ruleRe.exec(clean)) !== null) {
    const selectors = splitTopLevelCommas(match[1]);
    const matchesModeLevel = (sel: string) => {
      if (!sel.includes(`[data-color-mode="${mode}"]`)) return false;
      const levelMatch = sel.match(/\[data-color-level="([^"]+)"\]/);
      if (levelMatch && levelMatch[1] !== level) return false;
      return true;
    };
    const matchesRoot = selectors.some(
      (sel) => !sel.includes(" ") && matchesModeLevel(sel),
    );
    const matchesHeader = selectors.some(
      (sel) => matchesModeLevel(sel) && sel.includes(":is(header, .panel-header)"),
    );
    const matchesComposer = selectors.some(
      (sel) => matchesModeLevel(sel) && sel.includes("[data-composer-surface]"),
    );
    const matchesConv = selectors.some(
      (sel) =>
        matchesModeLevel(sel) &&
        !sel.includes("[data-composer-surface]") &&
        !sel.includes(":is(header, .panel-header)") &&
        (sel.includes("div:has(> [data-channel-history])") ||
          sel.includes('[data-reading-surface][aria-label="Thread"]')),
    );
    const targets: Array<Record<string, string>> = [];
    if (matchesRoot) targets.push(rootRaw);
    if (matchesConv) targets.push(convRaw);
    if (matchesHeader) targets.push(headerRaw);
    if (matchesComposer) targets.push(composerRaw);
    if (targets.length === 0) continue;
    for (const decl of match[2].split(";")) {
      const colon = decl.indexOf(":");
      if (colon === -1) continue;
      const k = decl.slice(0, colon).trim();
      const v = decl.slice(colon + 1).trim();
      if (k.startsWith("--") || k === "background-color" || k === "color") {
        for (const t of targets) t[k] = v;
      }
    }
  }

  const resolveMap = (map: Record<string, string>): Record<string, string> => {
    const resolved: Record<string, string> = {};
    const resolve = (k: string, depth = 0): string => {
      if (depth > 10) return map[k] ?? "";
      const v = map[k] ?? "";
      const vm = v.match(/^var\((--[a-zA-Z0-9_-]+)(?:,\s*([^)]+))?\)$/);
      if (!vm) return v;
      const refVal = map[vm[1]];
      if (refVal !== undefined && refVal !== "") return resolve(vm[1], depth + 1);
      return vm[2]?.trim() ?? "";
    };
    for (const k of Object.keys(map)) resolved[k] = resolve(k);
    return resolved;
  };

  // Resolve :root first (CSS computed-value time), so inherited --bcc-chrome-* carry :root's resolved colors.
  const rootResolved = resolveMap(rootRaw);
  if (scope === "root") return rootResolved;
  const convResolved = resolveMap({ ...rootResolved, ...convRaw });
  if (scope === "conversation") return convResolved;
  if (scope === "threadHeader") return resolveMap({ ...convResolved, ...headerRaw });
  return resolveMap({ ...convResolved, ...composerRaw });
}

// AC #11: Nothing changes for anyone who doesn't touch Conversation (saved palettes & old copied JSON).
test("AC11: untouched Conversation keeps saved palettes, copied JSON, and emitted CSS identical", () => {
  // Legacy storage payload without a `conversation` field
  const storage = createMemoryStorage();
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
          links: "#02468E",
          unreadBadges: null,
        },
      },
      dark: {
        background: "#241C16",
        accent: "#96D8E8",
        highlights: {
          selectedRow: null,
          ownMessages: null,
          sendButton: null,
          links: null,
          unreadBadges: null,
        },
      },
      recent: ["#FEFAEC"],
    }),
  );

  const store = createCustomColorsStore(storage);
  assert.equal(store.snapshot().light.conversation, null);
  assert.equal(store.snapshot().dark.conversation, null);

  // Emitted CSS contains zero conversation-scoped rules when conversation is null
  const css = buildThemeStylesheet(store.snapshot());
  assert.doesNotMatch(css, /data-channel-history/);
  assert.doesNotMatch(css, /data-reading-surface/);
  assert.doesNotMatch(css, /--surface-find-match/);

  // Legacy copied JSON without `conversation` parses cleanly and re-serializes without adding `conversation`
  const legacyCopy = JSON.stringify({
    buzzColors: 1,
    light: { bg: "#FEFAEC", accent: "#4A3728", highlights: { ownMessages: "#96D8E8" } },
    dark: { bg: "#241C16", accent: "#96D8E8" },
  });
  const parsed = parseCopiedColors(legacyCopy);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.config.light.conversation, null);
    assert.equal(parsed.config.dark.conversation, null);
    const reserialized = JSON.parse(serializeColorsForCopy(parsed.config)) as {
      light: Record<string, unknown>;
      dark: Record<string, unknown>;
    };
    assert.equal("conversation" in reserialized.light, false);
    assert.equal("conversation" in reserialized.dark, false);
  }
});

// AC #12 & AC #13: Conversation text contrast >= 4.5:1 across regular & Compact layouts, opposite-polarity
// combinations, both modes, and both Vibe levels; sidebar contrast completely unchanged.
test("AC12 & AC13: every conversation text role stays >= 4.5:1 across modes/Vibes while sidebar stays unchanged", () => {
  const BASELINES: Record<string, Record<string, string>> = {
    "light:high": {
      "--bg-app": "#f1f1f2",
      "--surface-panel": "#ffffff",
      "--surface-message": "#f3f3f4",
      "--surface-composer": "#ffffff",
      "--surface-message-own": "#1475e1",
      "--surface-inverse": "#191919",
      "--affordance-prominent": "#000000",
      "--affordance-accent-prominent": "#1475e1",
      "--affordance-subtle": "#f3f3f4",
      "--affordance-subtle-hover": "#ebebec",
      "--affordance-reaction": "#f3f3f4",
      "--affordance-reaction-self-own": "#f3f3f4",
      "--affordance-mention": "#ebebec",
      "--affordance-mention-hover": "#dedee0",
      "--surface-sidebar-selected": "#1475e1",
      "--surface-corner-count": "#1475e1",
      "--surface-search-match": "#ffee9c",
      "--surface-find-match": "#ffee9c",
      "--surface-find-match-active": "#ff9e44",
      "--surface-text-selection": "#000000",
      "--surface-message-highlight": "#dfecfe",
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
      "--text-danger": "#a9252c",
      "--text-call-leave": "#dc3e42",
      "--text-warning": "#4f3422",
      "--text-success": "#1e6a49",
      "--text-search-match": "#4f3422",
      "--text-on-find-match": "#000000",
      "--text-on-selection": "#ffffff",
      "--text-message-link": "#02468e",
      "--text-link": "#0f0f0f",
      "--text-unread-divider": "#02468e",
      "--text-navigation": "#404040",
      "--text-mention": "#0f0f0f",
      "--text-reaction-self-own": "#0f0f0f",
      "--text-message-own": "#ffffff",
      "--text-message-link-own": "#ffffff",
      "--text-metadata-own": "#ffffff",
      "--text-mention-own": "#ffffff",
      "--text-sidebar-selected": "#ffffff",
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
      "--affordance-subtle": "#f3f3f4",
      "--affordance-subtle-hover": "#ebebec",
      "--affordance-reaction": "#f3f3f4",
      "--affordance-reaction-self-own": "#ffffff",
      "--affordance-mention": "#ebebec",
      "--affordance-mention-hover": "#dedee0",
      "--surface-sidebar-selected": "#1475e1",
      "--surface-corner-count": "#1475e1",
      "--surface-search-match": "#ffee9c",
      "--surface-find-match": "#ffee9c",
      "--surface-find-match-active": "#ff9e44",
      "--surface-text-selection": "#000000",
      "--surface-message-highlight": "#dfecfe",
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
      "--text-danger": "#a9252c",
      "--text-call-leave": "#dc3e42",
      "--text-warning": "#4f3422",
      "--text-success": "#1e6a49",
      "--text-search-match": "#4f3422",
      "--text-on-find-match": "#000000",
      "--text-on-selection": "#ffffff",
      "--text-message-link": "#02468e",
      "--text-link": "#0f0f0f",
      "--text-unread-divider": "#02468e",
      "--text-navigation": "#404040",
      "--text-mention": "#0f0f0f",
      "--text-reaction-self-own": "#0f0f0f",
      "--text-message-own": "#1e2f45",
      "--text-message-link-own": "#02468e",
      "--text-metadata-own": "#5f5f5f",
      "--text-mention-own": "#0f0f0f",
      "--text-sidebar-selected": "#ffffff",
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
      "--affordance-subtle": "#292929",
      "--affordance-subtle-hover": "#353535",
      "--affordance-reaction": "#292929",
      "--affordance-reaction-self-own": "#292929",
      "--affordance-mention": "#333333",
      "--affordance-mention-hover": "#404040",
      "--surface-sidebar-selected": "#1475e1",
      "--surface-corner-count": "#1475e1",
      "--surface-search-match": "#3f2700",
      "--surface-find-match": "#ffe082",
      "--surface-find-match-active": "#ff9e44",
      "--surface-text-selection": "#ffffff",
      "--surface-message-highlight": "#1d2a3d",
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
      "--text-danger": "#ffd1d9",
      "--text-call-leave": "#ec5d5e",
      "--text-warning": "#ffe7b3",
      "--text-success": "#b1f1cb",
      "--text-search-match": "#ffe7b3",
      "--text-on-find-match": "#000000",
      "--text-on-selection": "#000000",
      "--text-message-link": "#afd1fe",
      "--text-link": "#ffffff",
      "--text-unread-divider": "#afd1fe",
      "--text-navigation": "#c7c7c7",
      "--text-mention": "#ffffff",
      "--text-reaction-self-own": "#ffffff",
      "--text-message-own": "#ffffff",
      "--text-message-link-own": "#ffffff",
      "--text-metadata-own": "#ffffff",
      "--text-mention-own": "#ffffff",
      "--text-sidebar-selected": "#ffffff",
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
      "--affordance-subtle": "#292929",
      "--affordance-subtle-hover": "#353535",
      "--affordance-reaction": "#292929",
      "--affordance-reaction-self-own": "#292929",
      "--affordance-mention": "#333333",
      "--affordance-mention-hover": "#404040",
      "--surface-sidebar-selected": "#1475e1",
      "--surface-corner-count": "#1475e1",
      "--surface-search-match": "#3f2700",
      "--surface-find-match": "#ffe082",
      "--surface-find-match-active": "#ff9e44",
      "--surface-text-selection": "#ffffff",
      "--surface-message-highlight": "#1d2a3d",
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
      "--text-danger": "#ffd1d9",
      "--text-call-leave": "#ec5d5e",
      "--text-warning": "#ffe7b3",
      "--text-success": "#b1f1cb",
      "--text-search-match": "#ffe7b3",
      "--text-on-find-match": "#000000",
      "--text-on-selection": "#000000",
      "--text-message-link": "#afd1fe",
      "--text-link": "#ffffff",
      "--text-unread-divider": "#afd1fe",
      "--text-navigation": "#c7c7c7",
      "--text-mention": "#ffffff",
      "--text-reaction-self-own": "#ffffff",
      "--text-message-own": "#e8f2fe",
      "--text-message-link-own": "#afd1fe",
      "--text-metadata-own": "#a4a4a4",
      "--text-mention-own": "#ffffff",
      "--text-sidebar-selected": "#ffffff",
      "--text-categorical-purple": "#ecd9fa",
      "--text-categorical-blue": "#c2e6ff",
      "--text-categorical-green": "#b1f1cb",
      "--text-categorical-amber": "#ffe7b3",
    },
  };

  const convColors = [
    "#000000",
    "#181B24",
    "#241C16",
    "#4A3728",
    "#767676",
    "#808080",
    "#F5C518",
    "#96D8E8",
    "#FEFAEC",
    "#FFFFFF",
  ];
  const bgChoices: Array<string | null> = [null, "#FEFAEC", "#241C16"];
  const accentChoices: Array<string | null> = [null, "#4A3728", "#96D8E8", "#F5C518"];

  const convTextTokens = [
    "--text-standard",
    "--text-subtle",
    "--text-metadata",
    "--text-quiet-control",
    "--text-danger",
    "--text-call-leave",
    "--text-warning",
    "--text-success",
    "--text-categorical-purple",
    "--text-categorical-blue",
    "--text-categorical-green",
    "--text-categorical-amber",
  ];
  const convSurfaces = [
    "--surface-panel",
    "--surface-message",
    "--surface-message-hover",
    "--surface-message-raised",
    "--surface-composer",
    "--affordance-subtle",
    "--affordance-subtle-hover",
    "--affordance-selected",
    "--affordance-reaction",
    "--affordance-mention",
    "--affordance-mention-hover",
    "--surface-message-highlight",
    "--affordance-message-highlight",
  ];
  const sidebarTokens = [
    "--bg-app",
    "--text-standard",
    "--text-navigation",
    "--text-subtle",
    "--text-metadata",
    "--surface-sidebar-selected",
    "--text-sidebar-selected",
  ];

  for (const mode of ["light", "dark"] as const) {
    for (const level of ["high", "touch"] as const) {
      const base = BASELINES[`${mode}:${level}`];
      for (const bg of bgChoices) {
        for (const ac of accentChoices) {
          // Baseline root vars without conversation set (for AC #13 exact equality)
          const baseCfg = createDefaultConfig();
          baseCfg[mode].background = bg;
          baseCfg[mode].accent = ac;
          const baseRootVars = resolveCascadeVars(
            base,
            buildThemeStylesheet(baseCfg),
            mode,
            level,
            "root",
          );

          for (const conv of convColors) {
            const cfg = createDefaultConfig();
            cfg[mode].background = bg;
            cfg[mode].accent = ac;
            cfg[mode].conversation = conv;
            const css = buildThemeStylesheet(cfg);

            // AC #13: Sidebar & root tokens are 100% unchanged by conversation color
            const rootVars = resolveCascadeVars(base, css, mode, level, "root");
            for (const tok of sidebarTokens) {
              assert.equal(
                rootVars[tok],
                baseRootVars[tok],
                `AC13: ${mode}/${level} bg=${bg} ac=${ac} conv=${conv} mutated root ${tok}`,
              );
            }

            // AC #12: Every conversation text role >= 4.5:1 across regular & Compact surfaces
            const convVars = resolveCascadeVars(
              base,
              css,
              mode,
              level,
              "conversation",
            );
            for (const fgTok of convTextTokens) {
              for (const bgTok of convSurfaces) {
                const ratio = contrastRatio(convVars[fgTok], convVars[bgTok]);
                assert.ok(
                  ratio >= 4.5,
                  `AC12: ${mode}/${level} bg=${bg} ac=${ac} conv=${conv} ${fgTok}(${convVars[fgTok]}) on ${bgTok}(${convVars[bgTok]}) = ${ratio.toFixed(2)} < 4.5`,
                );
              }
            }

            // Composer button hover surfaces (C2 regression)
            const composerVars = resolveCascadeVars(
              base,
              css,
              mode,
              level,
              "composer",
            );
            for (const fgTok of [
              "--text-standard",
              "--text-subtle",
              "--text-metadata",
              "--text-link",
              "--text-message-link",
            ]) {
              for (const bgTok of ["--affordance-subtle", "--affordance-subtle-hover"]) {
                const ratio = contrastRatio(composerVars[fgTok], composerVars[bgTok]);
                assert.ok(
                  ratio >= 4.5,
                  `AC12/C2 composer: ${mode}/${level} bg=${bg} ac=${ac} conv=${conv} ${fgTok}(${composerVars[fgTok]}) on ${bgTok}(${composerVars[bgTok]}) = ${ratio.toFixed(2)} < 4.5`,
                );
              }
            }

            // Links, unread dividers, mentions, reactions, selection, search/find, own bubbles
            const extraPairs: ReadonlyArray<readonly [string, string]> = [
              ["--text-message-link", "--surface-panel"],
              ["--text-message-link", "--surface-message"],
              ["--text-message-link", "--surface-message-raised"],
              ["--text-message-link", "--surface-composer"],
              ["--text-message-link", "--affordance-subtle-hover"],
              ["--text-message-link", "--affordance-selected"],
              ["--text-message-link", "--surface-message-highlight"],
              ["--text-message-link", "--affordance-message-highlight"],
              ["--text-link", "--surface-message-highlight"],
              ["--text-link", "--affordance-message-highlight"],
              ["--text-unread-divider", "--surface-panel"],
              ["--text-unread-divider", "--surface-message"],
              ["--text-mention", "--affordance-mention"],
              ["--text-mention", "--affordance-mention-hover"],
              ["--text-reaction-self-own", "--affordance-reaction-self-own"],
              ["--text-search-match", "--surface-search-match"],
              ["--text-on-find-match", "--surface-find-match"],
              ["--text-on-find-match", "--surface-find-match-active"],
              ["--text-on-selection", "--surface-text-selection"],
              ["--text-message-own", "--surface-message-own"],
              ["--text-message-link-own", "--surface-message-own"],
              ["--text-metadata-own", "--surface-message-own"],
              ["--text-mention-own", "--surface-message-own"],
            ];
            for (const [fgTok, bgTok] of extraPairs) {
              const ratio = contrastRatio(convVars[fgTok], convVars[bgTok]);
              assert.ok(
                ratio >= 4.5,
                `AC12: ${mode}/${level} bg=${bg} ac=${ac} conv=${conv} ${fgTok}(${convVars[fgTok]}) on ${bgTok}(${convVars[bgTok]}) = ${ratio.toFixed(2)} < 4.5`,
              );
            }
          }
        }
      }
    }
  }
});

// AC #14: Incoming bubbles stand off the conversation color by stock Buzz's step without collapsing.
test("AC14: incoming bubbles stand off Conversation background by stock Buzz OKLCH step", () => {
  for (const preset of CONVERSATION_PRESETS.light) {
    if (!preset.hex) continue;
    const ladder = generateConversationLadder(preset.hex, "light");
    const dL = Math.abs(
      hexToOklch(ladder.surfaceMessage).l - hexToOklch(ladder.surfacePanel).l,
    );
    const ratio = contrastRatio(ladder.surfaceMessage, ladder.surfacePanel);
    assert.ok(
      dL >= 0.03 && dL <= 0.055 && ratio >= 1.09,
      `Light preset ${preset.id} (${preset.hex}): bubble ${ladder.surfaceMessage} dL=${dL.toFixed(3)}, ratio=${ratio.toFixed(2)}`,
    );
  }
  for (const preset of CONVERSATION_PRESETS.dark) {
    if (!preset.hex) continue;
    const ladder = generateConversationLadder(preset.hex, "dark");
    const dL = Math.abs(
      hexToOklch(ladder.surfaceMessage).l - hexToOklch(ladder.surfacePanel).l,
    );
    const ratio = contrastRatio(ladder.surfaceMessage, ladder.surfacePanel);
    assert.ok(
      dL >= 0.05 && dL <= 0.08 && ratio >= 1.15,
      `Dark preset ${preset.id} (${preset.hex}): bubble ${ladder.surfaceMessage} dL=${dL.toFixed(3)}, ratio=${ratio.toFixed(2)}`,
    );
  }
  // Extremes & mid-tones never collapse incoming bubble into conversation backdrop
  for (const extreme of ["#000000", "#FFFFFF", "#767676", "#808080", "#F5C518"]) {
    const ladder = generateConversationLadder(extreme, "light");
    assert.notEqual(ladder.surfaceMessage, ladder.surfacePanel);
    assert.ok(
      contrastRatio(ladder.surfaceMessage, ladder.surfacePanel) >= 1.08,
      `Extreme ${extreme}: bubble ${ladder.surfaceMessage} collapsed into panel`,
    );
  }
});

// AC #15: Your-messages, Send, and link warnings measure against the conversation color with one-press fix.
test("AC15: ownMessages, sendButton, links, and accent warnings measure against Conversation with working one-press fix", () => {
  // Light window + Dark conversation (#1E1B18)
  const darkOnLight = createDefaultConfig();
  darkOnLight.light.conversation = "#1E1B18";
  darkOnLight.light.highlights.ownMessages = "#26221F"; // invisible on dark conv
  darkOnLight.light.highlights.sendButton = "#2B2723"; // invisible on dark composer
  darkOnLight.light.highlights.links = "#1A2B4C"; // passes on white, fails on dark conv
  darkOnLight.light.highlights.selectedRow = "#26221F"; // sits on light sidebar -> should pass!

  const r1 = resolveModePreview(darkOnLight.light, "light");
  assert.ok(r1.warnings.ownMessages, "ownMessages must warn against dark conversation");
  assert.ok(r1.warnings.sendButton, "sendButton must warn against dark conversation composer");
  assert.ok(r1.warnings.links, "links must warn against dark conversation");
  assert.equal(
    r1.warnings.selectedRow,
    undefined,
    "selectedRow sits on light sidebar and should not warn",
  );

  // Apply one-press fixes and confirm every warning clears
  darkOnLight.light.highlights.ownMessages = r1.warnings.ownMessages.suggestedHex;
  darkOnLight.light.highlights.sendButton = r1.warnings.sendButton.suggestedHex;
  darkOnLight.light.highlights.links = r1.warnings.links.suggestedHex;
  const r1Fixed = resolveModePreview(darkOnLight.light, "light");
  assert.equal(r1Fixed.warnings.ownMessages, undefined);
  assert.equal(r1Fixed.warnings.sendButton, undefined);
  assert.equal(r1Fixed.warnings.links, undefined);

  // Dark window + Light conversation (#FEFAEC)
  const lightOnDark = createDefaultConfig();
  lightOnDark.dark.conversation = "#FEFAEC";
  lightOnDark.dark.highlights.ownMessages = "#FAF3DF";
  lightOnDark.dark.highlights.sendButton = "#FAF3DF";
  lightOnDark.dark.highlights.links = "#96D8E8"; // passes on #101010 dark window, fails on #FEFAEC

  const r2 = resolveModePreview(lightOnDark.dark, "dark");
  assert.ok(r2.warnings.ownMessages);
  assert.ok(r2.warnings.sendButton);
  assert.ok(r2.warnings.links);
  lightOnDark.dark.highlights.ownMessages = r2.warnings.ownMessages.suggestedHex;
  lightOnDark.dark.highlights.sendButton = r2.warnings.sendButton.suggestedHex;
  lightOnDark.dark.highlights.links = r2.warnings.links.suggestedHex;
  const r2Fixed = resolveModePreview(lightOnDark.dark, "dark");
  assert.equal(r2Fixed.warnings.ownMessages, undefined);
  assert.equal(r2Fixed.warnings.sendButton, undefined);
  assert.equal(r2Fixed.warnings.links, undefined);

  // Accent warning fires when accent blends into opposite-polarity conversation, and one-press fix clears BOTH sidebar & conversation
  const crossAccent = createDefaultConfig();
  crossAccent.light.conversation = "#1E1B18";
  crossAccent.light.accent = "#26221F";
  const r3 = resolveModePreview(crossAccent.light, "light");
  assert.ok(r3.accentWarning, "Accent must warn when blending into dark conversation");
  assert.ok(
    r3.accentWarning.surfaceHex === r3.conversationSurface ||
      r3.accentWarning.surfaceHex === r3.conversationComposer,
    `Expected accentWarning surfaceHex to be a conversation surface, got ${r3.accentWarning.surfaceHex}`,
  );
  crossAccent.light.accent = r3.accentWarning.suggestedHex;
  const r3Fixed = resolveModePreview(crossAccent.light, "light");
  assert.equal(
    r3Fixed.accentWarning,
    null,
    `Expected mid-tone fix ${crossAccent.light.accent} to clear both light sidebar and dark conversation`,
  );
});

// AC #16: Hover, text selection, search/find matches, and jump-to-message stay visibly distinct.
test("AC16: hover, text selection, search/find matches, and jump-to-message highlight stay visible", () => {
  const samples = [
    "#000000",
    "#241C16",
    "#191B24",
    "#767676",
    "#F5C518", // yellow/amber conversation triggers sky find highlights
    "#FEFAEC",
    "#FFFFFF",
  ];
  for (const conv of samples) {
    const ladder = generateConversationLadder(conv, "light", "#1475E1");
    assert.notEqual(ladder.surfaceMessageHover, ladder.surfaceMessage);
    assert.ok(
      contrastRatio(ladder.affordanceSubtleHover, ladder.surfacePanel) >= 1.12,
      `${conv}: hover affordance too faint`,
    );
    assert.ok(
      contrastRatio(ladder.surfaceTextSelection, ladder.surfacePanel) >= 4.5 &&
        contrastRatio(ladder.textOnSelection, ladder.surfaceTextSelection) >= 15,
      `${conv}: text selection not visible`,
    );
    assert.ok(
      contrastRatio(ladder.textSearchMatch, ladder.surfaceSearchMatch) >= 4.5,
      `${conv}: search match text contrast too low`,
    );
    assert.ok(
      contrastRatio(ladder.textOnFindMatch, ladder.surfaceFindMatch) >= 7.0 &&
        contrastRatio(ladder.textOnFindMatch, ladder.surfaceFindMatchActive) >= 7.0,
      `${conv}: find match contrast too low`,
    );
    assert.notEqual(ladder.surfaceMessageHighlight, ladder.surfacePanel);
    assert.ok(
      contrastRatio(ladder.textStandard, ladder.surfaceMessageHighlight) >= 4.5,
      `${conv}: jump-to-message highlight text contrast too low`,
    );
  }
  // Yellow conversation specifically shifts find match away from amber to sky blue
  const yellowLadder = generateConversationLadder("#F5C518", "light");
  assert.equal(yellowLadder.surfaceFindMatch, "#7DD3FC");
  assert.equal(yellowLadder.surfaceFindMatchActive, "#38BDF8");
});

// AC #17: Conversation presets structure, Preview reflection, and target sizing.
test("AC17: Conversation presets have Follows background + 5 tints and live preview reflects independent conversation", () => {
  for (const mode of ["light", "dark"] as const) {
    const presets = CONVERSATION_PRESETS[mode];
    assert.equal(presets.length, 6);
    assert.equal(presets[0].hex, null);
    assert.equal(presets[0].label, "Follows background");
    // Next 5 match Background's 5 tints exactly
    assert.deepEqual(
      presets.slice(1).map((p) => p.hex),
      BACKGROUND_PRESETS[mode].slice(1).map((p) => p.hex),
    );
  }

  // Live preview shows conversation color on chat pane while keeping sidebar/window on background
  const cfg = createDefaultConfig();
  cfg.light.background = "#FEFAEC";
  cfg.light.conversation = "#191B24";
  const resolved = resolveModePreview(cfg.light, "light");
  assert.equal(resolved.hasCustomConversation, true);
  assert.equal(resolved.bgApp, "#FEFAEC");
  assert.equal(resolved.textStandard, "#000000");
  assert.equal(resolved.conversationSurface, "#191B24");
  assert.equal(resolved.conversationText, "#FFFFFF");
  assert.ok(contrastRatio(resolved.conversationLinkColor, "#191B24") >= 4.5);
});

// AC #18: Copy/Paste carries conversation, Reset + Undo covers it, and built plugin leaves zero residue on disable.
test("AC18: Copy/Paste carries Conversation, Reset+Undo restores it, and disabling built plugin cleans up cleanly", async () => {
  const storage = createMemoryStorage();
  const store = createCustomColorsStore(storage);
  store.setBackground("light", "#FEFAEC");
  store.setConversation("light", "#191B24");
  store.setConversation("dark", "#FAF0F6");

  // Copy/Paste round-trip carries both light & dark conversation values
  const copied = serializeColorsForCopy(store.snapshot());
  const parsed = parseCopiedColors(copied);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.config.light.conversation, "#191B24");
    assert.equal(parsed.config.dark.conversation, "#FAF0F6");
  }

  // Invalid conversation hex in paste is rejected cleanly
  const badConvPaste = parseCopiedColors(
    JSON.stringify({ buzzColors: 1, light: { conversation: "not-hex" } }),
  );
  assert.equal(badConvPaste.ok, false);

  // Reset clears conversation, Undo restores it
  const prev = store.resetAll();
  assert.equal(store.snapshot().light.conversation, null);
  assert.equal(store.snapshot().dark.conversation, null);
  assert.equal(buildThemeStylesheet(store.snapshot()), "");
  store.replaceAll(prev);
  assert.equal(store.snapshot().light.conversation, "#191B24");
  assert.equal(store.snapshot().dark.conversation, "#FAF0F6");

  // Emitted stylesheet targets main channel area, DMs, and open replies panel with no band between header/messages/composer
  const css = buildThemeStylesheet(store.snapshot());
  assert.match(css, /div:has\(> \[data-channel-history\]\)/);
  assert.match(css, /\[data-reading-surface\]\[aria-label="Thread"\]/);
  assert.match(css, /background-color:\s*#191B24;/);
  assert.match(css, /background-color:\s*#FAF0F6;/);

  // Built plugin cold-start + disable cleanup with conversation persisted
  const headChildren: Array<{ id: string; textContent: string; remove: () => void }> = [];
  const fakeDoc = {
    documentElement: {
      dataset: { colorMode: "light", accent: "cobalt" } as Record<string, string>,
      classList: { contains: () => false },
    },
    head: {
      appendChild(el: { id: string; textContent: string; remove: () => void }) {
        headChildren.push(el);
        return el;
      },
    },
    body: { appendChild: (x: unknown) => x },
    getElementById(id: string) {
      return headChildren.find((c) => c.id === id) ?? null;
    },
    createElement() {
      const el = {
        id: "",
        textContent: "",
        remove() {
          const i = headChildren.indexOf(el);
          if (i >= 0) headChildren.splice(i, 1);
        },
      };
      return el;
    },
  };

  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevDocument = (globalThis as Record<string, unknown>).document;
  (globalThis as Record<string, unknown>).window = { localStorage: storage };
  (globalThis as Record<string, unknown>).document = fakeDoc;
  try {
    const mod = await import(`../plugin.js?v=${Date.now()}`);
    const cleanups: Array<() => void> = [];
    mod.apply({
      react: {},
      reflect: { get: () => undefined },
      effect: (fn: () => void | (() => void)) => {
        const stop = fn();
        if (typeof stop === "function") cleanups.push(stop);
      },
      settingsCards: { register: () => {} },
      shortcuts: { register: () => {} },
    });
    const themeEl = fakeDoc.getElementById(THEME_STYLE_ID);
    assert.ok(themeEl);
    assert.match(themeEl.textContent, /background-color:\s*#191B24;/);
    for (const stop of cleanups) stop();
    assert.equal(fakeDoc.getElementById(THEME_STYLE_ID), null);
    assert.equal(fakeDoc.getElementById(UI_STYLE_ID), null);
    assert.equal(headChildren.length, 0);
  } finally {
    if (prevWindow === undefined) delete (globalThis as Record<string, unknown>).window;
    else (globalThis as Record<string, unknown>).window = prevWindow;
    if (prevDocument === undefined) delete (globalThis as Record<string, unknown>).document;
    else (globalThis as Record<string, unknown>).document = prevDocument;
  }
});

// Regression: incompatible Background + Conversation surfaces cannot share one >=3:1 accent.
// One-click fix must adjust only the affected accent-following highlights while preserving explicit overrides.
test("AC15 regression: incompatible backgrounds fix affected highlights individually while preserving explicit overrides", () => {
  // 1. Exact Buzzy reproduction: Dark mode Background #CDFDED, Conversation #5C08CF, Accent #B665FC
  const storage = createMemoryStorage();
  const store = createCustomColorsStore(storage);
  store.setBackground("dark", "#CDFDED");
  store.setConversation("dark", "#5C08CF");
  store.setAccent("dark", "#B665FC");

  const initial = resolveModePreview(store.snapshot().dark, "dark");
  assert.ok(initial.accentWarning, "Expected accentWarning for Dark #CDFDED / #5C08CF / #B665FC");
  assert.equal(initial.accentWarning.fixMode, "highlights");
  assert.deepEqual(initial.accentWarning.affectedKeys, ["ownMessages", "sendButton"]);
  assert.ok(initial.accentWarning.suggestedHighlights.ownMessages);
  assert.ok(initial.accentWarning.suggestedHighlights.sendButton);
  assert.equal(initial.accentWarning.suggestedHighlights.selectedRow, undefined);
  assert.equal(initial.accentWarning.suggestedHighlights.unreadBadges, undefined);

  // Applying one-click fix via store clears accentWarning and all warnings while leaving sidebar following accent
  store.applyAccentFix("dark", initial.accentWarning);
  const fixedPalette = store.snapshot().dark;
  assert.equal(fixedPalette.accent, "#B665FC", "User accent should be preserved");
  assert.equal(fixedPalette.highlights.selectedRow, null, "Unaffected selectedRow keeps following accent");
  assert.equal(fixedPalette.highlights.unreadBadges, null, "Unaffected unreadBadges keeps following accent");
  assert.equal(fixedPalette.highlights.links, null, "Links keeps following accent");
  assert.ok(fixedPalette.highlights.ownMessages, "ownMessages receives clearer shade");
  assert.ok(fixedPalette.highlights.sendButton, "sendButton receives clearer shade");

  const afterFix = resolveModePreview(fixedPalette, "dark");
  assert.equal(afterFix.accentWarning, null, "accentWarning must clear after one-click fix");
  assert.equal(Object.keys(afterFix.warnings).length, 0, "All fill warnings must clear");
  // Accent picker check surfaces now reflect only remaining accent-following highlights (sidebar #CDFDED)
  const remainingSurfaces = getAccentCheckSurfaces(afterFix, fixedPalette);
  assert.deepEqual(remainingSurfaces, ["#CDFDED"]);
  assert.ok(contrastRatio(fixedPalette.accent!, remainingSurfaces[0]) >= 3.0);

  // 2. Explicit overrides (both passing and failing) are never overwritten by applyAccentFix
  const withOverrides = createDefaultConfig().dark;
  withOverrides.background = "#CDFDED";
  withOverrides.conversation = "#5C08CF";
  withOverrides.accent = "#B665FC";
  withOverrides.highlights.selectedRow = "#CCFFEE"; // explicit low-contrast override -> must stay untouched
  withOverrides.highlights.ownMessages = "#FFFFFF"; // explicit passing override -> must stay untouched
  withOverrides.highlights.links = "#111111"; // explicit override -> must stay untouched

  const rOverrides = resolveModePreview(withOverrides, "dark");
  assert.ok(rOverrides.accentWarning);
  assert.equal(rOverrides.accentWarning.fixMode, "highlights");
  assert.deepEqual(rOverrides.accentWarning.affectedKeys, ["sendButton"]);

  const fixedOverrides = applyAccentContrastFix(withOverrides, rOverrides.accentWarning);
  assert.equal(fixedOverrides.highlights.selectedRow, "#CCFFEE", "Explicit selectedRow override preserved");
  assert.equal(fixedOverrides.highlights.ownMessages, "#FFFFFF", "Explicit ownMessages override preserved");
  assert.equal(fixedOverrides.highlights.links, "#111111", "Explicit links override preserved");
  assert.equal(fixedOverrides.highlights.unreadBadges, null, "Passing unreadBadges still follows accent");
  assert.ok(fixedOverrides.highlights.sendButton, "Failing sendButton adjusted");

  const rOverridesAfter = resolveModePreview(fixedOverrides, "dark");
  assert.equal(rOverridesAfter.accentWarning, null, "accentWarning clears while explicit selectedRow warning stays independent");
  assert.ok(rOverridesAfter.warnings.selectedRow, "Explicit low-contrast selectedRow keeps its own warning");
  assert.equal(rOverridesAfter.warnings.sendButton, undefined);

  // 3. When explicit overrides remove conflicting sidebar surfaces, single accent fix works again
  const convOnly = createDefaultConfig().dark;
  convOnly.background = "#CDFDED";
  convOnly.conversation = "#5C08CF";
  convOnly.accent = "#B665FC";
  convOnly.highlights.selectedRow = "#123456";
  convOnly.highlights.unreadBadges = "#123456";

  const rConvOnly = resolveModePreview(convOnly, "dark");
  assert.ok(rConvOnly.accentWarning);
  assert.equal(rConvOnly.accentWarning.fixMode, "accent");
  const fixedConvOnly = applyAccentContrastFix(convOnly, rConvOnly.accentWarning);
  assert.equal(fixedConvOnly.highlights.selectedRow, "#123456");
  assert.equal(fixedConvOnly.highlights.unreadBadges, "#123456");
  assert.equal(fixedConvOnly.highlights.ownMessages, null);
  assert.equal(fixedConvOnly.highlights.sendButton, null);
  assert.equal(resolveModePreview(fixedConvOnly, "dark").accentWarning, null);

  // 4. Endpoint-solvable single-accent combinations still use a single accent shade (including #FFFFFF / #000000)
  for (const [mode, bg, conv, acc] of [
    ["dark", "#F5680D", "#35074E", "#53BC06"],
    ["light", "#22A3AE", "#722B85", "#551E8D"],
    ["light", "#ED55DD", "#4A235F", "#103736"],
  ] as const) {
    const pal = createDefaultConfig()[mode];
    pal.background = bg;
    pal.conversation = conv;
    pal.accent = acc;
    const res = resolveModePreview(pal, mode);
    assert.ok(res.accentWarning);
    assert.equal(
      res.accentWarning.fixMode,
      "accent",
      `Expected single-accent fix for ${mode} ${bg}/${conv}/${acc}`,
    );
    const fixed = applyAccentContrastFix(pal, res.accentWarning);
    assert.equal(resolveModePreview(fixed, mode).accentWarning, null);
  }

  // 5. Buzzy's deterministic 1,000-palette sweep (seed 653): 0 persistent accent or highlight warnings after one-click fix
  let seed = 653;
  const nextHex = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return `#${(seed >>> 8).toString(16).padStart(6, "0").toUpperCase()}`;
  };
  let totalAccentFixes = 0;
  let totalHighlightFallbackFixes = 0;
  for (let i = 0; i < 1000; i++) {
    const conv = nextHex();
    const accent = nextHex();
    const background = nextHex();
    const mode: ColorMode = i % 2 ? "light" : "dark";
    const pal = {
      ...createDefaultConfig()[mode],
      background,
      conversation: conv,
      accent,
    };
    const res = resolveModePreview(pal, mode);
    if (res.accentWarning) {
      totalAccentFixes++;
      if (res.accentWarning.fixMode === "highlights") totalHighlightFallbackFixes++;
      const fixedPal = applyAccentContrastFix(pal, res.accentWarning);
      const after = resolveModePreview(fixedPal, mode);
      assert.equal(
        after.accentWarning,
        null,
        `Case ${i} (${mode} bg=${background} conv=${conv} acc=${accent}): accentWarning persisted after ${res.accentWarning.fixMode} fix`,
      );
      for (const k of HIGHLIGHT_KEYS) {
        assert.equal(
          after.warnings[k],
          undefined,
          `Case ${i} (${mode} bg=${background} conv=${conv} acc=${accent}): highlight warning ${k} persisted`,
        );
      }
    }
  }
  assert.ok(totalAccentFixes > 500, `Expected substantial sweep coverage, got ${totalAccentFixes}`);
  assert.ok(totalHighlightFallbackFixes > 50, `Expected incompatible cases covered, got ${totalHighlightFallbackFixes}`);
});

// C1 regression: Channel header and reply-panel (Thread) header match each other from header to composer.
test("C1 regression: reply panel header keeps root panel chrome matching channel header in Light/Dark with stock or custom Background", () => {
  const stockBaselines: Record<ColorMode, Record<string, string>> = {
    light: {
      "--surface-panel": "#ffffff",
      "--bg-panel": "#ffffff",
      "--surface-base": "#f1f1f2",
      "--text-standard": "#0f0f0f",
      "--text-primary": "#0f0f0f",
      "--text-subtle": "#525252",
      "--text-secondary": "#525252",
      "--text-metadata": "#5f5f5f",
      "--text-tertiary": "#5f5f5f",
      "--border-standard": "#e8e8e8",
      "--border-primary": "#e8e8e8",
      "--affordance-subtle": "#f3f3f4",
      "--affordance-subtle-hover": "#ebebec",
    },
    dark: {
      "--surface-panel": "#1a1a1a",
      "--bg-panel": "#1a1a1a",
      "--surface-base": "#101010",
      "--text-standard": "#ffffff",
      "--text-primary": "#ffffff",
      "--text-subtle": "#c7c7c7",
      "--text-secondary": "#c7c7c7",
      "--text-metadata": "#a4a4a4",
      "--text-tertiary": "#a4a4a4",
      "--border-standard": "#333333",
      "--border-primary": "#333333",
      "--affordance-subtle": "#262626",
      "--affordance-subtle-hover": "#2e2e2e",
    },
  };

  const cases: ReadonlyArray<{
    mode: ColorMode;
    bg: string | null;
    conv: string;
  }> = [
    { mode: "light", bg: null, conv: "#5C08CF" }, // Reachy c02-light-purple-conv
    { mode: "dark", bg: null, conv: "#FAF3DF" }, // Reachy c13-dark-cream-conv
    { mode: "light", bg: "#FAF3DF", conv: "#191B24" },
    { mode: "dark", bg: "#212C3A", conv: "#FEFAEC" },
  ];

  const headerTokens = [
    "--surface-panel",
    "--bg-panel",
    "--text-standard",
    "--text-primary",
    "--text-subtle",
    "--text-metadata",
    "--border-standard",
    "--affordance-subtle",
    "--affordance-subtle-hover",
  ];

  for (const { mode, bg, conv } of cases) {
    const cfg = createDefaultConfig();
    cfg[mode].background = bg;
    cfg[mode].conversation = conv;
    const css = buildThemeStylesheet(cfg);

    // Channel header inherits :root; reply-panel header sits inside [data-reading-surface] > header.panel-header.
    const channelHeader = resolveCascadeVars(stockBaselines[mode], css, mode, "high", "root");
    const convBody = resolveCascadeVars(stockBaselines[mode], css, mode, "high", "conversation");
    const threadHeader = resolveCascadeVars(stockBaselines[mode], css, mode, "high", "threadHeader");

    assert.equal(convBody["--surface-panel"], conv, "Conversation body must take conversation color");
    assert.equal(
      threadHeader["background-color"].toLowerCase(),
      channelHeader["--surface-panel"].toLowerCase(),
      `${mode} bg=${bg} conv=${conv}: reply-panel header background must match channel header`,
    );
    assert.equal(
      threadHeader["color"].toLowerCase(),
      channelHeader["--text-standard"].toLowerCase(),
      `${mode} bg=${bg} conv=${conv}: reply-panel header text must match channel header`,
    );
    for (const tok of headerTokens) {
      assert.equal(
        threadHeader[tok].toLowerCase(),
        channelHeader[tok].toLowerCase(),
        `${mode} bg=${bg} conv=${conv}: reply-panel header ${tok} must match channel header`,
      );
    }
  }
});



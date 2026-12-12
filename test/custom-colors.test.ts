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
import { HIGHLIGHTS, HIGHLIGHT_KEYS } from "../src/tokens.ts";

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

// AC #9: Plugin activation & disable/teardown leaves zero CSS or DOM residue behind.
test("AC9: built plugin.js registers Settings card + Reset shortcut and removes all DOM styles on disable", async () => {
  const headChildren: Array<{ id: string; textContent: string; remove: () => void }> = [];
  const storage = createMemoryStorage();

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
    getElementById(id: string) {
      return headChildren.find((c) => c.id === id) ?? null;
    },
    createElement(_tag: string) {
      const el = {
        id: "",
        textContent: "",
        remove() {
          const idx = headChildren.indexOf(el);
          if (idx >= 0) headChildren.splice(idx, 1);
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
    const mod = await import("../plugin.js");
    assert.equal(typeof mod.apply, "function");
    assert.ok(Array.isArray(mod.inject));

    const cleanups: Array<() => void> = [];
    const registeredCards: Array<{ id: string; title: string; group?: string }> = [];
    const registeredShortcuts: Array<{
      id: string;
      allowInModal?: boolean;
      allowInEditable?: boolean;
      run: () => void;
    }> = [];

    const fakeCtx = {
      react: {},
      reflect: { get: () => undefined },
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
        register: (shortcut: {
          id: string;
          allowInModal?: boolean;
          allowInEditable?: boolean;
          run: () => void;
        }) => {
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
    assert.equal(registeredShortcuts[0].id, "reset-colors");
    assert.equal(registeredShortcuts[0].allowInModal, true);
    assert.equal(registeredShortcuts[0].allowInEditable, true);

    const themeStyle = fakeDoc.getElementById(THEME_STYLE_ID);
    const uiStyle = fakeDoc.getElementById(UI_STYLE_ID);
    assert.ok(themeStyle, "Theme stylesheet should be mounted");
    assert.ok(uiStyle, "UI stylesheet should be mounted");
    assert.match(themeStyle.textContent, /--bg-app:\s*#FEFAEC;/);

    // Trigger blind keyboard recovery shortcut -> clears theme stylesheet immediately
    registeredShortcuts[0].run();
    assert.equal(themeStyle.textContent, "");

    // Disable / remove plugin -> all injected style tags removed cleanly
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

// AC #7 & #10: Structural checks for target sizes >= 32px and responsive preview reflow.
test("AC7 & AC10: UI stylesheet enforces >= 32px swatch targets and narrow-width preview reflow above controls", () => {
  assert.match(PLUGIN_UI_CSS, /min-width:\s*32px;/);
  assert.match(PLUGIN_UI_CSS, /min-height:\s*32px;/);
  assert.match(PLUGIN_UI_CSS, /@container\s*\(max-width:/);
  assert.match(PLUGIN_UI_CSS, /\.bcc-preview-col\s*\{[^}]*order:\s*-1;/);
  assert.equal(HIGHLIGHTS.length, 5);
  assert.equal(HIGHLIGHT_KEYS.length, 5);
  assert.equal(bestInk("#FEFAEC"), "#000000");
  assert.equal(bestInk("#241C16"), "#FFFFFF");
});

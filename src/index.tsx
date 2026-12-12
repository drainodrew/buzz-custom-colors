import type { Context } from "@buzz/author";
import type { ColorMode } from "./color";
import { createSettingsPanel } from "./SettingsPanel";
import { createCustomColorsStore } from "./state";
import {
  buildThemeStylesheet,
  PLUGIN_UI_CSS,
  THEME_STYLE_ID,
  UI_STYLE_ID,
} from "./stylesheet";
import { ACCENT_PRESETS, BUZZ_STOCK } from "./tokens";

export const inject = ["react", "settingsCards", "shortcuts"] as const;

function readDocumentColorMode(): ColorMode {
  if (typeof document === "undefined") return "light";
  const attr = document.documentElement.dataset.colorMode;
  if (attr === "dark") return "dark";
  if (attr === "light") return "light";
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function readDocumentAccentHex(mode: ColorMode): string {
  if (typeof document === "undefined") return BUZZ_STOCK[mode].defaultAccent;
  const accentId = document.documentElement.dataset.accent;
  const match = ACCENT_PRESETS[mode].find((p) => p.id === accentId);
  return match?.previewHex ?? BUZZ_STOCK[mode].defaultAccent;
}

export function apply(ctx: Context) {
  const React = ctx.react;
  const ui = ctx.reflect.get("ui") as
    | { toast?: (options: { message: string }) => void }
    | undefined;
  const host = ctx.reflect.get("host") as
    | { writeClipboardText?: (text: string) => Promise<void> }
    | undefined;

  const storage =
    typeof window !== "undefined" && typeof window.localStorage !== "undefined"
      ? window.localStorage
      : null;

  const store = createCustomColorsStore(storage);

  // Manage live theme + UI stylesheets strictly inside ctx.effect so disabling
  // or removing the plugin leaves Buzz completely clean with zero leftovers.
  ctx.effect(() => {
    if (typeof document === "undefined") return () => {};

    const ensureStyle = (id: string) => {
      let el = document.getElementById(id) as HTMLStyleElement | null;
      if (!el) {
        el = document.createElement("style");
        el.id = id;
        document.head.appendChild(el);
      }
      return el;
    };

    const uiStyle = ensureStyle(UI_STYLE_ID);
    uiStyle.textContent = PLUGIN_UI_CSS;

    const themeStyle = ensureStyle(THEME_STYLE_ID);
    const syncTheme = () => {
      themeStyle.textContent = buildThemeStylesheet(store.snapshot());
    };
    syncTheme();
    const unsubStore = store.subscribe(syncTheme);

    return () => {
      unsubStore();
      themeStyle.remove();
      uiStyle.remove();
    };
  });

  // Observe Buzz's active Light/Dark mode on document.documentElement.
  const hostModeListeners = new Set<() => void>();
  let currentHostMode: ColorMode = readDocumentColorMode();

  ctx.effect(() => {
    if (typeof document === "undefined" || typeof MutationObserver === "undefined") {
      return () => {};
    }
    const observer = new MutationObserver(() => {
      const next = readDocumentColorMode();
      if (next !== currentHostMode) {
        currentHostMode = next;
        for (const listener of hostModeListeners) listener();
      }
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-color-mode", "class"],
    });
    return () => observer.disconnect();
  });

  const writeClipboard = async (text: string): Promise<boolean> => {
    try {
      if (typeof host?.writeClipboardText === "function") {
        await host.writeClipboardText(text);
        return true;
      }
    } catch {
      // Fall through to navigator.clipboard.
    }
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      return false;
    }
    return false;
  };

  const readClipboard = async (): Promise<string | null> => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.readText) {
        return await navigator.clipboard.readText();
      }
    } catch {
      return null;
    }
    return null;
  };

  const notify = (message: string) => {
    ui?.toast?.({ message });
  };

  const SettingsPanel = createSettingsPanel(React, {
    store,
    getHostMode: () => currentHostMode,
    subscribeHostMode: (listener) => {
      hostModeListeners.add(listener);
      return () => {
        hostModeListeners.delete(listener);
      };
    },
    getHostAccentHex: readDocumentAccentHex,
    writeClipboard,
    readClipboard,
    notify,
  });

  // Register inside Settings -> Buzz (group: "App") so it is available in every
  // community and in Personal space.
  ctx.settingsCards.register({
    id: "custom-colors",
    title: "Custom colors",
    group: "App",
    component: SettingsPanel,
  });

  // Global keyboard recovery path (works even inside Settings or text inputs
  // without needing to read the screen).
  ctx.shortcuts.register({
    id: "reset-colors",
    title: "Reset custom colors to Buzz defaults",
    binding: { key: "0", mod: true, shift: true, alt: true },
    allowInEditable: true,
    allowInModal: true,
    run: () => {
      store.resetAll();
      notify("Reset to Buzz colors");
    },
  });
}

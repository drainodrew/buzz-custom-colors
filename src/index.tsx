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
    | {
        toast?: (options: {
          message: string;
          tone?: "info" | "success" | "error";
          action?: { label: string; onClick: () => void };
          duration?: number;
        }) => (() => void) | undefined;
      }
    | undefined;
  const host = ctx.reflect.get("host") as
    | { writeClipboardText?: (text: string) => Promise<void> }
    | undefined;

  const storage =
    typeof window !== "undefined" && typeof window.localStorage !== "undefined"
      ? window.localStorage
      : null;

  const store = createCustomColorsStore(storage);

  // Scoped fallback confirmation banner for hosts without ui.toast; cleaned up on disable.
  let activeFallbackToast: HTMLElement | null = null;
  let fallbackToastTimer: ReturnType<typeof setTimeout> | null = null;

  const clearFallbackToast = () => {
    if (fallbackToastTimer !== null) {
      clearTimeout(fallbackToastTimer);
      fallbackToastTimer = null;
    }
    if (activeFallbackToast) {
      activeFallbackToast.remove();
      activeFallbackToast = null;
    }
  };

  const showFallbackToast = (message: string, undo?: () => void) => {
    if (typeof document === "undefined" || !document.body) return;
    clearFallbackToast();
    const el = document.createElement("div");
    el.className = "bcc-fallback-toast";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    const textSpan = document.createElement("span");
    textSpan.textContent = message;
    el.appendChild(textSpan);
    if (undo) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "bcc-fallback-toast-btn";
      btn.textContent = "Undo";
      btn.addEventListener("click", () => {
        undo();
        clearFallbackToast();
      });
      el.appendChild(btn);
    }
    document.body.appendChild(el);
    activeFallbackToast = el;
    fallbackToastTimer = setTimeout(clearFallbackToast, undo ? 8000 : 4000);
  };

  let syncThemeNow = () => {};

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
      themeStyle.textContent = buildThemeStylesheet(store.snapshot(), {
        light: readDocumentAccentHex("light"),
        dark: readDocumentAccentHex("dark"),
      });
    };
    syncThemeNow = syncTheme;
    syncTheme();
    const unsubStore = store.subscribe(syncTheme);

    return () => {
      unsubStore();
      syncThemeNow = () => {};
      clearFallbackToast();
      themeStyle.remove();
      uiStyle.remove();
    };
  });

  // Observe Buzz's active Light/Dark mode and stock accent on document.documentElement.
  const hostModeListeners = new Set<() => void>();
  let currentHostMode: ColorMode = readDocumentColorMode();
  let currentHostAccent: string =
    typeof document !== "undefined" ? (document.documentElement.dataset.accent ?? "") : "";

  ctx.effect(() => {
    if (typeof document === "undefined" || typeof MutationObserver === "undefined") {
      return () => {};
    }
    const observer = new MutationObserver(() => {
      const nextMode = readDocumentColorMode();
      const nextAccent = document.documentElement.dataset.accent ?? "";
      if (nextMode !== currentHostMode) {
        currentHostMode = nextMode;
        for (const listener of hostModeListeners) listener();
      }
      if (nextAccent !== currentHostAccent) {
        currentHostAccent = nextAccent;
        syncThemeNow();
      }
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-color-mode", "data-accent", "class"],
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

  const notify = (message: string, undo?: () => void) => {
    const dismiss = ui?.toast?.({
      message,
      tone: "success",
      ...(undo ? { action: { label: "Undo", onClick: undo } } : {}),
    });
    if (typeof dismiss === "function") return;
    showFallbackToast(message, undo);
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

  // Global keyboard recovery path (works from the message list, text fields,
  // modals, and Settings without needing to read the screen). Registers Shift+0
  // character aliases because Shift turns 0 into ")" on US layouts, plus Option
  // aliases for macOS compatibility.
  ctx.shortcuts.register({
    id: "reset-colors",
    title: "Reset custom colors to Buzz defaults",
    binding: [
      { key: "0", mod: true, shift: true },
      { key: ")", mod: true, shift: true },
      { key: "0", mod: true, shift: true, alt: true },
      { key: ")", mod: true, shift: true, alt: true },
      { key: "‚", mod: true, shift: true, alt: true },
      { key: "º", mod: true, shift: true, alt: true },
    ],
    allowInEditable: true,
    allowInModal: true,
    run: () => {
      const previous = store.resetAll();
      notify("Restored Buzz default colors", () => {
        store.replaceAll(previous);
      });
    },
  });
}

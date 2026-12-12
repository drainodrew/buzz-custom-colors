# Custom colors for Buzz

Choose your own Light and Dark background, accent, and highlight colors in Buzz with a live preview, automatic readable text contrast, and one-press recovery.

## What it does

- **Separate Light and Dark palettes:** Edit your Light and Dark color sets independently inside **Settings → Buzz → Custom colors**, with a live preview beside the controls.
- **Background and Accent swatches + custom picker:** Start from Buzz's own tint and accent swatches, or click **+** to pick any color using a shade square, hue slider, 3- or 6-digit hex code, or your system color picker. Changes apply immediately as you drag with no Save step.
- **Five individual highlight overrides:** Optionally split off any of five areas from the accent—numbered to match the live preview:
  1. **Selected row** (sidebar and navigation selection)
  2. **Your messages** (your outgoing message bubbles)
  3. **Send button** (composer send action)
  4. **Links and mentions** (inline message links and self-mentions)
  5. **Unread dots and counts** (unread badges and dividers)
- **Automatic readable text:** Body text automatically switches between pure black and pure white on every recolored surface so contrast stays at least 4.5 to 1 across Light and Dark modes.
- **Low-contrast highlight warning with one-press fix:** If a chosen highlight would blend into the background, Custom colors warns you with the computed WCAG contrast ratio and offers **Use a clearer shade** to adjust it while keeping your chosen hue. Never blocks or silently alters your choice.
- **Copy, Paste, and instant Reset:** Share palettes across devices with **Copy colors** and **Paste colors**, restore stock Buzz colors with **Reset to Buzz colors**, or press **Cmd/Ctrl+Shift+Alt+0** anywhere in Buzz to reset without needing to read the screen.
- **Clean uninstall:** Disabling or removing the plugin removes its injected stylesheet immediately, restoring stock Buzz colors with nothing left behind.

## Permissions

This plugin requests **no** host permissions (no commands, no processes, no filesystem access, no network origins). All color settings are stored locally in Buzz on your device.

## Development

Requires Node 24 and pnpm.

```sh
pnpm install
pnpm run build
pnpm test
```

The built plugin is emitted to `plugin.js` next to `manifest.json`.

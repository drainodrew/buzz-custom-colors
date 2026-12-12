# Custom colors for Buzz

Put Buzz in your company's colors, or your own. Teams use Buzz as their company's home base—choose separate Light and Dark background, accent, and highlight colors with a live preview, automatic readable text contrast, Copy/Paste palette sharing, and one-press recovery.

## What it does

- **Separate Light and Dark palettes:** Edit your Light and Dark color sets independently inside **Settings → Buzz → Custom colors**, with a live preview beside the controls.
- **Background, Conversation, and Accent swatches + custom picker:** Start from Buzz's own tint and accent swatches, or click **+** to pick any color using a shade square, hue slider, 3- or 6-digit hex code, or your system color picker. **Conversation** defaults to **Follows background** so nothing changes until you customize it, and can color channels, DMs, and open reply panels independently from the sidebar and window. Changes apply immediately as you drag with no Save step.
- **Five individual highlight overrides:** Optionally split off any of five areas from the accent—numbered to match the live preview:
  1. **Selected row** (sidebar and navigation selection)
  2. **Your messages** (your outgoing message bubbles)
  3. **Send button** (composer send action)
  4. **Links and mentions** (inline message links and self-mentions)
  5. **Unread dots and counts** (unread badges and dividers)
- **Automatic readable text:** Body text, status labels, links, mentions, reactions, dividers, code, quotes, search/find matches, and selection automatically adjust for readable contrast (at least 4.5 to 1) on every recolored surface across Light and Dark modes and Vibe levels.
- **Low-contrast warnings with one-press fix:** If your Accent or any Highlight would blend into its background (including Your messages, Send, and Links against a custom Conversation background), Custom colors warns you with the computed WCAG contrast ratio and offers **Use a clearer shade** to adjust it while keeping your chosen hue. Never blocks or silently alters your choice.
- **Copy, Paste, and instant Reset with Undo:** Palettes are saved per person and per device. Share a company palette with teammates or move your colors across devices with **Copy colors** and **Paste colors**, restore stock Buzz colors with **Reset to Buzz colors** (with an inline **Undo** option if clicked by mistake), or press **Cmd/Ctrl+Shift+0** anywhere in Buzz to reset without needing to read the screen.
- **Clean disable and restore:** Disabling the plugin removes its injected stylesheet immediately and restores stock Buzz colors; your saved palette stays in local storage (`buzz-custom-colors.v1`) so re-enabling restores your colors. Use **Reset to Buzz colors** to clear saved colors.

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

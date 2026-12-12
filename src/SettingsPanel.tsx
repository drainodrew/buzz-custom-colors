import type { Context } from "@buzz/author";
import { formatContrast, type ColorMode } from "./color";
import { createPickerPopover } from "./PickerPopover";
import { createPreview } from "./Preview";
import {
  getAccentCheckSurfaces,
  getHighlightCheckSurfaces,
  hasCustomHighlights,
  isAnyCustomized,
  parseCopiedColors,
  resolveModePreview,
  serializeColorsForCopy,
  type CustomColorsConfig,
  type CustomColorsStore,
} from "./state";
import {
  ACCENT_PRESETS,
  BACKGROUND_PRESETS,
  CONVERSATION_PRESETS,
  HIGHLIGHTS,
  type HighlightKey,
} from "./tokens";

type BuzzReact = Context["react"];

type PickerTarget =
  | { kind: "background" }
  | { kind: "conversation" }
  | { kind: "accent" }
  | { kind: "highlight"; key: HighlightKey };

export interface SettingsPanelDeps {
  store: CustomColorsStore;
  getHostMode: () => ColorMode;
  subscribeHostMode: (listener: () => void) => () => void;
  getHostAccentHex: (mode: ColorMode) => string;
  writeClipboard: (text: string) => Promise<boolean>;
  readClipboard: () => Promise<string | null>;
  notify?: (message: string, undo?: () => void) => void;
}

export function createSettingsPanel(
  React: BuzzReact,
  deps: SettingsPanelDeps,
) {
  const Preview = createPreview(React);
  const PickerPopover = createPickerPopover(React);

  return function CustomColorsSettingsPanel() {
    const config = React.useSyncExternalStore(
      deps.store.subscribe,
      deps.store.snapshot,
    );
    const hostMode = React.useSyncExternalStore(
      deps.subscribeHostMode,
      deps.getHostMode,
    );

    const [editMode, setEditMode] = React.useState<ColorMode>(() => deps.getHostMode());
    const userPickedModeRef = React.useRef(false);

    React.useEffect(() => {
      if (!userPickedModeRef.current) {
        setEditMode(hostMode);
      }
    }, [hostMode]);

    const palette = config[editMode];
    const [highlightsOpen, setHighlightsOpen] = React.useState<boolean>(() =>
      hasCustomHighlights(config[deps.getHostMode()]),
    );
    const [pickerTarget, setPickerTarget] = React.useState<PickerTarget | null>(null);
    const [pickerAnchor, setPickerAnchor] = React.useState<HTMLElement | null>(null);
    const [pasteOpen, setPasteOpen] = React.useState(false);
    const [pasteDraft, setPasteDraft] = React.useState("");
    const [status, setStatus] = React.useState<{
      text: string;
      isError: boolean;
      undoConfig?: CustomColorsConfig | undefined;
    } | null>(null);

    const bgSwatchesRef = React.useRef<(HTMLButtonElement | null)[]>([]);
    const convSwatchesRef = React.useRef<(HTMLButtonElement | null)[]>([]);
    const accentSwatchesRef = React.useRef<(HTMLButtonElement | null)[]>([]);
    const highlightButtonsRef = React.useRef<
      Partial<Record<HighlightKey, HTMLButtonElement | null>>
    >({});
    const pasteInputRef = React.useRef<HTMLInputElement | null>(null);

    // Sync status & Undo button whenever resetAll is triggered (button or shortcut).
    React.useEffect(() => {
      return deps.store.subscribeReset((previous) => {
        setPickerTarget(null);
        setPickerAnchor(null);
        setStatus({
          text: "Restored Buzz default colors.",
          isError: false,
          undoConfig: previous,
        });
      });
    }, []);

    const bgPresets = BACKGROUND_PRESETS[editMode];
    const convPresets = CONVERSATION_PRESETS[editMode];
    const accentPresets = ACCENT_PRESETS[editMode];
    const hostAccentHex = deps.getHostAccentHex(editMode);
    const resolved = resolveModePreview(palette, editMode, hostAccentHex);

    const bgIsCustom =
      palette.background !== null &&
      !bgPresets.some(
        (preset) => preset.hex?.toUpperCase() === palette.background?.toUpperCase(),
      );
    const convIsCustom =
      palette.conversation !== null &&
      !convPresets.some(
        (preset) =>
          preset.hex?.toUpperCase() === palette.conversation?.toUpperCase(),
      );
    const accentIsCustom =
      palette.accent !== null &&
      !accentPresets.some(
        (preset) => preset.hex?.toUpperCase() === palette.accent?.toUpperCase(),
      );

    const activeBgIndex = bgIsCustom
      ? bgPresets.length
      : Math.max(
          0,
          bgPresets.findIndex((p) =>
            p.hex === null
              ? palette.background === null
              : p.hex.toUpperCase() === palette.background?.toUpperCase(),
          ),
        );

    const activeConvIndex = convIsCustom
      ? convPresets.length
      : Math.max(
          0,
          convPresets.findIndex((p) =>
            p.hex === null
              ? palette.conversation === null
              : p.hex.toUpperCase() === palette.conversation?.toUpperCase(),
          ),
        );

    const activeAccentIndex = accentIsCustom
      ? accentPresets.length
      : accentPresets.findIndex((p) =>
          palette.accent === null
            ? p.hex?.toUpperCase() === hostAccentHex.toUpperCase()
            : p.hex?.toUpperCase() === palette.accent.toUpperCase(),
        );

    const closePicker = React.useCallback(() => {
      const returnTarget = pickerAnchor;
      setPickerTarget(null);
      setPickerAnchor(null);
      if (returnTarget && returnTarget.isConnected) {
        returnTarget.focus();
      }
    }, [pickerAnchor]);

    const openPicker = (target: PickerTarget, anchor: HTMLElement) => {
      setPickerTarget(target);
      setPickerAnchor(anchor);
    };

    const handleSwatchRadioKeyDown = (
      event: { key: string; preventDefault(): void },
      index: number,
      total: number,
      refs: { current: (HTMLButtonElement | null)[] },
      onSelectIndex: (nextIndex: number, button: HTMLButtonElement | null) => void,
    ) => {
      let next = index;
      if (event.key === "ArrowRight" || event.key === "ArrowDown") {
        next = (index + 1) % total;
      } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
        next = (index - 1 + total) % total;
      } else if (event.key === "Home") {
        next = 0;
      } else if (event.key === "End") {
        next = total - 1;
      } else {
        return;
      }
      event.preventDefault();
      const btn = refs.current[next] ?? null;
      btn?.focus();
      onSelectIndex(next, btn);
    };

    const handleCopy = async () => {
      const payload = serializeColorsForCopy(config);
      const ok = await deps.writeClipboard(payload);
      if (ok) {
        setStatus({ text: "Copied colors to clipboard.", isError: false });
        deps.notify?.("Copied colors");
      } else {
        setPasteDraft(payload);
        setPasteOpen(true);
        setStatus({
          text: "Clipboard access was unavailable. Copy the text from the box below.",
          isError: false,
        });
      }
    };

    const applyPastedText = (text: string) => {
      const parsed = parseCopiedColors(text, config.recent);
      if (!parsed.ok) {
        setStatus({ text: parsed.error, isError: true });
        return false;
      }
      deps.store.replaceAll(parsed.config);
      setPasteOpen(false);
      setPasteDraft("");
      setStatus({ text: "Applied pasted colors.", isError: false });
      deps.notify?.("Applied pasted colors");
      return true;
    };

    const handlePasteClick = async () => {
      const clipText = await deps.readClipboard();
      if (clipText !== null && clipText.trim().length > 0) {
        const applied = applyPastedText(clipText);
        if (applied) return;
      }
      setPasteOpen(true);
      setTimeout(() => pasteInputRef.current?.focus(), 0);
    };

    const handleReset = () => {
      const previous = deps.store.resetAll();
      deps.notify?.("Restored Buzz default colors", () => {
        deps.store.replaceAll(previous);
        setStatus({ text: "Restored your previous colors.", isError: false });
      });
    };

    // Determine picker metadata when open
    let pickerValue = resolved.bgApp;
    let pickerLabel = "Background color";
    let pickerSurfaceForWarning:
      | { surfaces: readonly string[]; minContrast: number }
      | undefined;
    let pickerCanFollowAccent = false;
    let pickerOnFollowAccent: (() => void) | undefined;
    let pickerOnChange: (hex: string, commit?: boolean) => void = () => {};

    if (pickerTarget?.kind === "background") {
      pickerValue = palette.background ?? resolved.bgApp;
      pickerLabel = `${editMode === "dark" ? "Dark" : "Light"} background color`;
      pickerOnChange = (hex, commit) =>
        deps.store.setBackground(editMode, hex, commit);
    } else if (pickerTarget?.kind === "conversation") {
      pickerValue = palette.conversation ?? resolved.conversationSurface;
      pickerLabel = `${editMode === "dark" ? "Dark" : "Light"} conversation color`;
      pickerOnChange = (hex, commit) =>
        deps.store.setConversation(editMode, hex, commit);
    } else if (pickerTarget?.kind === "accent") {
      pickerValue = palette.accent ?? resolved.accentHex;
      pickerLabel = `${editMode === "dark" ? "Dark" : "Light"} accent color`;
      pickerSurfaceForWarning = {
        surfaces: getAccentCheckSurfaces(resolved, palette),
        minContrast: 3.0,
      };
      pickerOnChange = (hex, commit) => deps.store.setAccent(editMode, hex, commit);
    } else if (pickerTarget?.kind === "highlight") {
      const def = HIGHLIGHTS.find((h) => h.key === pickerTarget.key)!;
      const currentOverride = palette.highlights[def.key];
      pickerValue =
        currentOverride ??
        (def.key === "links"
          ? resolved.conversationLinkColor
          : resolved.accentHex);
      pickerLabel = `${def.label} color`;
      pickerSurfaceForWarning = {
        surfaces: getHighlightCheckSurfaces(def.key, resolved),
        minContrast: def.minContrast,
      };
      pickerCanFollowAccent = currentOverride !== null;
      pickerOnFollowAccent = () => deps.store.setHighlight(editMode, def.key, null);
      pickerOnChange = (hex, commit) =>
        deps.store.setHighlight(editMode, def.key, hex, commit);
    }

    const anyCustom = isAnyCustomized(config);
    const modeHasHighlights = hasCustomHighlights(palette);

    return (
      <section className="bcc-root" aria-labelledby="bcc-heading">
        <div className="bcc-header">
          <div className="bcc-header-title-wrap">
            <h2 id="bcc-heading" className="bcc-title">
              Colors
            </h2>
            <p className="bcc-subtitle">One set for each mode</p>
          </div>

          <div
            className="bcc-mode-switch"
            role="radiogroup"
            aria-label="Color set to edit"
          >
            {(["light", "dark"] as const).map((m) => {
              const selected = editMode === m;
              return (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  tabIndex={selected ? 0 : -1}
                  className="bcc-mode-btn"
                  onClick={() => {
                    userPickedModeRef.current = true;
                    setEditMode(m);
                    setPickerTarget(null);
                  }}
                  onKeyDown={(event) => {
                    if (
                      event.key === "ArrowLeft" ||
                      event.key === "ArrowRight"
                    ) {
                      event.preventDefault();
                      userPickedModeRef.current = true;
                      const nextMode: ColorMode = m === "light" ? "dark" : "light";
                      setEditMode(nextMode);
                      setPickerTarget(null);
                    }
                  }}
                >
                  {m === "light" ? "Light" : "Dark"}
                </button>
              );
            })}
          </div>
        </div>

        <div className="bcc-card">
          <div className="bcc-controls-col">
            {/* Background row */}
            <div className="bcc-section">
              <div>
                <h3 className="bcc-section-label">Background</h3>
                <p className="bcc-section-hint">The window and the sidebar.</p>
              </div>
              <div
                className="bcc-swatch-row"
                role="radiogroup"
                aria-label={`${editMode === "dark" ? "Dark" : "Light"} background color`}
              >
                {bgPresets.map((preset, idx) => {
                  const checked = activeBgIndex === idx;
                  return (
                    <button
                      key={preset.id}
                      ref={(el) => {
                        bgSwatchesRef.current[idx] = el;
                      }}
                      type="button"
                      role="radio"
                      aria-checked={checked}
                      aria-label={`${preset.label} background${preset.hex ? ` (${preset.hex})` : ""}`}
                      title={preset.label}
                      tabIndex={checked ? 0 : -1}
                      className="bcc-swatch"
                      onClick={() => {
                        deps.store.setBackground(editMode, preset.hex);
                        setPickerTarget(null);
                      }}
                      onKeyDown={(event) =>
                        handleSwatchRadioKeyDown(
                          event,
                          idx,
                          bgPresets.length + 1,
                          bgSwatchesRef,
                          (nextIdx) => {
                            if (nextIdx < bgPresets.length) {
                              deps.store.setBackground(
                                editMode,
                                bgPresets[nextIdx].hex,
                              );
                            }
                          },
                        )
                      }
                    >
                      <span
                        className="bcc-swatch-inner"
                        style={{ backgroundColor: preset.previewHex }}
                      />
                    </button>
                  );
                })}

                <button
                  ref={(el) => {
                    bgSwatchesRef.current[bgPresets.length] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={bgIsCustom}
                  aria-label={
                    bgIsCustom && palette.background
                      ? `Custom background color ${palette.background}, open color picker`
                      : "Choose custom background color"
                  }
                  title={
                    bgIsCustom && palette.background
                      ? `Custom (${palette.background})`
                      : "Choose any background color"
                  }
                  tabIndex={bgIsCustom ? 0 : -1}
                  className={
                    bgIsCustom ? "bcc-swatch" : "bcc-swatch bcc-swatch-plus"
                  }
                  onClick={(event) =>
                    openPicker({ kind: "background" }, event.currentTarget)
                  }
                  onKeyDown={(event) =>
                    handleSwatchRadioKeyDown(
                      event,
                      bgPresets.length,
                      bgPresets.length + 1,
                      bgSwatchesRef,
                      (nextIdx) => {
                        if (nextIdx < bgPresets.length) {
                          deps.store.setBackground(
                            editMode,
                            bgPresets[nextIdx].hex,
                          );
                        }
                      },
                    )
                  }
                >
                  {bgIsCustom && palette.background ? (
                    <span
                      className="bcc-swatch-inner"
                      style={{ backgroundColor: palette.background }}
                    />
                  ) : (
                    <span aria-hidden="true">+</span>
                  )}
                </button>
              </div>
            </div>

            {/* Conversation row */}
            <div className="bcc-section">
              <div>
                <h3 className="bcc-section-label">Conversation</h3>
                <p className="bcc-section-hint">
                  Behind messages in channels, DMs and replies.
                </p>
              </div>
              <div
                className="bcc-swatch-row"
                role="radiogroup"
                aria-label={`${editMode === "dark" ? "Dark" : "Light"} conversation color`}
              >
                {convPresets.map((preset, idx) => {
                  const checked = activeConvIndex === idx;
                  const swatchFill =
                    preset.hex === null ? resolved.surfacePanel : preset.previewHex;
                  return (
                    <button
                      key={preset.id}
                      ref={(el) => {
                        convSwatchesRef.current[idx] = el;
                      }}
                      type="button"
                      role="radio"
                      aria-checked={checked}
                      aria-label={
                        preset.hex === null
                          ? `Same as background (${resolved.surfacePanel})`
                          : `${preset.label} conversation (${preset.hex})`
                      }
                      title={preset.label}
                      tabIndex={checked ? 0 : -1}
                      className="bcc-swatch"
                      onClick={() => {
                        deps.store.setConversation(editMode, preset.hex);
                        setPickerTarget(null);
                      }}
                      onKeyDown={(event) =>
                        handleSwatchRadioKeyDown(
                          event,
                          idx,
                          convPresets.length + 1,
                          convSwatchesRef,
                          (nextIdx) => {
                            if (nextIdx < convPresets.length) {
                              deps.store.setConversation(
                                editMode,
                                convPresets[nextIdx].hex,
                              );
                            }
                          },
                        )
                      }
                    >
                      <span
                        className="bcc-swatch-inner"
                        style={{ backgroundColor: swatchFill }}
                      />
                    </button>
                  );
                })}

                <button
                  ref={(el) => {
                    convSwatchesRef.current[convPresets.length] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={convIsCustom}
                  aria-label={
                    convIsCustom && palette.conversation
                      ? `Custom conversation color ${palette.conversation}, open color picker`
                      : "Choose custom conversation color"
                  }
                  title={
                    convIsCustom && palette.conversation
                      ? `Custom (${palette.conversation})`
                      : "Choose any conversation color"
                  }
                  tabIndex={convIsCustom ? 0 : -1}
                  className={
                    convIsCustom ? "bcc-swatch" : "bcc-swatch bcc-swatch-plus"
                  }
                  onClick={(event) =>
                    openPicker({ kind: "conversation" }, event.currentTarget)
                  }
                  onKeyDown={(event) =>
                    handleSwatchRadioKeyDown(
                      event,
                      convPresets.length,
                      convPresets.length + 1,
                      convSwatchesRef,
                      (nextIdx) => {
                        if (nextIdx < convPresets.length) {
                          deps.store.setConversation(
                            editMode,
                            convPresets[nextIdx].hex,
                          );
                        }
                      },
                    )
                  }
                >
                  {convIsCustom && palette.conversation ? (
                    <span
                      className="bcc-swatch-inner"
                      style={{ backgroundColor: palette.conversation }}
                    />
                  ) : (
                    <span aria-hidden="true">+</span>
                  )}
                </button>
              </div>
            </div>

            {/* Accent row */}
            <div className="bcc-section">
              <div>
                <h3 className="bcc-section-label">Accent</h3>
                <p className="bcc-section-hint">
                  Your messages, Send and selected rows.
                </p>
              </div>
              <div
                className="bcc-swatch-row"
                role="radiogroup"
                aria-label={`${editMode === "dark" ? "Dark" : "Light"} accent color`}
              >
                {accentPresets.map((preset, idx) => {
                  const checked = activeAccentIndex === idx;
                  const tabActive =
                    activeAccentIndex === -1 ? idx === 0 : checked;
                  return (
                    <button
                      key={preset.id}
                      ref={(el) => {
                        accentSwatchesRef.current[idx] = el;
                      }}
                      type="button"
                      role="radio"
                      aria-checked={checked}
                      aria-label={`${preset.label} accent (${preset.previewHex})`}
                      title={preset.label}
                      tabIndex={tabActive ? 0 : -1}
                      className="bcc-swatch"
                      onClick={() => {
                        deps.store.setAccent(editMode, preset.hex);
                        setPickerTarget(null);
                      }}
                      onKeyDown={(event) =>
                        handleSwatchRadioKeyDown(
                          event,
                          idx,
                          accentPresets.length + 1,
                          accentSwatchesRef,
                          (nextIdx) => {
                            if (nextIdx < accentPresets.length) {
                              deps.store.setAccent(
                                editMode,
                                accentPresets[nextIdx].hex,
                              );
                            }
                          },
                        )
                      }
                    >
                      <span
                        className="bcc-swatch-inner"
                        style={{ backgroundColor: preset.previewHex }}
                      />
                    </button>
                  );
                })}

                <button
                  ref={(el) => {
                    accentSwatchesRef.current[accentPresets.length] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={accentIsCustom}
                  aria-label={
                    accentIsCustom && palette.accent
                      ? `Custom accent color ${palette.accent}, open color picker`
                      : "Choose custom accent color"
                  }
                  title={
                    accentIsCustom && palette.accent
                      ? `Custom (${palette.accent})`
                      : "Choose any accent color"
                  }
                  tabIndex={accentIsCustom ? 0 : -1}
                  className={
                    accentIsCustom ? "bcc-swatch" : "bcc-swatch bcc-swatch-plus"
                  }
                  onClick={(event) =>
                    openPicker({ kind: "accent" }, event.currentTarget)
                  }
                  onKeyDown={(event) =>
                    handleSwatchRadioKeyDown(
                      event,
                      accentPresets.length,
                      accentPresets.length + 1,
                      accentSwatchesRef,
                      (nextIdx) => {
                        if (nextIdx < accentPresets.length) {
                          deps.store.setAccent(
                            editMode,
                            accentPresets[nextIdx].hex,
                          );
                        }
                      },
                    )
                  }
                >
                  {accentIsCustom && palette.accent ? (
                    <span
                      className="bcc-swatch-inner"
                      style={{ backgroundColor: palette.accent }}
                    />
                  ) : (
                    <span aria-hidden="true">+</span>
                  )}
                </button>
              </div>

              {resolved.accentWarning && (
                <div className="bcc-warning-banner" role="status">
                  <span>
                    {resolved.accentWarning.fixMode === "highlights"
                      ? "One accent can’t stay readable on both backgrounds"
                      : resolved.hasCustomConversation &&
                          resolved.accentWarning.surfaceHex !== resolved.bgApp
                        ? "Hard to see on this conversation"
                        : "Hard to see on this background"}{" "}
                    ({formatContrast(resolved.accentWarning.ratio)}).
                  </span>
                  <button
                    type="button"
                    className="bcc-fix-btn"
                    onClick={() => {
                      const warning = resolved.accentWarning!;
                      deps.store.applyAccentFix(editMode, warning);
                      if (warning.fixMode === "highlights") {
                        setHighlightsOpen(true);
                        const labels = warning.affectedKeys
                          .map((k) =>
                            HIGHLIGHTS.find((h) => h.key === k)?.label.toLowerCase(),
                          )
                          .filter(Boolean)
                          .join(", ");
                        setStatus({
                          text: `Adjusted ${labels} for clearer contrast while keeping your other colors.`,
                          isError: false,
                        });
                      } else {
                        setStatus({
                          text: `Updated accent to ${warning.suggestedHex} for clearer contrast.`,
                          isError: false,
                        });
                      }
                      const customBtn = accentSwatchesRef.current[accentPresets.length];
                      customBtn?.focus();
                    }}
                  >
                    {resolved.accentWarning.fixMode === "highlights"
                      ? "Adjust affected highlights"
                      : "Use a clearer shade"}
                  </button>
                </div>
              )}
            </div>

            {/* Highlights row (collapsible -> 5 numbered items) */}
            <div className="bcc-section">
              <div className="bcc-section-head">
                <div>
                  <h3 className="bcc-section-label">Highlights</h3>
                  <p className="bcc-section-hint">
                    {highlightsOpen
                      ? "Numbers match the preview."
                      : "Give any of five places its own color."}
                  </p>
                </div>

                {!highlightsOpen ? (
                  <button
                    type="button"
                    className="bcc-pill-btn"
                    aria-expanded={false}
                    onClick={() => setHighlightsOpen(true)}
                  >
                    Set each one
                  </button>
                ) : (
                  <button
                    type="button"
                    className="bcc-pill-btn"
                    aria-expanded={true}
                    onClick={() => {
                      if (modeHasHighlights) {
                        deps.store.resetHighlightsToAccent(editMode);
                        setStatus({
                          text: "All five highlights now follow the accent.",
                          isError: false,
                        });
                      } else {
                        setHighlightsOpen(false);
                      }
                    }}
                  >
                    Use the accent for all
                  </button>
                )}
              </div>

              {highlightsOpen && (
                <div className="bcc-highlights-list">
                  {HIGHLIGHTS.map((def) => {
                    const customHex = palette.highlights[def.key];
                    const effectiveHex =
                      customHex ??
                      (def.key === "links"
                        ? resolved.conversationLinkColor
                        : resolved.accentHex);
                    const warning = resolved.warnings[def.key];
                    const isConversationRole =
                      def.key === "ownMessages" ||
                      def.key === "sendButton" ||
                      def.key === "links";

                    return (
                      <div key={def.key} className="bcc-highlight-item">
                        <div className="bcc-highlight-row">
                          <span className="bcc-highlight-name">
                            <span className="bcc-num-badge" aria-hidden="true">
                              {def.number}
                            </span>
                            <span>{def.label}</span>
                          </span>

                          <button
                            ref={(el) => {
                              highlightButtonsRef.current[def.key] = el;
                            }}
                            type="button"
                            className="bcc-row-picker-btn"
                            aria-label={`${def.label}: ${customHex ?? "Accent"}, choose color`}
                            aria-haspopup="dialog"
                            onClick={(event) =>
                              openPicker(
                                { kind: "highlight", key: def.key },
                                event.currentTarget,
                              )
                            }
                          >
                            <span className="bcc-row-picker-left">
                              <span
                                className="bcc-row-dot"
                                style={{ backgroundColor: effectiveHex }}
                                aria-hidden="true"
                              />
                              <span>{customHex ?? "Accent"}</span>
                            </span>
                            <span aria-hidden="true">⌄</span>
                          </button>
                        </div>

                        {warning && (
                          <div className="bcc-warning-banner" role="status">
                            <span>
                              {resolved.hasCustomConversation && isConversationRole
                                ? "Hard to see on this conversation"
                                : "Hard to see on this background"}{" "}
                              ({formatContrast(warning.ratio)}).
                            </span>
                            <button
                              type="button"
                              className="bcc-fix-btn"
                              onClick={() => {
                                deps.store.setHighlight(
                                  editMode,
                                  def.key,
                                  warning.suggestedHex,
                                  true,
                                );
                                setStatus({
                                  text: `Updated ${def.label.toLowerCase()} to ${warning.suggestedHex} for clearer contrast.`,
                                  isError: false,
                                });
                                highlightButtonsRef.current[def.key]?.focus();
                              }}
                            >
                              Use a clearer shade
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer actions */}
            <div className="bcc-footer">
              <div className="bcc-footer-left">
                <button
                  type="button"
                  className="bcc-text-btn"
                  onClick={() => void handleCopy()}
                >
                  Copy colors
                </button>
                <button
                  type="button"
                  className="bcc-text-btn"
                  onClick={() => void handlePasteClick()}
                >
                  Paste colors
                </button>
              </div>

              <button
                type="button"
                className="bcc-text-btn"
                disabled={!anyCustom}
                title="Shortcut: Cmd/Ctrl+Shift+0"
                onClick={handleReset}
              >
                Reset to Buzz colors
              </button>
            </div>

            {pasteOpen && (
              <div className="bcc-paste-box">
                <label className="bcc-section-hint" htmlFor="bcc-paste-field">
                  Paste copied Buzz colors below:
                </label>
                <div className="bcc-paste-row">
                  <input
                    id="bcc-paste-field"
                    ref={pasteInputRef}
                    type="text"
                    className="bcc-paste-input"
                    value={pasteDraft}
                    placeholder='{"buzzColors":1,"light":{...},"dark":{...}}'
                    onChange={(event) => setPasteDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        applyPastedText(pasteDraft);
                      } else if (event.key === "Escape") {
                        setPasteOpen(false);
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="bcc-pill-btn"
                    onClick={() => applyPastedText(pasteDraft)}
                  >
                    Apply
                  </button>
                  <button
                    type="button"
                    className="bcc-text-btn"
                    onClick={() => {
                      setPasteOpen(false);
                      setPasteDraft("");
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {status && (
              <div className="bcc-status-row">
                <p
                  className={`bcc-status-msg${status.isError ? " bcc-status-error" : ""}`}
                  role={status.isError ? "alert" : "status"}
                  aria-live="polite"
                >
                  {status.text}
                </p>
                {status.undoConfig && (
                  <button
                    type="button"
                    className="bcc-undo-btn"
                    onClick={() => {
                      const prev = status.undoConfig;
                      if (prev) {
                        deps.store.replaceAll(prev);
                        setStatus({
                          text: "Restored your previous colors.",
                          isError: false,
                        });
                      }
                    }}
                  >
                    Undo
                  </button>
                )}
              </div>
            )}
          </div>

          <Preview
            mode={editMode}
            resolved={resolved}
            showNumbers={highlightsOpen}
          />
        </div>

        {pickerTarget && (
          <PickerPopover
            label={pickerLabel}
            value={pickerValue}
            anchorEl={pickerAnchor}
            recent={config.recent}
            surfaceForWarning={pickerSurfaceForWarning}
            canFollowAccent={pickerCanFollowAccent}
            onFollowAccent={pickerOnFollowAccent}
            onChange={pickerOnChange}
            onCommitRecent={(hex) => deps.store.recordRecent(hex)}
            onClose={closePicker}
          />
        )}
      </section>
    );
  };
}

import type { Context } from "@buzz/author";
import {
  bestInk,
  clamp,
  contrastRatio,
  formatContrast,
  hexToHsv,
  hsvToHex,
  parseHex,
  type Hsv,
} from "./color";

type BuzzReact = Context["react"];

export interface PickerPopoverProps {
  label: string;
  value: string;
  anchorEl: HTMLElement | null;
  recent: readonly string[];
  /** When set, shows contrast of this accent or highlight color against its target surface(s). */
  surfaceForWarning?: { surfaces: readonly string[]; minContrast: number } | undefined;
  /** Optional button to reset a highlight back to following the accent. */
  canFollowAccent?: boolean | undefined;
  onFollowAccent?: (() => void) | undefined;
  onChange: (hex: string, commitRecent?: boolean) => void;
  onCommitRecent?: ((hex: string) => void) | undefined;
  onClose: () => void;
}

interface EyeDropperCtor {
  new (): { open(): Promise<{ sRGBHex: string }> };
}

function getEyeDropper(): EyeDropperCtor | null {
  if (typeof window === "undefined") return null;
  const ctor = (window as unknown as { EyeDropper?: EyeDropperCtor }).EyeDropper;
  return typeof ctor === "function" ? ctor : null;
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const nodes = container.querySelectorAll<HTMLElement>(
    'button:not([disabled]), input:not([disabled]):not([type="hidden"]), [tabindex]:not([tabindex="-1"])',
  );
  return Array.from(nodes).filter((el) => {
    const style = window.getComputedStyle(el);
    return style.visibility !== "hidden" && style.display !== "none";
  });
}

export function createPickerPopover(React: BuzzReact) {
  return function PickerPopover({
    label,
    value,
    anchorEl,
    recent,
    surfaceForWarning,
    canFollowAccent,
    onFollowAccent,
    onChange,
    onCommitRecent,
    onClose,
  }: PickerPopoverProps) {
    const popoverRef = React.useRef<HTMLDivElement | null>(null);
    const shadeRef = React.useRef<HTMLDivElement | null>(null);
    const hueRef = React.useRef<HTMLDivElement | null>(null);
    const [hsv, setHsv] = React.useState<Hsv>(() => hexToHsv(value));
    const [hexText, setHexText] = React.useState<string>(value.toUpperCase());
    const [hexError, setHexError] = React.useState<string | null>(null);
    const [pos, setPos] = React.useState<{ top: number; left: number }>({
      top: 80,
      left: 80,
    });
    const lastAppliedRef = React.useRef<string>(value.toUpperCase());
    const initialValueRef = React.useRef<string>(value.toUpperCase());
    const pendingRecentRef = React.useRef<string | null>(null);

    const flushRecent = React.useCallback(() => {
      const pending = pendingRecentRef.current;
      if (pending && pending !== initialValueRef.current) {
        onCommitRecent?.(pending);
        initialValueRef.current = pending;
      }
      pendingRecentRef.current = null;
    }, [onCommitRecent]);

    const handleClose = React.useCallback(() => {
      flushRecent();
      onClose();
    }, [flushRecent, onClose]);

    // Keep HSV and text field in sync when external value changes (e.g., clearer shade or recent click).
    React.useEffect(() => {
      const upper = value.toUpperCase();
      if (upper !== lastAppliedRef.current) {
        lastAppliedRef.current = upper;
        const parsedHsv = hexToHsv(upper);
        setHsv((prev) => ({
          h: parsedHsv.s < 0.005 ? prev.h : parsedHsv.h,
          s: parsedHsv.s,
          v: parsedHsv.v,
        }));
        setHexText(upper);
        setHexError(null);
      }
    }, [value]);

    // Position the popover anchored to trigger while clamping safely inside the viewport.
    const updatePosition = React.useCallback(() => {
      if (typeof window === "undefined") return;
      const pop = popoverRef.current;
      const rect = anchorEl?.getBoundingClientRect();
      const popW = pop?.offsetWidth || 288;
      const popH = pop?.offsetHeight || 340;
      const margin = 12;
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      let left = rect ? rect.left + rect.width / 2 - popW / 2 : (vw - popW) / 2;
      left = clamp(left, margin, Math.max(margin, vw - popW - margin));

      let top = rect ? rect.bottom + 8 : (vh - popH) / 2;
      if (top + popH > vh - margin && rect && rect.top - popH - 8 >= margin) {
        top = rect.top - popH - 8;
      }
      top = clamp(top, margin, Math.max(margin, vh - popH - margin));
      setPos({ top, left });
    }, [anchorEl]);

    React.useLayoutEffect(() => {
      updatePosition();
      window.addEventListener("resize", updatePosition);
      window.addEventListener("scroll", updatePosition, true);
      return () => {
        window.removeEventListener("resize", updatePosition);
        window.removeEventListener("scroll", updatePosition, true);
      };
    }, [updatePosition]);

    // Close on Escape (returning focus to trigger), trap Tab within dialog, or close on outside pointerdown.
    React.useEffect(() => {
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          handleClose();
          return;
        }
        if (event.key === "Tab" && popoverRef.current) {
          const focusables = getFocusableElements(popoverRef.current);
          if (focusables.length === 0) return;
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          const active = document.activeElement as HTMLElement | null;
          if (!active || !popoverRef.current.contains(active)) {
            event.preventDefault();
            first.focus();
          } else if (event.shiftKey && active === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && active === last) {
            event.preventDefault();
            first.focus();
          }
        }
      };
      const onPointerDown = (event: PointerEvent) => {
        const target = event.target as Node | null;
        if (!target) return;
        if (popoverRef.current?.contains(target)) return;
        if (anchorEl?.contains(target)) return;
        handleClose();
      };
      document.addEventListener("keydown", onKeyDown, true);
      document.addEventListener("pointerdown", onPointerDown, true);
      return () => {
        document.removeEventListener("keydown", onKeyDown, true);
        document.removeEventListener("pointerdown", onPointerDown, true);
      };
    }, [anchorEl, handleClose]);

    // Focus shade square on open for smooth keyboard use.
    React.useEffect(() => {
      shadeRef.current?.focus();
    }, []);

    const applyHsv = React.useCallback(
      (next: Hsv, commitRecentNow = false) => {
        const clamped: Hsv = {
          h: ((next.h % 360) + 360) % 360,
          s: clamp(next.s, 0, 1),
          v: clamp(next.v, 0, 1),
        };
        const hex = hsvToHex(clamped);
        lastAppliedRef.current = hex;
        pendingRecentRef.current = commitRecentNow ? null : hex;
        if (commitRecentNow) initialValueRef.current = hex;
        setHsv(clamped);
        setHexText(hex);
        setHexError(null);
        onChange(hex, commitRecentNow);
      },
      [onChange],
    );

    const updateShadeFromPointer = (clientX: number, clientY: number, commit: boolean) => {
      const el = shadeRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const s = clamp((clientX - rect.left) / rect.width, 0, 1);
      const v = clamp(1 - (clientY - rect.top) / rect.height, 0, 1);
      applyHsv({ h: hsv.h, s, v }, commit);
    };

    const updateHueFromPointer = (clientX: number, commit: boolean) => {
      const el = hueRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
      applyHsv({ h: ratio * 360, s: hsv.s, v: hsv.v }, commit);
    };

    // Arrow-key nudges apply live without flooding Recent; final shade records on close.
    const handleShadeKeyDown = (event: {
      key: string;
      shiftKey: boolean;
      preventDefault(): void;
    }) => {
      const step = event.shiftKey ? 0.1 : 0.02;
      if (event.key === "ArrowRight") {
        event.preventDefault();
        applyHsv({ ...hsv, s: hsv.s + step }, false);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        applyHsv({ ...hsv, s: hsv.s - step }, false);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        applyHsv({ ...hsv, v: hsv.v + step }, false);
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        applyHsv({ ...hsv, v: hsv.v - step }, false);
      } else if (event.key === "Home") {
        event.preventDefault();
        applyHsv({ ...hsv, s: 0, v: 1 }, false);
      } else if (event.key === "End") {
        event.preventDefault();
        applyHsv({ ...hsv, s: 1, v: 0 }, false);
      }
    };

    const handleHueKeyDown = (event: {
      key: string;
      shiftKey: boolean;
      preventDefault(): void;
    }) => {
      const step = event.shiftKey ? 15 : 3;
      if (event.key === "ArrowRight" || event.key === "ArrowUp") {
        event.preventDefault();
        applyHsv({ ...hsv, h: (hsv.h + step) % 360 }, false);
      } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
        event.preventDefault();
        applyHsv({ ...hsv, h: (hsv.h - step + 360) % 360 }, false);
      } else if (event.key === "Home") {
        event.preventDefault();
        applyHsv({ ...hsv, h: 0 }, false);
      } else if (event.key === "End") {
        event.preventDefault();
        applyHsv({ ...hsv, h: 359 }, false);
      }
    };

    const commitHexText = (
      raw: string,
      showErrorIfIncomplete: boolean,
      commitRecentNow = false,
    ) => {
      setHexText(raw);
      const parsed = parseHex(raw);
      if (parsed.ok) {
        setHexError(null);
        const nextHsv = hexToHsv(parsed.hex);
        lastAppliedRef.current = parsed.hex;
        pendingRecentRef.current = commitRecentNow ? null : parsed.hex;
        if (commitRecentNow) initialValueRef.current = parsed.hex;
        setHsv((prev) => ({
          h: nextHsv.s < 0.005 ? prev.h : nextHsv.h,
          s: nextHsv.s,
          v: nextHsv.v,
        }));
        onChange(parsed.hex, commitRecentNow);
        return;
      }
      if (showErrorIfIncomplete) {
        setHexError(parsed.error);
      } else {
        // Show immediate error for invalid characters or lengths > 6, keep typing smooth for 1-5 valid hex chars.
        const stripped = raw.trim().replace(/^#/, "");
        if (/[^0-9a-fA-F]/.test(stripped) || stripped.length > 6) {
          setHexError(parsed.error);
        } else {
          setHexError(null);
        }
      }
    };

    const handleEyeDropper = async () => {
      const EyeDropper = getEyeDropper();
      if (!EyeDropper) return;
      try {
        const result = await new EyeDropper().open();
        const parsed = parseHex(result.sRGBHex);
        if (parsed.ok) {
          commitHexText(parsed.hex, true, true);
        }
      } catch {
        // User cancelled eyedropper.
      }
    };

    const pureHueHex = hsvToHex({ h: hsv.h, s: 1, v: 1 });
    const activeHex = value.toUpperCase();
    const ink = bestInk(activeHex);
    const inkLabel = ink === "#000000" ? "Black text" : "White text";
    const textRatio = contrastRatio(activeHex, ink);

    const highlightRatio =
      surfaceForWarning && surfaceForWarning.surfaces.length > 0
        ? Math.min(
            ...surfaceForWarning.surfaces.map((surface) =>
              contrastRatio(activeHex, surface),
            ),
          )
        : null;
    const isLowHighlight =
      surfaceForWarning !== undefined &&
      highlightRatio !== null &&
      highlightRatio < surfaceForWarning.minContrast;

    const hasEyeDropper = getEyeDropper() !== null;

    return (
      <div
        ref={popoverRef}
        className="bcc-popover"
        role="dialog"
        aria-modal="true"
        aria-label={`Choose ${label}`}
        style={{ top: `${pos.top}px`, left: `${pos.left}px` }}
      >
        {/* 2D Saturation / Brightness square */}
        <div
          ref={shadeRef}
          className="bcc-shade-area"
          tabIndex={0}
          role="slider"
          aria-label={`${label} shade and brightness`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(hsv.s * 100)}
          aria-valuetext={`Saturation ${Math.round(hsv.s * 100)}%, brightness ${Math.round(hsv.v * 100)}%, ${activeHex}`}
          style={{
            backgroundColor: pureHueHex,
            backgroundImage:
              "linear-gradient(to top, #000000, transparent), linear-gradient(to right, #ffffff, transparent)",
          }}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            updateShadeFromPointer(event.clientX, event.clientY, false);
          }}
          onPointerMove={(event) => {
            if (event.buttons === 0 && event.pressure === 0) return;
            updateShadeFromPointer(event.clientX, event.clientY, false);
          }}
          onPointerUp={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId);
            }
            updateShadeFromPointer(event.clientX, event.clientY, true);
          }}
          onKeyDown={handleShadeKeyDown}
        >
          <span
            className="bcc-shade-thumb"
            style={{
              left: `${hsv.s * 100}%`,
              top: `${(1 - hsv.v) * 100}%`,
              backgroundColor: activeHex,
            }}
          />
        </div>

        {/* 1D Hue slider */}
        <div
          ref={hueRef}
          className="bcc-hue-track"
          tabIndex={0}
          role="slider"
          aria-label={`${label} hue`}
          aria-valuemin={0}
          aria-valuemax={360}
          aria-valuenow={Math.round(hsv.h)}
          aria-valuetext={`${Math.round(hsv.h)} degrees`}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            updateHueFromPointer(event.clientX, false);
          }}
          onPointerMove={(event) => {
            if (event.buttons === 0 && event.pressure === 0) return;
            updateHueFromPointer(event.clientX, false);
          }}
          onPointerUp={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId);
            }
            updateHueFromPointer(event.clientX, true);
          }}
          onKeyDown={handleHueKeyDown}
        >
          <span
            className="bcc-hue-thumb"
            style={{
              left: `${(hsv.h / 360) * 100}%`,
              backgroundColor: pureHueHex,
            }}
          />
        </div>

        {/* Hex input + Pick from screen / native color panel */}
        <div className="bcc-hex-row">
          <label className="bcc-hex-field">
            <span className="bcc-sr-only">Hex color code for {label}</span>
            <span
              className="bcc-hex-chip"
              style={{ backgroundColor: activeHex }}
              aria-hidden="true"
            />
            <input
              type="text"
              className="bcc-hex-input"
              value={hexText}
              spellCheck={false}
              autoComplete="off"
              aria-invalid={hexError ? true : undefined}
              aria-describedby={hexError ? "bcc-hex-error-msg" : undefined}
              placeholder="#1475E1"
              onChange={(event) => commitHexText(event.target.value, false, false)}
              onPaste={(event) => {
                const pasted = event.clipboardData?.getData("text");
                if (typeof pasted === "string") {
                  event.preventDefault();
                  commitHexText(pasted, true, true);
                }
              }}
              onBlur={() => commitHexText(hexText, true, false)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  commitHexText(hexText, true, true);
                }
              }}
            />
          </label>

          {hasEyeDropper ? (
            <button
              type="button"
              className="bcc-icon-btn"
              aria-label="Pick a color from the screen"
              title="Pick from screen"
              onClick={() => void handleEyeDropper()}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m2 22 1-1h3l9-9" />
                <path d="M3 21v-3l9-9" />
                <path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z" />
              </svg>
            </button>
          ) : (
            <label
              className="bcc-icon-btn"
              title="Open system color picker"
              aria-label="Open system color picker"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m2 22 1-1h3l9-9" />
                <path d="M3 21v-3l9-9" />
                <path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z" />
              </svg>
              <input
                type="color"
                className="bcc-native-color-input"
                value={activeHex}
                aria-label="Open system color picker"
                onChange={(event) => commitHexText(event.target.value, true, false)}
              />
            </label>
          )}
        </div>

        {hexError && (
          <p id="bcc-hex-error-msg" className="bcc-hex-error" role="alert">
            {hexError}
          </p>
        )}

        {/* Recent colors */}
        {recent.length > 0 && (
          <div className="bcc-recent-wrap">
            <span className="bcc-recent-label">Recent</span>
            <div className="bcc-recent-row">
              {recent.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  className="bcc-recent-swatch"
                  style={{ backgroundColor: hex }}
                  aria-label={`Use recent color ${hex}`}
                  title={hex}
                  onClick={() => commitHexText(hex, true, true)}
                />
              ))}
            </div>
          </div>
        )}

        {/* Contrast status line + optional Follow accent */}
        <div className="bcc-popover-footer">
          <span className="bcc-contrast-line">
            {isLowHighlight && highlightRatio !== null ? (
              <>
                <span aria-hidden="true" style={{ color: "#b45309", fontWeight: 700 }}>
                  !
                </span>
                <span>
                  Hard to see on background ({formatContrast(highlightRatio)})
                </span>
              </>
            ) : (
              <>
                <span aria-hidden="true" style={{ color: "#1e6a49", fontWeight: 700 }}>
                  ✓
                </span>
                <span>
                  {inkLabel} on this color: {formatContrast(textRatio)}
                </span>
              </>
            )}
          </span>

          {canFollowAccent && onFollowAccent && (
            <button
              type="button"
              className="bcc-text-btn"
              onClick={() => {
                onFollowAccent();
                onClose();
              }}
            >
              Follow accent
            </button>
          )}
        </div>
      </div>
    );
  };
}

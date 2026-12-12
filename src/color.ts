// Color math, OKLCH ramp generation, WCAG 2.1 contrast, and hex validation.

export type ColorMode = "light" | "dark";

export interface Rgb {
  r: number; // 0..255
  g: number; // 0..255
  b: number; // 0..255
}

export interface Hsv {
  h: number; // 0..360
  s: number; // 0..1
  v: number; // 0..1
}

export interface Oklch {
  l: number; // 0..1
  c: number; // 0..~0.4
  h: number; // 0..360
}

export type HexParseResult =
  | { ok: true; hex: string }
  | { ok: false; error: string };

export const BLACK = "#000000";
export const WHITE = "#FFFFFF";

const HEX_3 = /^[0-9a-fA-F]{3}$/;
const HEX_6 = /^[0-9a-fA-F]{6}$/;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function parseHex(raw: string): HexParseResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: "Enter a 3- or 6-digit hex color (for example, #1475E1)." };
  }
  const stripped = trimmed.startsWith("#") ? trimmed.slice(1) : trimmed;
  if (HEX_3.test(stripped)) {
    const [r, g, b] = stripped.toUpperCase().split("");
    return { ok: true, hex: `#${r}${r}${g}${g}${b}${b}` };
  }
  if (HEX_6.test(stripped)) {
    return { ok: true, hex: `#${stripped.toUpperCase()}` };
  }
  if (/[^0-9a-fA-F]/.test(stripped)) {
    return { ok: false, error: "Use only hex digits 0–9 and A–F." };
  }
  return { ok: false, error: "Hex colors must be 3 or 6 digits (for example, #1475E1)." };
}

export function normalizeHexOrNull(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const parsed = parseHex(value);
  return parsed.ok ? parsed.hex : null;
}

export function hexToRgb(hex: string): Rgb {
  const clean = hex.startsWith("#") ? hex.slice(1) : hex;
  const full =
    clean.length === 3
      ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
      : clean;
  const num = Number.parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex({ r, g, b }: Rgb): string {
  const toByte = (v: number) =>
    clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0").toUpperCase();
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

export function rgbToHsv({ r, g, b }: Rgb): Hsv {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  let h = 0;
  if (delta > 0) {
    if (max === rn) h = 60 * (((gn - bn) / delta) % 6);
    else if (max === gn) h = 60 * ((bn - rn) / delta + 2);
    else h = 60 * ((rn - gn) / delta + 4);
  }
  if (h < 0) h += 360;
  const s = max === 0 ? 0 : delta / max;
  return { h, s, v: max };
}

export function hsvToRgb({ h, s, v }: Hsv): Rgb {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 1);
  const val = clamp(v, 0, 1);
  const c = val * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = val - c;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hue < 60) [r1, g1, b1] = [c, x, 0];
  else if (hue < 120) [r1, g1, b1] = [x, c, 0];
  else if (hue < 180) [r1, g1, b1] = [0, c, x];
  else if (hue < 240) [r1, g1, b1] = [0, x, c];
  else if (hue < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

export function hexToHsv(hex: string): Hsv {
  return rgbToHsv(hexToRgb(hex));
}

export function hsvToHex(hsv: Hsv): string {
  return rgbToHex(hsvToRgb(hsv));
}

// sRGB <-> Linear sRGB
function srgbChannelToLinear(c255: number): number {
  const c = c255 / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgbChannel(c: number): number {
  const clamped = clamp(c, 0, 1);
  const s =
    clamped <= 0.0031308
      ? 12.92 * clamped
      : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  return Math.round(s * 255);
}

// Linear sRGB <-> OKLab <-> OKLCH (Björn Ottosson exact matrices)
export function hexToOklch(hex: string): Oklch {
  const { r, g, b } = hexToRgb(hex);
  const lr = srgbChannelToLinear(r);
  const lg = srgbChannelToLinear(g);
  const lb = srgbChannelToLinear(b);

  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;

  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);

  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const a = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const bk = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;

  const C = Math.sqrt(a * a + bk * bk);
  let H = (Math.atan2(bk, a) * 180) / Math.PI;
  if (H < 0) H += 360;
  return { l: clamp(L, 0, 1), c: C, h: C < 1e-5 ? 0 : H };
}

function oklchToLinearRgb(l: number, c: number, h: number): [number, number, number] {
  const rad = (h * Math.PI) / 180;
  const a = c * Math.cos(rad);
  const bk = c * Math.sin(rad);

  const l_ = l + 0.3963377774 * a + 0.2158037573 * bk;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * bk;
  const s_ = l - 0.0894841775 * a - 1.291485548 * bk;

  const l3 = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;

  const r = +4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3;
  const g = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3;
  const b = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3;
  return [r, g, b];
}

function inSrgbGamut(r: number, g: number, b: number): boolean {
  const eps = 1e-4;
  return (
    r >= -eps &&
    r <= 1 + eps &&
    g >= -eps &&
    g <= 1 + eps &&
    b >= -eps &&
    b <= 1 + eps
  );
}

/** Converts OKLCH to sRGB hex, preserving L and H while binary-searching C into sRGB gamut. */
export function oklchToHex({ l, c, h }: Oklch): string {
  const L = clamp(l, 0, 1);
  if (L <= 0.001) return BLACK;
  if (L >= 0.999) return WHITE;
  const targetC = Math.max(0, c);
  const [r0, g0, b0] = oklchToLinearRgb(L, targetC, h);
  if (inSrgbGamut(r0, g0, b0)) {
    return rgbToHex({
      r: linearToSrgbChannel(r0),
      g: linearToSrgbChannel(g0),
      b: linearToSrgbChannel(b0),
    });
  }
  let lo = 0;
  let hi = targetC;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    const [rm, gm, bm] = oklchToLinearRgb(L, mid, h);
    if (inSrgbGamut(rm, gm, bm)) lo = mid;
    else hi = mid;
  }
  const [rf, gf, bf] = oklchToLinearRgb(L, lo, h);
  return rgbToHex({
    r: linearToSrgbChannel(rf),
    g: linearToSrgbChannel(gf),
    b: linearToSrgbChannel(bf),
  });
}

// WCAG 2.1 relative luminance and contrast ratio
export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const R = srgbChannelToLinear(r);
  const G = srgbChannelToLinear(g);
  const B = srgbChannelToLinear(b);
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

export function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

export function formatContrast(ratio: number): string {
  return `${(Math.floor(ratio * 10) / 10).toFixed(1)} to 1`;
}

/**
 * Always returns #000000 or #FFFFFF with WCAG contrast >= 4.5:1 against any color.
 * Prefers #FFFFFF whenever white already meets WCAG AA (>= 4.5:1), matching Buzz's
 * own cobalt (#1475E1) and magenta (#DF1E85) white-ink treatment.
 */
export function bestInk(bgHex: string): "#000000" | "#FFFFFF" {
  const whiteRatio = contrastRatio(bgHex, WHITE);
  if (whiteRatio >= 4.5) return WHITE;
  return contrastRatio(bgHex, BLACK) >= whiteRatio ? BLACK : WHITE;
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const t = clamp(weightB, 0, 1);
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex({
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  });
}

/**
 * Finds a softer ink shifted from primaryInk toward the surface hue while keeping
 * WCAG contrast >= minRatio against ALL provided surfaces.
 */
export function deriveReadableInk(
  surfaces: readonly string[],
  primaryInk: "#000000" | "#FFFFFF",
  desiredSoftness: number,
  minRatio = 4.55,
): string {
  const targetSurface = surfaces[0] ?? (primaryInk === BLACK ? WHITE : BLACK);
  const allPass = (candidate: string) =>
    surfaces.every((s) => contrastRatio(candidate, s) >= minRatio);

  if (!allPass(primaryInk)) return primaryInk;

  const fullCandidate = mixHex(primaryInk, targetSurface, desiredSoftness);
  if (allPass(fullCandidate)) return fullCandidate;

  let lo = 0;
  let hi = desiredSoftness;
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2;
    if (allPass(mixHex(primaryInk, targetSurface, mid))) lo = mid;
    else hi = mid;
  }
  return mixHex(primaryInk, targetSurface, lo);
}

/**
 * Keeps a derived surface hex on the same contrast polarity as primaryInk with
 * contrast >= minRatio, adjusting OKLCH lightness away from primaryInk if needed.
 */
export function ensureSurfaceContrast(
  surfaceHex: string,
  primaryInk: "#000000" | "#FFFFFF",
  minRatio = 4.6,
): string {
  if (contrastRatio(surfaceHex, primaryInk) >= minRatio) return surfaceHex;
  const base = hexToOklch(surfaceHex);
  const goLighter = primaryInk === BLACK;
  let lo = goLighter ? base.l : 0;
  let hi = goLighter ? 1 : base.l;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    const candidate = oklchToHex({ l: mid, c: base.c, h: base.h });
    if (contrastRatio(candidate, primaryInk) >= minRatio) {
      if (goLighter) hi = mid;
      else lo = mid;
    } else {
      if (goLighter) lo = mid;
      else hi = mid;
    }
  }
  return oklchToHex({ l: goLighter ? hi : lo, c: base.c, h: base.h });
}

/**
 * Derives a colored semantic ink (danger, success, warning, link, categorical)
 * in the seed color's OKLCH hue that meets >= minRatio against ALL provided
 * surfaces. If full chroma cannot hit minRatio on every surface, smoothly
 * blends toward primaryInk so hue stays recognizable without ever failing AA.
 */
export function deriveReadableColoredInk(
  seedHex: string,
  surfaces: readonly string[],
  primaryInk: "#000000" | "#FFFFFF",
  minRatio = 4.55,
): string {
  const allPass = (candidate: string) =>
    surfaces.every((s) => contrastRatio(candidate, s) >= minRatio);
  if (allPass(seedHex)) return seedHex.toUpperCase();

  const base = hexToOklch(seedHex);
  const goDarker = primaryInk === BLACK;

  let lo = goDarker ? 0 : base.l;
  let hi = goDarker ? base.l : 1;
  let found: string | null = null;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    const candidate = oklchToHex({ l: mid, c: base.c, h: base.h });
    if (allPass(candidate)) {
      found = candidate;
      if (goDarker) lo = mid;
      else hi = mid;
    } else {
      if (goDarker) hi = mid;
      else lo = mid;
    }
  }
  if (found) return found;

  // If even extreme lightness with full chroma falls short (e.g., on mid-gray or
  // complementary saturated surfaces), blend toward primaryInk until all surfaces pass.
  const extremeHue = oklchToHex({
    l: goDarker ? 0.14 : 0.92,
    c: base.c * 0.85,
    h: base.h,
  });
  if (!allPass(primaryInk)) return primaryInk;

  let mLo = 0;
  let mHi = 1;
  let blended: string = primaryInk;
  for (let i = 0; i < 18; i++) {
    const mid = (mLo + mHi) / 2;
    const cand = mixHex(extremeHue, primaryInk, mid);
    if (allPass(cand)) {
      blended = cand;
      mHi = mid;
    } else {
      mLo = mid;
    }
  }
  return blended;
}

/**
 * Derives a link color in the accent's hue that meets >= minRatio on every
 * provided surface.
 */
export function deriveReadableLinkColor(
  accentHex: string,
  surfaces: readonly string[],
  minRatio = 4.55,
): string {
  const primaryInk = bestInk(surfaces[0] ?? WHITE);
  return deriveReadableColoredInk(accentHex, surfaces, primaryInk, minRatio);
}

/**
 * Given a highlight color that is too close to its surface(s), returns a clearer
 * shade in the same OKLCH hue with contrast >= targetRatio against every surface
 * (falling back to >= minRatio when targetRatio cannot be met simultaneously).
 */
export function suggestClearerShadeMulti(
  highlightHex: string,
  surfaces: readonly string[],
  targetRatio: number,
  minRatio = targetRatio,
): string {
  const list = surfaces.length > 0 ? surfaces : [WHITE];
  const minContrastFor = (cand: string) =>
    Math.min(...list.map((s) => contrastRatio(cand, s)));
  if (minContrastFor(highlightHex) >= targetRatio) return highlightHex.toUpperCase();

  const base = hexToOklch(highlightHex);
  const surfaceOklch = hexToOklch(list[0]);
  const primaryInk = bestInk(list[0]);
  const preferLighter = primaryInk === WHITE;

  const searchDirection = (lighter: boolean, threshold: number): string | null => {
    let lo = lighter ? Math.max(base.l, surfaceOklch.l) : 0;
    let hi = lighter ? 1 : Math.min(base.l, surfaceOklch.l);
    let best: string | null = null;
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) / 2;
      const cand = oklchToHex({ l: mid, c: base.c, h: base.h });
      if (minContrastFor(cand) >= threshold) {
        best = cand;
        if (lighter) hi = mid;
        else lo = mid;
      } else {
        if (lighter) lo = mid;
        else hi = mid;
      }
    }
    return best;
  };

  // When surfaces span opposite polarities (e.g., light sidebar + dark conversation),
  // passing colors form a mid-tone interval or endpoint rather than a monotonic ray.
  const scanGrid = (chroma: number, threshold: number): string | null => {
    let bestHex: string | null = null;
    let bestDist = Infinity;
    for (let i = 0; i <= 96; i++) {
      const l = i / 96;
      const cand = oklchToHex({ l, c: chroma, h: base.h });
      if (minContrastFor(cand) >= threshold) {
        const dist = Math.abs(l - base.l);
        if (dist < bestDist) {
          bestDist = dist;
          bestHex = cand;
        }
      }
    }
    return bestHex;
  };

  const findForThreshold = (threshold: number): string | null => {
    const first = searchDirection(preferLighter, threshold);
    if (first) return first;
    const second = searchDirection(!preferLighter, threshold);
    if (second) return second;

    for (const chroma of [base.c, Math.min(base.c, 0.14), 0]) {
      const found = scanGrid(chroma, threshold);
      if (found) return found;
    }
    return null;
  };

  const atTarget = findForThreshold(targetRatio);
  if (atTarget) return atTarget;

  if (minRatio < targetRatio) {
    const atMin = findForThreshold(minRatio);
    if (atMin) return atMin;
  }

  // Fallback: maximize the worst-case contrast across all surfaces (including #000000 and #FFFFFF).
  let fallbackHex: string = deriveReadableColoredInk(
    highlightHex,
    list,
    primaryInk,
    targetRatio,
  );
  let bestMinRatio = minContrastFor(fallbackHex);
  for (let i = 0; i <= 96; i++) {
    const l = i / 96;
    for (const chroma of [base.c, Math.min(base.c, 0.14), 0]) {
      const cand = oklchToHex({ l, c: chroma, h: base.h });
      const minR = minContrastFor(cand);
      if (minR > bestMinRatio) {
        bestMinRatio = minR;
        fallbackHex = cand;
      }
    }
  }
  return fallbackHex;
}

/**
 * Given a highlight color that is too close to its surface, returns a clearer
 * shade in the same OKLCH hue with contrast >= targetRatio.
 */
export function suggestClearerShade(
  highlightHex: string,
  surfaceHex: string,
  targetRatio: number,
): string {
  return suggestClearerShadeMulti(highlightHex, [surfaceHex], targetRatio);
}

export interface AccentRamp {
  steps: readonly [
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
  ];
  contrast: "#000000" | "#FFFFFF";
  ink: "#000000" | "#FFFFFF";
  pressed: string;
  link: string;
  linkHover: string;
  usesDarkInk: boolean;
}

/** Generates a 12-step OKLCH accent ramp compatible with Buzz's tokens.css contract. */
export function generateAccentRamp(
  seedHex: string,
  mode: ColorMode,
  surfaceHex?: string,
): AccentRamp {
  const base = hexToOklch(seedHex);
  const isNeutral = base.c < 0.015;
  const hue = base.h;
  const c = isNeutral ? 0 : base.c;
  const isLight = mode === "light";

  // Steps 1–8 follow Buzz's 12-step ramp lightness curve in OKLCH.
  const lightStepsL = [0.99, 0.975, 0.945, 0.91, 0.875, 0.835, 0.785, 0.72];
  const darkStepsL = [0.165, 0.195, 0.24, 0.285, 0.33, 0.38, 0.44, 0.51];
  const chromaScale = [0.06, 0.11, 0.19, 0.28, 0.36, 0.45, 0.55, 0.68];

  const steps1to8 = (isLight ? lightStepsL : darkStepsL).map((l, idx) =>
    oklchToHex({ l, c: Math.min(c, 0.24) * chromaScale[idx], h: hue }),
  );

  // Step 9 is the exact picked color.
  const step9 = seedHex.toUpperCase();
  // Step 10 (hover) and pressed shift clearly off step 9 without getting muddy.
  const shiftDown = base.l > 0.35;
  const step10 = oklchToHex({
    l: clamp(base.l + (shiftDown ? -0.045 : 0.065), 0.08, 0.96),
    c: base.c,
    h: hue,
  });
  const pressed = oklchToHex({
    l: clamp(base.l + (shiftDown ? -0.09 : 0.12), 0.05, 0.98),
    c: base.c,
    h: hue,
  });

  // Steps 11–12 are readable text in the accent hue on the mode's tinted surfaces (steps 1-4).
  const step11 = deriveReadableLinkColor(
    oklchToHex({ l: isLight ? 0.42 : 0.82, c: Math.min(c, 0.18), h: hue }),
    [steps1to8[0], steps1to8[3]],
    4.6,
  );
  const step12 = deriveReadableLinkColor(
    oklchToHex({ l: isLight ? 0.26 : 0.94, c: Math.min(c, 0.12), h: hue }),
    [steps1to8[0], steps1to8[3]],
    7.0,
  );

  const ink = bestInk(step9);
  const refSurface = surfaceHex ?? (isLight ? WHITE : "#1A1A1A");
  const link = deriveReadableLinkColor(step9, [refSurface], 4.55);

  return {
    steps: [
      steps1to8[0],
      steps1to8[1],
      steps1to8[2],
      steps1to8[3],
      steps1to8[4],
      steps1to8[5],
      steps1to8[6],
      steps1to8[7],
      step9,
      step10,
      step11,
      step12,
    ],
    contrast: ink,
    ink,
    pressed,
    link,
    linkHover: steps1to8[2],
    usesDarkInk: ink === BLACK,
  };
}

export interface BackgroundLadder {
  bgApp: string;
  surfaceBase: string;
  surfacePanel: string;
  surfaceComposer: string;
  surfacePopover: string;
  surfaceInset: string;
  surfaceInsetSubtle: string;
  surfaceSheetCard: string;
  surfaceMessage: string;
  surfaceMessageHover: string;
  surfaceMessageRaised: string;
  surfaceMessageRaisedHover: string;
  surfaceSearchMatch: string;
  borderStandard: string;
  borderMessageThread: string;
  borderProminent: string;
  borderFocus: string;
  affordanceSubtle: string;
  affordanceSubtleHover: string;
  affordanceSubtlePressed: string;
  affordanceNavigationQuiet: string;
  affordanceRowHover: string;
  affordanceChrome: string;
  affordanceChromeHover: string;
  affordanceSelected: string;
  affordanceFloatingControl: string;
  affordanceFloatingControlHover: string;
  affordanceFloatingControlPressed: string;
  textStandard: string;
  textSubtle: string;
  textMetadata: string;
  textQuietControl: string;
  textUnavailable: string;
  textDisabled: string;
  textDanger: string;
  textCallLeave: string;
  textWarning: string;
  textSuccess: string;
  textSearchMatch: string;
  textCategoricalPurple: string;
  textCategoricalBlue: string;
  textCategoricalGreen: string;
  textCategoricalAmber: string;
  textNavigation: string;
  textNavigationUnread: string;
  textInverse: string;
  textureDotsColor: string;
  primaryInk: "#000000" | "#FFFFFF";
}

/**
 * Generates a cohesive Buzz surface and readable text ladder from any chosen
 * background hex. Every surface guarantees >= 4.5:1 contrast with primaryInk,
 * subtle text, metadata text, and all semantic status/categorical text tokens.
 */
export function generateBackgroundLadder(
  bgHex: string,
  _mode: ColorMode,
): BackgroundLadder {
  const bgApp = bgHex.toUpperCase();
  const base = hexToOklch(bgApp);
  const primaryInk = bestInk(bgApp);
  const isDarkSurface = primaryInk === WHITE;

  const step = (dl: number, chromaFactor = 0.85) => {
    const raw = oklchToHex({
      l: clamp(base.l + dl, 0.04, 0.995),
      c: base.c * chromaFactor,
      h: base.h,
    });
    return ensureSurfaceContrast(raw, primaryInk, 4.6);
  };

  // On light surfaces, lift the chat panel slightly brighter (or gently lighter),
  // and recess bubbles/controls slightly darker. On dark surfaces, lift panel & bubbles.
  const surfacePanel = isDarkSurface
    ? step(+0.045, 0.82)
    : base.l >= 0.975
      ? ensureSurfaceContrast(WHITE, primaryInk, 4.6)
      : step(+0.032, 0.65);

  const surfaceComposer = isDarkSurface ? step(+0.075, 0.78) : surfacePanel;
  const surfacePopover = isDarkSurface ? step(+0.085, 0.78) : surfacePanel;
  const surfaceInset = isDarkSurface ? step(+0.02, 0.9) : step(-0.022, 0.9);
  const surfaceInsetSubtle = isDarkSurface ? step(+0.032, 0.88) : step(-0.01, 0.82);
  const surfaceMessage = isDarkSurface ? step(+0.095, 0.72) : step(-0.048, 0.75);
  const surfaceMessageHover = isDarkSurface
    ? step(+0.118, 0.72)
    : step(-0.068, 0.75);
  const surfaceMessageRaised = isDarkSurface
    ? step(+0.125, 0.72)
    : surfaceMessage;
  const surfaceMessageRaisedHover = isDarkSurface
    ? step(+0.148, 0.72)
    : surfaceMessageHover;
  const surfaceSheetCard = mixHex(surfaceMessage, surfacePanel, 0.5);
  const surfaceSearchMatch = ensureSurfaceContrast(
    oklchToHex({
      l: isDarkSurface ? clamp(base.l + 0.14, 0.18, 0.42) : clamp(base.l - 0.05, 0.78, 0.95),
      c: 0.08,
      h: 82,
    }),
    primaryInk,
    4.6,
  );

  const borderStandard = oklchToHex({
    l: clamp(base.l + (isDarkSurface ? 0.14 : -0.11), 0.12, 0.88),
    c: base.c * 0.55,
    h: base.h,
  });
  const borderMessageThread = oklchToHex({
    l: clamp(base.l + (isDarkSurface ? 0.19 : -0.15), 0.16, 0.84),
    c: base.c * 0.55,
    h: base.h,
  });
  const borderProminent = oklchToHex({
    l: clamp(base.l + (isDarkSurface ? 0.3 : -0.28), 0.22, 0.78),
    c: base.c * 0.4,
    h: base.h,
  });

  const affordanceSubtle = isDarkSurface ? step(+0.075, 0.8) : step(-0.032, 0.85);
  const affordanceSubtleHover = isDarkSurface
    ? step(+0.105, 0.8)
    : step(-0.055, 0.85);
  const affordanceSubtlePressed = isDarkSurface
    ? step(+0.135, 0.8)
    : step(-0.085, 0.85);
  const affordanceNavigationQuiet = isDarkSurface
    ? step(+0.055, 0.85)
    : step(-0.02, 0.85);
  const affordanceRowHover = affordanceSubtle;
  const affordanceChrome = isDarkSurface ? affordanceSubtle : step(-0.052, 0.8);
  const affordanceChromeHover = affordanceSubtleHover;
  const affordanceSelected = isDarkSurface
    ? step(+0.13, 0.75)
    : step(-0.085, 0.8);
  const affordanceFloatingControl = isDarkSurface
    ? step(+0.16, 0.7)
    : step(-0.06, 0.8);
  const affordanceFloatingControlHover = isDarkSurface
    ? step(+0.19, 0.7)
    : step(-0.09, 0.8);
  const affordanceFloatingControlPressed = isDarkSurface
    ? step(+0.22, 0.7)
    : step(-0.12, 0.8);

  const allBodySurfaces = [
    bgApp,
    surfacePanel,
    surfaceComposer,
    surfacePopover,
    surfaceInset,
    surfaceInsetSubtle,
    surfaceSheetCard,
    surfaceMessage,
    surfaceMessageHover,
    surfaceMessageRaised,
    affordanceSubtle,
    affordanceSubtleHover,
    affordanceSelected,
  ];

  // Primary ink is pure black or pure white (>= 4.5:1 on every color).
  const textStandard = primaryInk;
  const textInverse = primaryInk === BLACK ? WHITE : BLACK;
  const textSubtle = deriveReadableInk(allBodySurfaces, primaryInk, 0.24, 4.55);
  const textMetadata = deriveReadableInk(allBodySurfaces, primaryInk, 0.34, 4.55);
  const textQuietControl = deriveReadableInk(allBodySurfaces, primaryInk, 0.38, 4.55);
  // Disabled/unavailable stays visibly muted while exceeding Buzz's stock 2.38–3.00:1.
  const textUnavailable = deriveReadableInk(allBodySurfaces, primaryInk, 0.48, 3.05);
  const textDisabled = textUnavailable;

  // Semantic status and categorical text tokens derived in Buzz's native hues,
  // guaranteed >= 4.5:1 against every recolored surface.
  const textDanger = deriveReadableColoredInk(
    isDarkSurface ? "#FFD1D9" : "#641723",
    allBodySurfaces,
    primaryInk,
    4.55,
  );
  const textCallLeave = deriveReadableColoredInk(
    isDarkSurface ? "#FF9592" : "#B91C1C",
    allBodySurfaces,
    primaryInk,
    4.55,
  );
  const textWarning = deriveReadableColoredInk(
    isDarkSurface ? "#FFE7B3" : "#4F3422",
    allBodySurfaces,
    primaryInk,
    4.55,
  );
  const textSuccess = deriveReadableColoredInk(
    isDarkSurface ? "#B1F1CB" : "#193B2D",
    allBodySurfaces,
    primaryInk,
    4.55,
  );
  const textSearchMatch = deriveReadableColoredInk(
    isDarkSurface ? "#FFE7B3" : "#4F3422",
    [...allBodySurfaces, surfaceSearchMatch],
    primaryInk,
    4.55,
  );
  const textCategoricalPurple = deriveReadableColoredInk(
    isDarkSurface ? "#ECD9FA" : "#402060",
    allBodySurfaces,
    primaryInk,
    4.55,
  );
  const textCategoricalBlue = deriveReadableColoredInk(
    isDarkSurface ? "#C2E6FF" : "#113264",
    allBodySurfaces,
    primaryInk,
    4.55,
  );
  const textCategoricalGreen = deriveReadableColoredInk(
    isDarkSurface ? "#B1F1CB" : "#193B2D",
    allBodySurfaces,
    primaryInk,
    4.55,
  );
  const textCategoricalAmber = deriveReadableColoredInk(
    isDarkSurface ? "#FFE7B3" : "#4F3422",
    allBodySurfaces,
    primaryInk,
    4.55,
  );

  const textNavigation = deriveReadableInk(
    [...allBodySurfaces, affordanceRowHover],
    primaryInk,
    0.16,
    4.55,
  );
  const textNavigationUnread = primaryInk;
  const textureDotsColor = mixHex(bgApp, isDarkSurface ? WHITE : BLACK, 0.06);

  return {
    bgApp,
    surfaceBase: bgApp,
    surfacePanel,
    surfaceComposer,
    surfacePopover,
    surfaceInset,
    surfaceInsetSubtle,
    surfaceSheetCard,
    surfaceMessage,
    surfaceMessageHover,
    surfaceMessageRaised,
    surfaceMessageRaisedHover,
    surfaceSearchMatch,
    borderStandard,
    borderMessageThread,
    borderProminent,
    borderFocus: primaryInk,
    affordanceSubtle,
    affordanceSubtleHover,
    affordanceSubtlePressed,
    affordanceNavigationQuiet,
    affordanceRowHover,
    affordanceChrome,
    affordanceChromeHover,
    affordanceSelected,
    affordanceFloatingControl,
    affordanceFloatingControlHover,
    affordanceFloatingControlPressed,
    textStandard,
    textSubtle,
    textMetadata,
    textQuietControl,
    textUnavailable,
    textDisabled,
    textDanger,
    textCallLeave,
    textWarning,
    textSuccess,
    textSearchMatch,
    textCategoricalPurple,
    textCategoricalBlue,
    textCategoricalGreen,
    textCategoricalAmber,
    textNavigation,
    textNavigationUnread,
    textInverse,
    textureDotsColor,
    primaryInk,
  };
}

export interface ConversationLadder {
  surfacePanel: string;
  surfaceComposer: string;
  surfacePopover: string;
  surfaceInset: string;
  surfaceInsetSubtle: string;
  surfaceSheetCard: string;
  surfaceMessage: string;
  surfaceMessageHover: string;
  surfaceMessageRaised: string;
  surfaceMessageRaisedHover: string;
  surfaceMessageHighlight: string;
  surfaceSearchMatch: string;
  surfaceFindMatch: string;
  surfaceFindMatchActive: string;
  surfaceTextSelection: string;
  textOnSelection: string;
  textOnFindMatch: string;
  borderStandard: string;
  borderMessageThread: string;
  borderProminent: string;
  borderFocus: string;
  affordanceSubtle: string;
  affordanceSubtleHover: string;
  affordanceSubtlePressed: string;
  affordanceSelected: string;
  affordanceReaction: string;
  affordanceMention: string;
  affordanceMentionHover: string;
  affordanceMessageHighlight: string;
  affordanceChrome: string;
  affordanceChromeHover: string;
  affordanceFloatingControl: string;
  affordanceFloatingControlHover: string;
  affordanceFloatingControlPressed: string;
  textStandard: string;
  textSubtle: string;
  textMetadata: string;
  textQuietControl: string;
  textUnavailable: string;
  textDisabled: string;
  textDanger: string;
  textCallLeave: string;
  textWarning: string;
  textSuccess: string;
  textSearchMatch: string;
  textCategoricalPurple: string;
  textCategoricalBlue: string;
  textCategoricalGreen: string;
  textCategoricalAmber: string;
  textInverse: string;
  scrollbarThumb: string;
  scrollbarThumbQuiet: string;
  primaryInk: "#000000" | "#FFFFFF";
  isDarkSurface: boolean;
}

function hueDistance(a: number, b: number): number {
  const diff = Math.abs((((a - b) % 360) + 360) % 360);
  return Math.min(diff, 360 - diff);
}

/**
 * Generates an independent surface, bubble, highlight, and readable text ladder
 * rooted directly at the user's chosen conversation background hex.
 *
 * Guarantees:
 * - Incoming bubbles stand off surfacePanel by stock Buzz's OKLCH step (~-0.040 light / +0.063 dark),
 *   flipping direction only near mid-tone contrast boundaries so the bubble never collapses into the backdrop.
 * - Every text token (body, subtle, metadata, dividers, system lines, reactions, code, quotes, search)
 *   measures >= 4.5:1 against every conversation surface in both regular and Compact modes.
 * - Hover, text selection, search/find matches, and jump-to-message highlights stay visibly distinct.
 */
export function generateConversationLadder(
  convHex: string,
  _mode: ColorMode,
  accentHex?: string,
): ConversationLadder {
  const surfacePanel = convHex.toUpperCase();
  const base = hexToOklch(surfacePanel);
  const primaryInk = bestInk(surfacePanel);
  const isDarkSurface = primaryInk === WHITE;

  const stepAtL = (targetL: number, chromaFactor = 0.85) => {
    const raw = oklchToHex({
      l: clamp(targetL, 0.04, 0.995),
      c: base.c * chromaFactor,
      h: base.h,
    });
    return ensureSurfaceContrast(raw, primaryInk, 4.6);
  };

  const step = (dl: number, chromaFactor = 0.85) =>
    stepAtL(base.l + dl, chromaFactor);

  const walkDistinct = (
    startDl: number,
    chromaFactor: number,
    minDeltaL: number,
    minContrast: number,
  ): string | null => {
    const dir = startDl >= 0 ? 1 : -1;
    const first = step(startDl, chromaFactor);
    if (
      Math.abs(hexToOklch(first).l - base.l) >= minDeltaL &&
      contrastRatio(first, surfacePanel) >= minContrast
    ) {
      return first;
    }
    // Near pure black (L ~ 0), small OKLCH dL steps stay perceptually black;
    // walk gently in the preferred direction until stock Buzz contrast is reached.
    for (let mag = Math.abs(startDl) + 0.015; mag <= 0.36; mag += 0.015) {
      const targetL = base.l + dir * mag;
      if (targetL < 0.04 || targetL > 0.995) break;
      const cand = stepAtL(targetL, chromaFactor);
      if (
        Math.abs(hexToOklch(cand).l - base.l) >= minDeltaL &&
        contrastRatio(cand, surfacePanel) >= minContrast
      ) {
        return cand;
      }
    }
    return null;
  };

  const stepDistinct = (
    preferredDl: number,
    fallbackDl: number,
    chromaFactor = 0.78,
    minDeltaL = 0.025,
    minContrast = 1.07,
  ): string => {
    return (
      walkDistinct(preferredDl, chromaFactor, minDeltaL, minContrast) ??
      walkDistinct(fallbackDl, chromaFactor, minDeltaL, minContrast) ??
      step(fallbackDl, chromaFactor)
    );
  };

  // Match stock Buzz's panel -> incoming bubble step:
  // Light: #FFFFFF -> #F3F3F4 (dL = -0.036, ratio ~1.11)
  // Dark:  #1A1A1A -> #292929 (dL = +0.063, ratio ~1.20)
  const surfaceMessage = isDarkSurface
    ? stepDistinct(+0.063, -0.063, 0.75, 0.03, 1.12)
    : stepDistinct(-0.040, +0.040, 0.75, 0.022, 1.08);
  const msgL = hexToOklch(surfaceMessage).l;
  const bubbleDir = msgL >= base.l ? 1 : -1;

  const surfaceMessageHover = stepAtL(
    msgL + bubbleDir * (isDarkSurface ? 0.032 : 0.025),
    0.75,
  );
  const surfaceMessageRaised = isDarkSurface
    ? stepAtL(msgL + bubbleDir * 0.042, 0.72)
    : surfaceMessage;
  const surfaceMessageRaisedHover = isDarkSurface
    ? stepAtL(msgL + bubbleDir * 0.068, 0.72)
    : surfaceMessageHover;

  // Match stock Buzz's panel -> composer step:
  // Light: same as panel (with crisp border); Dark: +0.038 lift.
  const surfaceComposer = isDarkSurface
    ? stepDistinct(+0.038, -0.038, 0.78, 0.02, 1.07)
    : surfacePanel;
  const surfacePopover = isDarkSurface
    ? stepAtL(msgL + bubbleDir * 0.025, 0.78)
    : surfacePanel;
  const surfaceInset = step(bubbleDir * (isDarkSurface ? 0.025 : 0.024), 0.88);
  const surfaceInsetSubtle = step(
    bubbleDir * (isDarkSurface ? 0.038 : 0.014),
    0.85,
  );
  const surfaceSheetCard = mixHex(surfaceMessage, surfacePanel, 0.5);

  // Borders: date dividers, unread divider rules, blockquote bar, code frames, composer outline.
  const borderStandard = oklchToHex({
    l: clamp(base.l + (isDarkSurface ? 0.17 : -0.14), 0.14, 0.88),
    c: base.c * 0.55,
    h: base.h,
  });
  const borderMessageThread = oklchToHex({
    l: clamp(base.l + (isDarkSurface ? 0.22 : -0.18), 0.18, 0.84),
    c: base.c * 0.55,
    h: base.h,
  });
  const borderProminent = oklchToHex({
    l: clamp(base.l + (isDarkSurface ? 0.32 : -0.28), 0.24, 0.78),
    c: base.c * 0.4,
    h: base.h,
  });

  // Affordances: inline code/pre, compact row hover (at 50% opacity), reactions, mentions, composer tools.
  const affordanceSubtle = stepDistinct(
    isDarkSurface ? +0.075 : -0.044,
    isDarkSurface ? -0.075 : +0.044,
    0.8,
    0.025,
    1.08,
  );
  const affordanceSubtleHover = stepDistinct(
    isDarkSurface ? +0.12 : -0.08,
    isDarkSurface ? -0.12 : +0.08,
    0.8,
    0.045,
    1.15,
  );
  const affordanceSubtlePressed = stepDistinct(
    isDarkSurface ? +0.15 : -0.11,
    isDarkSurface ? -0.15 : +0.11,
    0.8,
    0.055,
    1.2,
  );
  const affordanceSelected = stepDistinct(
    isDarkSurface ? +0.13 : -0.085,
    isDarkSurface ? -0.13 : +0.085,
    0.75,
    0.045,
    1.15,
  );
  const affordanceReaction = stepDistinct(
    isDarkSurface ? +0.095 : -0.062,
    isDarkSurface ? -0.095 : +0.062,
    0.75,
    0.032,
    1.12,
  );
  const affordanceMention = stepDistinct(
    isDarkSurface ? +0.11 : -0.072,
    isDarkSurface ? -0.11 : +0.072,
    0.78,
    0.036,
    1.13,
  );
  const affordanceMentionHover = stepDistinct(
    isDarkSurface ? +0.145 : -0.102,
    isDarkSurface ? -0.145 : +0.102,
    0.78,
    0.048,
    1.18,
  );
  const affordanceChrome = isDarkSurface
    ? affordanceSubtle
    : stepDistinct(-0.055, +0.055, 0.8, 0.028, 1.09);
  const affordanceChromeHover = affordanceSubtleHover;
  const affordanceFloatingControl = stepDistinct(
    isDarkSurface ? +0.155 : -0.062,
    isDarkSurface ? -0.155 : +0.062,
    0.72,
    0.04,
    1.12,
  );
  const affordanceFloatingControlHover = stepDistinct(
    isDarkSurface ? +0.19 : -0.092,
    isDarkSurface ? -0.19 : +0.092,
    0.72,
    0.05,
    1.18,
  );
  const affordanceFloatingControlPressed = stepDistinct(
    isDarkSurface ? +0.22 : -0.122,
    isDarkSurface ? -0.22 : +0.122,
    0.72,
    0.06,
    1.22,
  );

  // Jump-to-message wash: accent-tinted, visibly distinct from surfacePanel, >= 4.6:1 with primaryInk.
  const accentOklch = hexToOklch(accentHex ?? "#1475E1");
  const highlightHue = accentOklch.c >= 0.025 ? accentOklch.h : 250;
  const candidateHighlight = ensureSurfaceContrast(
    oklchToHex({
      l: isDarkSurface
        ? clamp(base.l + 0.14, 0.2, 0.42)
        : clamp(base.l - 0.08, 0.78, 0.93),
      c: 0.075,
      h: highlightHue,
    }),
    primaryInk,
    4.6,
  );
  const surfaceMessageHighlight =
    contrastRatio(candidateHighlight, surfacePanel) >= 1.15 ||
    (base.c < 0.03 && hexToOklch(candidateHighlight).c >= 0.05)
      ? candidateHighlight
      : ensureSurfaceContrast(
          oklchToHex({
            l: isDarkSurface
              ? clamp(base.l - 0.14, 0.06, 0.36)
              : clamp(base.l + 0.1, 0.82, 0.98),
            c: 0.08,
            h: highlightHue,
          }),
          primaryInk,
          4.6,
        );
  const affordanceMessageHighlight = stepDistinct(
    isDarkSurface ? +0.12 : -0.08,
    isDarkSurface ? -0.12 : +0.08,
    0.8,
    0.04,
    1.14,
  );

  // Search and Find-on-screen highlights: shift away from amber if the conversation itself is yellow/amber.
  const isAmberConversation = base.c > 0.04 && hueDistance(base.h, 82) < 42;
  const searchHue = isAmberConversation ? 230 : 82;
  const candidateSearch = ensureSurfaceContrast(
    oklchToHex({
      l: isDarkSurface
        ? clamp(base.l + 0.16, 0.22, 0.44)
        : clamp(base.l - 0.07, 0.78, 0.93),
      c: 0.11,
      h: searchHue,
    }),
    primaryInk,
    4.6,
  );
  const surfaceSearchMatch =
    contrastRatio(candidateSearch, surfacePanel) >= 1.15 ||
    hueDistance(hexToOklch(candidateSearch).h, base.h) >= 45
      ? candidateSearch
      : ensureSurfaceContrast(
          oklchToHex({
            l: isDarkSurface
              ? clamp(base.l - 0.14, 0.06, 0.35)
              : clamp(base.l + 0.1, 0.82, 0.97),
            c: 0.11,
            h: searchHue,
          }),
          primaryInk,
          4.6,
        );

  const surfaceFindMatch = isAmberConversation ? "#7DD3FC" : "#FFE082";
  const surfaceFindMatchActive = isAmberConversation ? "#38BDF8" : "#FF9E44";
  const textOnFindMatch = BLACK; // >= 9.5:1 against both amber and sky find highlights.

  // Text selection: mirrors Buzz's inverted high-contrast selection tokens.
  const surfaceTextSelection = primaryInk;
  const textOnSelection = primaryInk === BLACK ? WHITE : BLACK;

  const allConvSurfaces = [
    surfacePanel,
    surfaceComposer,
    surfacePopover,
    surfaceInset,
    surfaceInsetSubtle,
    surfaceSheetCard,
    surfaceMessage,
    surfaceMessageHover,
    surfaceMessageRaised,
    affordanceSubtle,
    affordanceSubtleHover,
    affordanceSelected,
    affordanceReaction,
    affordanceMention,
    affordanceMentionHover,
    affordanceFloatingControl,
    affordanceFloatingControlHover,
    surfaceMessageHighlight,
    affordanceMessageHighlight,
  ];

  const textStandard = primaryInk;
  const textInverse = primaryInk === BLACK ? WHITE : BLACK;
  const textSubtle = deriveReadableInk(allConvSurfaces, primaryInk, 0.24, 4.55);
  const textMetadata = deriveReadableInk(allConvSurfaces, primaryInk, 0.34, 4.55);
  const textQuietControl = deriveReadableInk(
    allConvSurfaces,
    primaryInk,
    0.38,
    4.55,
  );
  const textUnavailable = deriveReadableInk(
    allConvSurfaces,
    primaryInk,
    0.48,
    3.05,
  );
  const textDisabled = textUnavailable;

  const textDanger = deriveReadableColoredInk(
    isDarkSurface ? "#FFD1D9" : "#641723",
    allConvSurfaces,
    primaryInk,
    4.55,
  );
  const textCallLeave = deriveReadableColoredInk(
    isDarkSurface ? "#FF9592" : "#B91C1C",
    allConvSurfaces,
    primaryInk,
    4.55,
  );
  const textWarning = deriveReadableColoredInk(
    isDarkSurface ? "#FFE7B3" : "#4F3422",
    allConvSurfaces,
    primaryInk,
    4.55,
  );
  const textSuccess = deriveReadableColoredInk(
    isDarkSurface ? "#B1F1CB" : "#193B2D",
    allConvSurfaces,
    primaryInk,
    4.55,
  );
  const textSearchMatch = deriveReadableColoredInk(
    isDarkSurface
      ? isAmberConversation
        ? "#C2E6FF"
        : "#FFE7B3"
      : isAmberConversation
        ? "#113264"
        : "#4F3422",
    [...allConvSurfaces, surfaceSearchMatch],
    primaryInk,
    4.55,
  );
  const textCategoricalPurple = deriveReadableColoredInk(
    isDarkSurface ? "#ECD9FA" : "#402060",
    allConvSurfaces,
    primaryInk,
    4.55,
  );
  const textCategoricalBlue = deriveReadableColoredInk(
    isDarkSurface ? "#C2E6FF" : "#113264",
    allConvSurfaces,
    primaryInk,
    4.55,
  );
  const textCategoricalGreen = deriveReadableColoredInk(
    isDarkSurface ? "#B1F1CB" : "#193B2D",
    allConvSurfaces,
    primaryInk,
    4.55,
  );
  const textCategoricalAmber = deriveReadableColoredInk(
    isDarkSurface ? "#FFE7B3" : "#4F3422",
    allConvSurfaces,
    primaryInk,
    4.55,
  );

  return {
    surfacePanel,
    surfaceComposer,
    surfacePopover,
    surfaceInset,
    surfaceInsetSubtle,
    surfaceSheetCard,
    surfaceMessage,
    surfaceMessageHover,
    surfaceMessageRaised,
    surfaceMessageRaisedHover,
    surfaceMessageHighlight,
    surfaceSearchMatch,
    surfaceFindMatch,
    surfaceFindMatchActive,
    surfaceTextSelection,
    textOnSelection,
    textOnFindMatch,
    borderStandard,
    borderMessageThread,
    borderProminent,
    borderFocus: primaryInk,
    affordanceSubtle,
    affordanceSubtleHover,
    affordanceSubtlePressed,
    affordanceSelected,
    affordanceReaction,
    affordanceMention,
    affordanceMentionHover,
    affordanceMessageHighlight,
    affordanceChrome,
    affordanceChromeHover,
    affordanceFloatingControl,
    affordanceFloatingControlHover,
    affordanceFloatingControlPressed,
    textStandard,
    textSubtle,
    textMetadata,
    textQuietControl,
    textUnavailable,
    textDisabled,
    textDanger,
    textCallLeave,
    textWarning,
    textSuccess,
    textSearchMatch,
    textCategoricalPurple,
    textCategoricalBlue,
    textCategoricalGreen,
    textCategoricalAmber,
    textInverse,
    scrollbarThumb: borderProminent,
    scrollbarThumbQuiet: borderStandard,
    primaryInk,
    isDarkSurface,
  };
}

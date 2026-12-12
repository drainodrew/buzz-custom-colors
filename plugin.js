// src/color.ts
var BLACK = "#000000";
var WHITE = "#FFFFFF";
var HEX_3 = /^[0-9a-fA-F]{3}$/;
var HEX_6 = /^[0-9a-fA-F]{6}$/;
function clamp(value, min, max) {
	return Math.min(max, Math.max(min, value));
}
function parseHex(raw) {
	const trimmed = raw.trim();
	if (!trimmed) return {
		ok: false,
		error: "Enter a 3- or 6-digit hex color (for example, #1475E1)."
	};
	const stripped = trimmed.startsWith("#") ? trimmed.slice(1) : trimmed;
	if (HEX_3.test(stripped)) {
		const [r, g, b] = stripped.toUpperCase().split("");
		return {
			ok: true,
			hex: `#${r}${r}${g}${g}${b}${b}`
		};
	}
	if (HEX_6.test(stripped)) return {
		ok: true,
		hex: `#${stripped.toUpperCase()}`
	};
	if (/[^0-9a-fA-F]/.test(stripped)) return {
		ok: false,
		error: "Use only hex digits 0–9 and A–F."
	};
	return {
		ok: false,
		error: "Hex colors must be 3 or 6 digits (for example, #1475E1)."
	};
}
function normalizeHexOrNull(value) {
	if (typeof value !== "string") return null;
	const parsed = parseHex(value);
	return parsed.ok ? parsed.hex : null;
}
function hexToRgb(hex) {
	const clean = hex.startsWith("#") ? hex.slice(1) : hex;
	const full = clean.length === 3 ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}` : clean;
	const num = Number.parseInt(full, 16);
	return {
		r: num >> 16 & 255,
		g: num >> 8 & 255,
		b: num & 255
	};
}
function rgbToHex({ r, g, b }) {
	const toByte = (v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0").toUpperCase();
	return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}
function rgbToHsv({ r, g, b }) {
	const rn = r / 255;
	const gn = g / 255;
	const bn = b / 255;
	const max = Math.max(rn, gn, bn);
	const delta = max - Math.min(rn, gn, bn);
	let h = 0;
	if (delta > 0) {
		if (max === rn) h = 60 * ((gn - bn) / delta % 6);
		else if (max === gn) h = 60 * ((bn - rn) / delta + 2);
		else h = 60 * ((rn - gn) / delta + 4);
	}
	if (h < 0) h += 360;
	const s = max === 0 ? 0 : delta / max;
	return {
		h,
		s,
		v: max
	};
}
function hsvToRgb({ h, s, v }) {
	const hue = (h % 360 + 360) % 360;
	const sat = clamp(s, 0, 1);
	const val = clamp(v, 0, 1);
	const c = val * sat;
	const x = c * (1 - Math.abs(hue / 60 % 2 - 1));
	const m = val - c;
	let r1 = 0;
	let g1 = 0;
	let b1 = 0;
	if (hue < 60) [r1, g1, b1] = [
		c,
		x,
		0
	];
	else if (hue < 120) [r1, g1, b1] = [
		x,
		c,
		0
	];
	else if (hue < 180) [r1, g1, b1] = [
		0,
		c,
		x
	];
	else if (hue < 240) [r1, g1, b1] = [
		0,
		x,
		c
	];
	else if (hue < 300) [r1, g1, b1] = [
		x,
		0,
		c
	];
	else [r1, g1, b1] = [
		c,
		0,
		x
	];
	return {
		r: Math.round((r1 + m) * 255),
		g: Math.round((g1 + m) * 255),
		b: Math.round((b1 + m) * 255)
	};
}
function hexToHsv(hex) {
	return rgbToHsv(hexToRgb(hex));
}
function hsvToHex(hsv) {
	return rgbToHex(hsvToRgb(hsv));
}
function srgbChannelToLinear(c255) {
	const c = c255 / 255;
	return c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4);
}
function linearToSrgbChannel(c) {
	const clamped = clamp(c, 0, 1);
	const s = clamped <= .0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - .055;
	return Math.round(s * 255);
}
function hexToOklch(hex) {
	const { r, g, b } = hexToRgb(hex);
	const lr = srgbChannelToLinear(r);
	const lg = srgbChannelToLinear(g);
	const lb = srgbChannelToLinear(b);
	const l = .4122214708 * lr + .5363325363 * lg + .0514459929 * lb;
	const m = .2119034982 * lr + .6806995451 * lg + .1073969566 * lb;
	const s = .0883024619 * lr + .2817188376 * lg + .6299787005 * lb;
	const l_ = Math.cbrt(l);
	const m_ = Math.cbrt(m);
	const s_ = Math.cbrt(s);
	const L = .2104542553 * l_ + .793617785 * m_ - .0040720468 * s_;
	const a = 1.9779984951 * l_ - 2.428592205 * m_ + .4505937099 * s_;
	const bk = .0259040371 * l_ + .7827717662 * m_ - .808675766 * s_;
	const C = Math.sqrt(a * a + bk * bk);
	let H = Math.atan2(bk, a) * 180 / Math.PI;
	if (H < 0) H += 360;
	return {
		l: clamp(L, 0, 1),
		c: C,
		h: C < 1e-5 ? 0 : H
	};
}
function oklchToLinearRgb(l, c, h) {
	const rad = h * Math.PI / 180;
	const a = c * Math.cos(rad);
	const bk = c * Math.sin(rad);
	const l_ = l + .3963377774 * a + .2158037573 * bk;
	const m_ = l - .1055613458 * a - .0638541728 * bk;
	const s_ = l - .0894841775 * a - 1.291485548 * bk;
	const l3 = l_ * l_ * l_;
	const m3 = m_ * m_ * m_;
	const s3 = s_ * s_ * s_;
	return [
		4.0767416621 * l3 - 3.3077115913 * m3 + .2309699292 * s3,
		-1.2684380046 * l3 + 2.6097574011 * m3 - .3413193965 * s3,
		-.0041960863 * l3 - .7034186147 * m3 + 1.707614701 * s3
	];
}
function inSrgbGamut(r, g, b) {
	return r >= -1e-4 && r <= 1.0001 && g >= -1e-4 && g <= 1.0001 && b >= -1e-4 && b <= 1.0001;
}
/** Converts OKLCH to sRGB hex, preserving L and H while binary-searching C into sRGB gamut. */
function oklchToHex({ l, c, h }) {
	const L = clamp(l, 0, 1);
	if (L <= .001) return BLACK;
	if (L >= .999) return WHITE;
	const targetC = Math.max(0, c);
	const [r0, g0, b0] = oklchToLinearRgb(L, targetC, h);
	if (inSrgbGamut(r0, g0, b0)) return rgbToHex({
		r: linearToSrgbChannel(r0),
		g: linearToSrgbChannel(g0),
		b: linearToSrgbChannel(b0)
	});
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
		b: linearToSrgbChannel(bf)
	});
}
function relativeLuminance(hex) {
	const { r, g, b } = hexToRgb(hex);
	const R = srgbChannelToLinear(r);
	const G = srgbChannelToLinear(g);
	const B = srgbChannelToLinear(b);
	return .2126 * R + .7152 * G + .0722 * B;
}
function contrastRatio(hexA, hexB) {
	const lumA = relativeLuminance(hexA);
	const lumB = relativeLuminance(hexB);
	const lighter = Math.max(lumA, lumB);
	const darker = Math.min(lumA, lumB);
	return (lighter + .05) / (darker + .05);
}
function formatContrast(ratio) {
	return `${(Math.floor(ratio * 10) / 10).toFixed(1)} to 1`;
}
/**
* Always returns #000000 or #FFFFFF with WCAG contrast >= 4.5:1 against any color.
* Prefers #FFFFFF whenever white already meets WCAG AA (>= 4.5:1), matching Buzz's
* own cobalt (#1475E1) and magenta (#DF1E85) white-ink treatment.
*/
function bestInk(bgHex) {
	const whiteRatio = contrastRatio(bgHex, WHITE);
	if (whiteRatio >= 4.5) return WHITE;
	return contrastRatio(bgHex, "#000000") >= whiteRatio ? BLACK : WHITE;
}
function mixHex(hexA, hexB, weightB) {
	const t = clamp(weightB, 0, 1);
	const a = hexToRgb(hexA);
	const b = hexToRgb(hexB);
	return rgbToHex({
		r: a.r + (b.r - a.r) * t,
		g: a.g + (b.g - a.g) * t,
		b: a.b + (b.b - a.b) * t
	});
}
/**
* Finds a softer ink shifted from primaryInk toward the surface hue while keeping
* WCAG contrast >= minRatio against ALL provided surfaces.
*/
function deriveReadableInk(surfaces, primaryInk, desiredSoftness, minRatio = 4.55) {
	const targetSurface = surfaces[0] ?? (primaryInk === "#000000" ? "#FFFFFF" : "#000000");
	const allPass = (candidate) => surfaces.every((s) => contrastRatio(candidate, s) >= minRatio);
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
function ensureSurfaceContrast(surfaceHex, primaryInk, minRatio = 4.6) {
	if (contrastRatio(surfaceHex, primaryInk) >= minRatio) return surfaceHex;
	const base = hexToOklch(surfaceHex);
	const goLighter = primaryInk === BLACK;
	let lo = goLighter ? base.l : 0;
	let hi = goLighter ? 1 : base.l;
	for (let i = 0; i < 18; i++) {
		const mid = (lo + hi) / 2;
		if (contrastRatio(oklchToHex({
			l: mid,
			c: base.c,
			h: base.h
		}), primaryInk) >= minRatio) {
			if (goLighter) hi = mid;
			else lo = mid;
		} else if (goLighter) lo = mid;
		else hi = mid;
	}
	return oklchToHex({
		l: goLighter ? hi : lo,
		c: base.c,
		h: base.h
	});
}
/**
* Derives a colored semantic ink (danger, success, warning, link, categorical)
* in the seed color's OKLCH hue that meets >= minRatio against ALL provided
* surfaces. If full chroma cannot hit minRatio on every surface, smoothly
* blends toward primaryInk so hue stays recognizable without ever failing AA.
*/
function deriveReadableColoredInk(seedHex, surfaces, primaryInk, minRatio = 4.55) {
	const allPass = (candidate) => surfaces.every((s) => contrastRatio(candidate, s) >= minRatio);
	if (allPass(seedHex)) return seedHex.toUpperCase();
	const base = hexToOklch(seedHex);
	const goDarker = primaryInk === BLACK;
	let lo = goDarker ? 0 : base.l;
	let hi = goDarker ? base.l : 1;
	let found = null;
	for (let i = 0; i < 18; i++) {
		const mid = (lo + hi) / 2;
		const candidate = oklchToHex({
			l: mid,
			c: base.c,
			h: base.h
		});
		if (allPass(candidate)) {
			found = candidate;
			if (goDarker) lo = mid;
			else hi = mid;
		} else if (goDarker) hi = mid;
		else lo = mid;
	}
	if (found) return found;
	const extremeHue = oklchToHex({
		l: goDarker ? .14 : .92,
		c: base.c * .85,
		h: base.h
	});
	if (!allPass(primaryInk)) return primaryInk;
	let mLo = 0;
	let mHi = 1;
	let blended = primaryInk;
	for (let i = 0; i < 18; i++) {
		const mid = (mLo + mHi) / 2;
		const cand = mixHex(extremeHue, primaryInk, mid);
		if (allPass(cand)) {
			blended = cand;
			mHi = mid;
		} else mLo = mid;
	}
	return blended;
}
/**
* Derives a link color in the accent's hue that meets >= minRatio on every
* provided surface.
*/
function deriveReadableLinkColor(accentHex, surfaces, minRatio = 4.55) {
	return deriveReadableColoredInk(accentHex, surfaces, bestInk(surfaces[0] ?? "#FFFFFF"), minRatio);
}
/**
* Given a highlight color that is too close to its surface(s), returns a clearer
* shade in the same OKLCH hue with contrast >= targetRatio against every surface
* (falling back to >= minRatio when targetRatio cannot be met simultaneously).
*/
function suggestClearerShadeMulti(highlightHex, surfaces, targetRatio, minRatio = targetRatio) {
	const list = surfaces.length > 0 ? surfaces : [WHITE];
	const minContrastFor = (cand) => Math.min(...list.map((s) => contrastRatio(cand, s)));
	if (minContrastFor(highlightHex) >= targetRatio) return highlightHex.toUpperCase();
	const base = hexToOklch(highlightHex);
	const surfaceOklch = hexToOklch(list[0]);
	const primaryInk = bestInk(list[0]);
	const preferLighter = primaryInk === WHITE;
	const searchDirection = (lighter, threshold) => {
		let lo = lighter ? Math.max(base.l, surfaceOklch.l) : 0;
		let hi = lighter ? 1 : Math.min(base.l, surfaceOklch.l);
		let best = null;
		for (let i = 0; i < 20; i++) {
			const mid = (lo + hi) / 2;
			const cand = oklchToHex({
				l: mid,
				c: base.c,
				h: base.h
			});
			if (minContrastFor(cand) >= threshold) {
				best = cand;
				if (lighter) hi = mid;
				else lo = mid;
			} else if (lighter) lo = mid;
			else hi = mid;
		}
		return best;
	};
	const scanGrid = (chroma, threshold) => {
		let bestHex = null;
		let bestDist = Infinity;
		for (let i = 0; i <= 96; i++) {
			const l = i / 96;
			const cand = oklchToHex({
				l,
				c: chroma,
				h: base.h
			});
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
	const findForThreshold = (threshold) => {
		const first = searchDirection(preferLighter, threshold);
		if (first) return first;
		const second = searchDirection(!preferLighter, threshold);
		if (second) return second;
		for (const chroma of [
			base.c,
			Math.min(base.c, .14),
			0
		]) {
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
	let fallbackHex = deriveReadableColoredInk(highlightHex, list, primaryInk, targetRatio);
	let bestMinRatio = minContrastFor(fallbackHex);
	for (let i = 0; i <= 96; i++) {
		const l = i / 96;
		for (const chroma of [
			base.c,
			Math.min(base.c, .14),
			0
		]) {
			const cand = oklchToHex({
				l,
				c: chroma,
				h: base.h
			});
			const minR = minContrastFor(cand);
			if (minR > bestMinRatio) {
				bestMinRatio = minR;
				fallbackHex = cand;
			}
		}
	}
	return fallbackHex;
}
/** Generates a 12-step OKLCH accent ramp compatible with Buzz's tokens.css contract. */
function generateAccentRamp(seedHex, mode, surfaceHex) {
	const base = hexToOklch(seedHex);
	const isNeutral = base.c < .015;
	const hue = base.h;
	const c = isNeutral ? 0 : base.c;
	const isLight = mode === "light";
	const lightStepsL = [
		.99,
		.975,
		.945,
		.91,
		.875,
		.835,
		.785,
		.72
	];
	const darkStepsL = [
		.165,
		.195,
		.24,
		.285,
		.33,
		.38,
		.44,
		.51
	];
	const chromaScale = [
		.06,
		.11,
		.19,
		.28,
		.36,
		.45,
		.55,
		.68
	];
	const steps1to8 = (isLight ? lightStepsL : darkStepsL).map((l, idx) => oklchToHex({
		l,
		c: Math.min(c, .24) * chromaScale[idx],
		h: hue
	}));
	const step9 = seedHex.toUpperCase();
	const shiftDown = base.l > .35;
	const step10 = oklchToHex({
		l: clamp(base.l + (shiftDown ? -.045 : .065), .08, .96),
		c: base.c,
		h: hue
	});
	const pressed = oklchToHex({
		l: clamp(base.l + (shiftDown ? -.09 : .12), .05, .98),
		c: base.c,
		h: hue
	});
	const step11 = deriveReadableLinkColor(oklchToHex({
		l: isLight ? .42 : .82,
		c: Math.min(c, .18),
		h: hue
	}), [steps1to8[0], steps1to8[3]], 4.6);
	const step12 = deriveReadableLinkColor(oklchToHex({
		l: isLight ? .26 : .94,
		c: Math.min(c, .12),
		h: hue
	}), [steps1to8[0], steps1to8[3]], 7);
	const ink = bestInk(step9);
	const link = deriveReadableLinkColor(step9, [surfaceHex ?? (isLight ? "#FFFFFF" : "#1A1A1A")], 4.55);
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
			step12
		],
		contrast: ink,
		ink,
		pressed,
		link,
		linkHover: steps1to8[2],
		usesDarkInk: ink === BLACK
	};
}
/**
* Generates a cohesive Buzz surface and readable text ladder from any chosen
* background hex. Every surface guarantees >= 4.5:1 contrast with primaryInk,
* subtle text, metadata text, and all semantic status/categorical text tokens.
*/
function generateBackgroundLadder(bgHex, _mode) {
	const bgApp = bgHex.toUpperCase();
	const base = hexToOklch(bgApp);
	const primaryInk = bestInk(bgApp);
	const isDarkSurface = primaryInk === WHITE;
	const step = (dl, chromaFactor = .85) => {
		return ensureSurfaceContrast(oklchToHex({
			l: clamp(base.l + dl, .04, .995),
			c: base.c * chromaFactor,
			h: base.h
		}), primaryInk, 4.6);
	};
	const surfacePanel = isDarkSurface ? step(.045, .82) : base.l >= .975 ? ensureSurfaceContrast(WHITE, primaryInk, 4.6) : step(.032, .65);
	const surfaceComposer = isDarkSurface ? step(.075, .78) : surfacePanel;
	const surfacePopover = isDarkSurface ? step(.085, .78) : surfacePanel;
	const surfaceInset = isDarkSurface ? step(.02, .9) : step(-.022, .9);
	const surfaceInsetSubtle = isDarkSurface ? step(.032, .88) : step(-.01, .82);
	const surfaceMessage = isDarkSurface ? step(.095, .72) : step(-.048, .75);
	const surfaceMessageHover = isDarkSurface ? step(.118, .72) : step(-.068, .75);
	const surfaceMessageRaised = isDarkSurface ? step(.125, .72) : surfaceMessage;
	const surfaceMessageRaisedHover = isDarkSurface ? step(.148, .72) : surfaceMessageHover;
	const surfaceSheetCard = mixHex(surfaceMessage, surfacePanel, .5);
	const surfaceSearchMatch = ensureSurfaceContrast(oklchToHex({
		l: isDarkSurface ? clamp(base.l + .14, .18, .42) : clamp(base.l - .05, .78, .95),
		c: .08,
		h: 82
	}), primaryInk, 4.6);
	const borderStandard = oklchToHex({
		l: clamp(base.l + (isDarkSurface ? .14 : -.11), .12, .88),
		c: base.c * .55,
		h: base.h
	});
	const borderMessageThread = oklchToHex({
		l: clamp(base.l + (isDarkSurface ? .19 : -.15), .16, .84),
		c: base.c * .55,
		h: base.h
	});
	const borderProminent = oklchToHex({
		l: clamp(base.l + (isDarkSurface ? .3 : -.28), .22, .78),
		c: base.c * .4,
		h: base.h
	});
	const affordanceSubtle = isDarkSurface ? step(.075, .8) : step(-.032, .85);
	const affordanceSubtleHover = isDarkSurface ? step(.105, .8) : step(-.055, .85);
	const affordanceSubtlePressed = isDarkSurface ? step(.135, .8) : step(-.085, .85);
	const affordanceNavigationQuiet = isDarkSurface ? step(.055, .85) : step(-.02, .85);
	const affordanceRowHover = affordanceSubtle;
	const affordanceChrome = isDarkSurface ? affordanceSubtle : step(-.052, .8);
	const affordanceChromeHover = affordanceSubtleHover;
	const affordanceSelected = isDarkSurface ? step(.13, .75) : step(-.085, .8);
	const affordanceFloatingControl = isDarkSurface ? step(.16, .7) : step(-.06, .8);
	const affordanceFloatingControlHover = isDarkSurface ? step(.19, .7) : step(-.09, .8);
	const affordanceFloatingControlPressed = isDarkSurface ? step(.22, .7) : step(-.12, .8);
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
		affordanceSelected
	];
	const textStandard = primaryInk;
	const textInverse = primaryInk === "#000000" ? WHITE : BLACK;
	const textSubtle = deriveReadableInk(allBodySurfaces, primaryInk, .24, 4.55);
	const textMetadata = deriveReadableInk(allBodySurfaces, primaryInk, .34, 4.55);
	const textQuietControl = deriveReadableInk(allBodySurfaces, primaryInk, .38, 4.55);
	const textUnavailable = deriveReadableInk(allBodySurfaces, primaryInk, .48, 3.05);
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
		textDisabled: textUnavailable,
		textDanger: deriveReadableColoredInk(isDarkSurface ? "#FFD1D9" : "#641723", allBodySurfaces, primaryInk, 4.55),
		textCallLeave: deriveReadableColoredInk(isDarkSurface ? "#FF9592" : "#B91C1C", allBodySurfaces, primaryInk, 4.55),
		textWarning: deriveReadableColoredInk(isDarkSurface ? "#FFE7B3" : "#4F3422", allBodySurfaces, primaryInk, 4.55),
		textSuccess: deriveReadableColoredInk(isDarkSurface ? "#B1F1CB" : "#193B2D", allBodySurfaces, primaryInk, 4.55),
		textSearchMatch: deriveReadableColoredInk(isDarkSurface ? "#FFE7B3" : "#4F3422", [...allBodySurfaces, surfaceSearchMatch], primaryInk, 4.55),
		textCategoricalPurple: deriveReadableColoredInk(isDarkSurface ? "#ECD9FA" : "#402060", allBodySurfaces, primaryInk, 4.55),
		textCategoricalBlue: deriveReadableColoredInk(isDarkSurface ? "#C2E6FF" : "#113264", allBodySurfaces, primaryInk, 4.55),
		textCategoricalGreen: deriveReadableColoredInk(isDarkSurface ? "#B1F1CB" : "#193B2D", allBodySurfaces, primaryInk, 4.55),
		textCategoricalAmber: deriveReadableColoredInk(isDarkSurface ? "#FFE7B3" : "#4F3422", allBodySurfaces, primaryInk, 4.55),
		textNavigation: deriveReadableInk([...allBodySurfaces, affordanceRowHover], primaryInk, .16, 4.55),
		textNavigationUnread: primaryInk,
		textInverse,
		textureDotsColor: mixHex(bgApp, isDarkSurface ? WHITE : BLACK, .06),
		primaryInk
	};
}
function hueDistance(a, b) {
	const diff = Math.abs(((a - b) % 360 + 360) % 360);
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
function generateConversationLadder(convHex, _mode, accentHex) {
	const surfacePanel = convHex.toUpperCase();
	const base = hexToOklch(surfacePanel);
	const primaryInk = bestInk(surfacePanel);
	const isDarkSurface = primaryInk === WHITE;
	const stepAtL = (targetL, chromaFactor = .85) => {
		return ensureSurfaceContrast(oklchToHex({
			l: clamp(targetL, .04, .995),
			c: base.c * chromaFactor,
			h: base.h
		}), primaryInk, 4.6);
	};
	const step = (dl, chromaFactor = .85) => stepAtL(base.l + dl, chromaFactor);
	const walkDistinct = (startDl, chromaFactor, minDeltaL, minContrast) => {
		const dir = startDl >= 0 ? 1 : -1;
		const first = step(startDl, chromaFactor);
		if (Math.abs(hexToOklch(first).l - base.l) >= minDeltaL && contrastRatio(first, surfacePanel) >= minContrast) return first;
		for (let mag = Math.abs(startDl) + .015; mag <= .36; mag += .015) {
			const targetL = base.l + dir * mag;
			if (targetL < .04 || targetL > .995) break;
			const cand = stepAtL(targetL, chromaFactor);
			if (Math.abs(hexToOklch(cand).l - base.l) >= minDeltaL && contrastRatio(cand, surfacePanel) >= minContrast) return cand;
		}
		return null;
	};
	const stepDistinct = (preferredDl, fallbackDl, chromaFactor = .78, minDeltaL = .025, minContrast = 1.07) => {
		return walkDistinct(preferredDl, chromaFactor, minDeltaL, minContrast) ?? walkDistinct(fallbackDl, chromaFactor, minDeltaL, minContrast) ?? step(fallbackDl, chromaFactor);
	};
	const surfaceMessage = isDarkSurface ? stepDistinct(.063, -.063, .75, .03, 1.12) : stepDistinct(-.04, .04, .75, .022, 1.08);
	const msgL = hexToOklch(surfaceMessage).l;
	const bubbleDir = msgL >= base.l ? 1 : -1;
	const surfaceMessageHover = stepAtL(msgL + bubbleDir * (isDarkSurface ? .032 : .025), .75);
	const surfaceMessageRaised = isDarkSurface ? stepAtL(msgL + bubbleDir * .042, .72) : surfaceMessage;
	const surfaceMessageRaisedHover = isDarkSurface ? stepAtL(msgL + bubbleDir * .068, .72) : surfaceMessageHover;
	const surfaceComposer = isDarkSurface ? stepDistinct(.038, -.038, .78, .02, 1.07) : surfacePanel;
	const surfacePopover = isDarkSurface ? stepAtL(msgL + bubbleDir * .025, .78) : surfacePanel;
	const surfaceInset = step(bubbleDir * (isDarkSurface ? .025 : .024), .88);
	const surfaceInsetSubtle = step(bubbleDir * (isDarkSurface ? .038 : .014), .85);
	const surfaceSheetCard = mixHex(surfaceMessage, surfacePanel, .5);
	const borderStandard = oklchToHex({
		l: clamp(base.l + (isDarkSurface ? .17 : -.14), .14, .88),
		c: base.c * .55,
		h: base.h
	});
	const borderMessageThread = oklchToHex({
		l: clamp(base.l + (isDarkSurface ? .22 : -.18), .18, .84),
		c: base.c * .55,
		h: base.h
	});
	const borderProminent = oklchToHex({
		l: clamp(base.l + (isDarkSurface ? .32 : -.28), .24, .78),
		c: base.c * .4,
		h: base.h
	});
	const affordanceSubtle = stepDistinct(isDarkSurface ? .075 : -.044, isDarkSurface ? -.075 : .044, .8, .025, 1.08);
	const affordanceSubtleHover = stepDistinct(isDarkSurface ? .12 : -.08, isDarkSurface ? -.12 : .08, .8, .045, 1.15);
	const affordanceSubtlePressed = stepDistinct(isDarkSurface ? .15 : -.11, isDarkSurface ? -.15 : .11, .8, .055, 1.2);
	const affordanceSelected = stepDistinct(isDarkSurface ? .13 : -.085, isDarkSurface ? -.13 : .085, .75, .045, 1.15);
	const affordanceReaction = stepDistinct(isDarkSurface ? .095 : -.062, isDarkSurface ? -.095 : .062, .75, .032, 1.12);
	const affordanceMention = stepDistinct(isDarkSurface ? .11 : -.072, isDarkSurface ? -.11 : .072, .78, .036, 1.13);
	const affordanceMentionHover = stepDistinct(isDarkSurface ? .145 : -.102, isDarkSurface ? -.145 : .102, .78, .048, 1.18);
	const affordanceChrome = isDarkSurface ? affordanceSubtle : stepDistinct(-.055, .055, .8, .028, 1.09);
	const affordanceChromeHover = affordanceSubtleHover;
	const affordanceFloatingControl = stepDistinct(isDarkSurface ? .155 : -.062, isDarkSurface ? -.155 : .062, .72, .04, 1.12);
	const affordanceFloatingControlHover = stepDistinct(isDarkSurface ? .19 : -.092, isDarkSurface ? -.19 : .092, .72, .05, 1.18);
	const affordanceFloatingControlPressed = stepDistinct(isDarkSurface ? .22 : -.122, isDarkSurface ? -.22 : .122, .72, .06, 1.22);
	const accentOklch = hexToOklch(accentHex ?? "#1475E1");
	const highlightHue = accentOklch.c >= .025 ? accentOklch.h : 250;
	const candidateHighlight = ensureSurfaceContrast(oklchToHex({
		l: isDarkSurface ? clamp(base.l + .14, .2, .42) : clamp(base.l - .08, .78, .93),
		c: .075,
		h: highlightHue
	}), primaryInk, 4.6);
	const surfaceMessageHighlight = contrastRatio(candidateHighlight, surfacePanel) >= 1.15 || base.c < .03 && hexToOklch(candidateHighlight).c >= .05 ? candidateHighlight : ensureSurfaceContrast(oklchToHex({
		l: isDarkSurface ? clamp(base.l - .14, .06, .36) : clamp(base.l + .1, .82, .98),
		c: .08,
		h: highlightHue
	}), primaryInk, 4.6);
	const affordanceMessageHighlight = stepDistinct(isDarkSurface ? .12 : -.08, isDarkSurface ? -.12 : .08, .8, .04, 1.14);
	const isAmberConversation = base.c > .04 && hueDistance(base.h, 82) < 42;
	const searchHue = isAmberConversation ? 230 : 82;
	const candidateSearch = ensureSurfaceContrast(oklchToHex({
		l: isDarkSurface ? clamp(base.l + .16, .22, .44) : clamp(base.l - .07, .78, .93),
		c: .11,
		h: searchHue
	}), primaryInk, 4.6);
	const surfaceSearchMatch = contrastRatio(candidateSearch, surfacePanel) >= 1.15 || hueDistance(hexToOklch(candidateSearch).h, base.h) >= 45 ? candidateSearch : ensureSurfaceContrast(oklchToHex({
		l: isDarkSurface ? clamp(base.l - .14, .06, .35) : clamp(base.l + .1, .82, .97),
		c: .11,
		h: searchHue
	}), primaryInk, 4.6);
	const surfaceFindMatch = isAmberConversation ? "#7DD3FC" : "#FFE082";
	const surfaceFindMatchActive = isAmberConversation ? "#38BDF8" : "#FF9E44";
	const textOnFindMatch = BLACK;
	const surfaceTextSelection = primaryInk;
	const textOnSelection = primaryInk === "#000000" ? WHITE : BLACK;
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
		affordanceMessageHighlight
	];
	const textStandard = primaryInk;
	const textInverse = primaryInk === "#000000" ? WHITE : BLACK;
	const textSubtle = deriveReadableInk(allConvSurfaces, primaryInk, .24, 4.55);
	const textMetadata = deriveReadableInk(allConvSurfaces, primaryInk, .34, 4.55);
	const textQuietControl = deriveReadableInk(allConvSurfaces, primaryInk, .38, 4.55);
	const textUnavailable = deriveReadableInk(allConvSurfaces, primaryInk, .48, 3.05);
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
		textDisabled: textUnavailable,
		textDanger: deriveReadableColoredInk(isDarkSurface ? "#FFD1D9" : "#641723", allConvSurfaces, primaryInk, 4.55),
		textCallLeave: deriveReadableColoredInk(isDarkSurface ? "#FF9592" : "#B91C1C", allConvSurfaces, primaryInk, 4.55),
		textWarning: deriveReadableColoredInk(isDarkSurface ? "#FFE7B3" : "#4F3422", allConvSurfaces, primaryInk, 4.55),
		textSuccess: deriveReadableColoredInk(isDarkSurface ? "#B1F1CB" : "#193B2D", allConvSurfaces, primaryInk, 4.55),
		textSearchMatch: deriveReadableColoredInk(isDarkSurface ? isAmberConversation ? "#C2E6FF" : "#FFE7B3" : isAmberConversation ? "#113264" : "#4F3422", [...allConvSurfaces, surfaceSearchMatch], primaryInk, 4.55),
		textCategoricalPurple: deriveReadableColoredInk(isDarkSurface ? "#ECD9FA" : "#402060", allConvSurfaces, primaryInk, 4.55),
		textCategoricalBlue: deriveReadableColoredInk(isDarkSurface ? "#C2E6FF" : "#113264", allConvSurfaces, primaryInk, 4.55),
		textCategoricalGreen: deriveReadableColoredInk(isDarkSurface ? "#B1F1CB" : "#193B2D", allConvSurfaces, primaryInk, 4.55),
		textCategoricalAmber: deriveReadableColoredInk(isDarkSurface ? "#FFE7B3" : "#4F3422", allConvSurfaces, primaryInk, 4.55),
		textInverse,
		scrollbarThumb: borderProminent,
		scrollbarThumbQuiet: borderStandard,
		primaryInk,
		isDarkSurface
	};
}
// src/PickerPopover.tsx
function getEyeDropper() {
	if (typeof window === "undefined") return null;
	const ctor = window.EyeDropper;
	return typeof ctor === "function" ? ctor : null;
}
function getFocusableElements(container) {
	const nodes = container.querySelectorAll("button:not([disabled]), input:not([disabled]):not([type=\"hidden\"]), [tabindex]:not([tabindex=\"-1\"])");
	return Array.from(nodes).filter((el) => {
		const style = window.getComputedStyle(el);
		return style.visibility !== "hidden" && style.display !== "none";
	});
}
function createPickerPopover(React) {
	return function PickerPopover({ label, value, anchorEl, recent, surfaceForWarning, canFollowAccent, onFollowAccent, onChange, onCommitRecent, onClose }) {
		const popoverRef = React.useRef(null);
		const shadeRef = React.useRef(null);
		const hueRef = React.useRef(null);
		const [hsv, setHsv] = React.useState(() => hexToHsv(value));
		const [hexText, setHexText] = React.useState(value.toUpperCase());
		const [hexError, setHexError] = React.useState(null);
		const [pos, setPos] = React.useState({
			top: 80,
			left: 80
		});
		const lastAppliedRef = React.useRef(value.toUpperCase());
		const initialValueRef = React.useRef(value.toUpperCase());
		const pendingRecentRef = React.useRef(null);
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
		React.useEffect(() => {
			const upper = value.toUpperCase();
			if (upper !== lastAppliedRef.current) {
				lastAppliedRef.current = upper;
				const parsedHsv = hexToHsv(upper);
				setHsv((prev) => ({
					h: parsedHsv.s < .005 ? prev.h : parsedHsv.h,
					s: parsedHsv.s,
					v: parsedHsv.v
				}));
				setHexText(upper);
				setHexError(null);
			}
		}, [value]);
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
			if (top + popH > vh - margin && rect && rect.top - popH - 8 >= margin) top = rect.top - popH - 8;
			top = clamp(top, margin, Math.max(margin, vh - popH - margin));
			setPos({
				top,
				left
			});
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
		React.useEffect(() => {
			const onKeyDown = (event) => {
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
					const active = document.activeElement;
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
			const onPointerDown = (event) => {
				const target = event.target;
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
		React.useEffect(() => {
			shadeRef.current?.focus();
		}, []);
		const applyHsv = React.useCallback((next, commitRecentNow = false) => {
			const clamped = {
				h: (next.h % 360 + 360) % 360,
				s: clamp(next.s, 0, 1),
				v: clamp(next.v, 0, 1)
			};
			const hex = hsvToHex(clamped);
			lastAppliedRef.current = hex;
			pendingRecentRef.current = commitRecentNow ? null : hex;
			if (commitRecentNow) initialValueRef.current = hex;
			setHsv(clamped);
			setHexText(hex);
			setHexError(null);
			onChange(hex, commitRecentNow);
		}, [onChange]);
		const updateShadeFromPointer = (clientX, clientY, commit) => {
			const el = shadeRef.current;
			if (!el) return;
			const rect = el.getBoundingClientRect();
			if (rect.width <= 0 || rect.height <= 0) return;
			const s = clamp((clientX - rect.left) / rect.width, 0, 1);
			const v = clamp(1 - (clientY - rect.top) / rect.height, 0, 1);
			applyHsv({
				h: hsv.h,
				s,
				v
			}, commit);
		};
		const updateHueFromPointer = (clientX, commit) => {
			const el = hueRef.current;
			if (!el) return;
			const rect = el.getBoundingClientRect();
			if (rect.width <= 0) return;
			const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
			applyHsv({
				h: ratio * 360,
				s: hsv.s,
				v: hsv.v
			}, commit);
		};
		const handleShadeKeyDown = (event) => {
			const step = event.shiftKey ? .1 : .02;
			if (event.key === "ArrowRight") {
				event.preventDefault();
				applyHsv({
					...hsv,
					s: hsv.s + step
				}, false);
			} else if (event.key === "ArrowLeft") {
				event.preventDefault();
				applyHsv({
					...hsv,
					s: hsv.s - step
				}, false);
			} else if (event.key === "ArrowUp") {
				event.preventDefault();
				applyHsv({
					...hsv,
					v: hsv.v + step
				}, false);
			} else if (event.key === "ArrowDown") {
				event.preventDefault();
				applyHsv({
					...hsv,
					v: hsv.v - step
				}, false);
			} else if (event.key === "Home") {
				event.preventDefault();
				applyHsv({
					...hsv,
					s: 0,
					v: 1
				}, false);
			} else if (event.key === "End") {
				event.preventDefault();
				applyHsv({
					...hsv,
					s: 1,
					v: 0
				}, false);
			}
		};
		const handleHueKeyDown = (event) => {
			const step = event.shiftKey ? 15 : 3;
			if (event.key === "ArrowRight" || event.key === "ArrowUp") {
				event.preventDefault();
				applyHsv({
					...hsv,
					h: (hsv.h + step) % 360
				}, false);
			} else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
				event.preventDefault();
				applyHsv({
					...hsv,
					h: (hsv.h - step + 360) % 360
				}, false);
			} else if (event.key === "Home") {
				event.preventDefault();
				applyHsv({
					...hsv,
					h: 0
				}, false);
			} else if (event.key === "End") {
				event.preventDefault();
				applyHsv({
					...hsv,
					h: 359
				}, false);
			}
		};
		const commitHexText = (raw, showErrorIfIncomplete, commitRecentNow = false) => {
			setHexText(raw);
			const parsed = parseHex(raw);
			if (parsed.ok) {
				setHexError(null);
				const nextHsv = hexToHsv(parsed.hex);
				lastAppliedRef.current = parsed.hex;
				pendingRecentRef.current = commitRecentNow ? null : parsed.hex;
				if (commitRecentNow) initialValueRef.current = parsed.hex;
				setHsv((prev) => ({
					h: nextHsv.s < .005 ? prev.h : nextHsv.h,
					s: nextHsv.s,
					v: nextHsv.v
				}));
				onChange(parsed.hex, commitRecentNow);
				return;
			}
			if (showErrorIfIncomplete) setHexError(parsed.error);
			else {
				const stripped = raw.trim().replace(/^#/, "");
				if (/[^0-9a-fA-F]/.test(stripped) || stripped.length > 6) setHexError(parsed.error);
				else setHexError(null);
			}
		};
		const handleEyeDropper = async () => {
			const EyeDropper = getEyeDropper();
			if (!EyeDropper) return;
			try {
				const parsed = parseHex((await new EyeDropper().open()).sRGBHex);
				if (parsed.ok) commitHexText(parsed.hex, true, true);
			} catch {}
		};
		const pureHueHex = hsvToHex({
			h: hsv.h,
			s: 1,
			v: 1
		});
		const activeHex = value.toUpperCase();
		const ink = bestInk(activeHex);
		const inkLabel = ink === "#000000" ? "Black text" : "White text";
		const textRatio = contrastRatio(activeHex, ink);
		const highlightRatio = surfaceForWarning && surfaceForWarning.surfaces.length > 0 ? Math.min(...surfaceForWarning.surfaces.map((surface) => contrastRatio(activeHex, surface))) : null;
		const isLowHighlight = surfaceForWarning !== void 0 && highlightRatio !== null && highlightRatio < surfaceForWarning.minContrast;
		const hasEyeDropper = getEyeDropper() !== null;
		return /* @__PURE__ */ React.createElement("div", {
			ref: popoverRef,
			className: "bcc-popover",
			role: "dialog",
			"aria-modal": "true",
			"aria-label": `Choose ${label}`,
			style: {
				top: `${pos.top}px`,
				left: `${pos.left}px`
			}
		}, /* @__PURE__ */ React.createElement("div", {
			ref: shadeRef,
			className: "bcc-shade-area",
			tabIndex: 0,
			role: "slider",
			"aria-label": `${label} shade and brightness`,
			"aria-valuemin": 0,
			"aria-valuemax": 100,
			"aria-valuenow": Math.round(hsv.s * 100),
			"aria-valuetext": `Saturation ${Math.round(hsv.s * 100)}%, brightness ${Math.round(hsv.v * 100)}%, ${activeHex}`,
			style: {
				backgroundColor: pureHueHex,
				backgroundImage: "linear-gradient(to top, #000000, transparent), linear-gradient(to right, #ffffff, transparent)"
			},
			onPointerDown: (event) => {
				event.currentTarget.setPointerCapture(event.pointerId);
				updateShadeFromPointer(event.clientX, event.clientY, false);
			},
			onPointerMove: (event) => {
				if (event.buttons === 0 && event.pressure === 0) return;
				updateShadeFromPointer(event.clientX, event.clientY, false);
			},
			onPointerUp: (event) => {
				if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
				updateShadeFromPointer(event.clientX, event.clientY, true);
			},
			onKeyDown: handleShadeKeyDown
		}, /* @__PURE__ */ React.createElement("span", {
			className: "bcc-shade-thumb",
			style: {
				left: `${hsv.s * 100}%`,
				top: `${(1 - hsv.v) * 100}%`,
				backgroundColor: activeHex
			}
		})), /* @__PURE__ */ React.createElement("div", {
			ref: hueRef,
			className: "bcc-hue-track",
			tabIndex: 0,
			role: "slider",
			"aria-label": `${label} hue`,
			"aria-valuemin": 0,
			"aria-valuemax": 360,
			"aria-valuenow": Math.round(hsv.h),
			"aria-valuetext": `${Math.round(hsv.h)} degrees`,
			onPointerDown: (event) => {
				event.currentTarget.setPointerCapture(event.pointerId);
				updateHueFromPointer(event.clientX, false);
			},
			onPointerMove: (event) => {
				if (event.buttons === 0 && event.pressure === 0) return;
				updateHueFromPointer(event.clientX, false);
			},
			onPointerUp: (event) => {
				if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
				updateHueFromPointer(event.clientX, true);
			},
			onKeyDown: handleHueKeyDown
		}, /* @__PURE__ */ React.createElement("span", {
			className: "bcc-hue-thumb",
			style: {
				left: `${hsv.h / 360 * 100}%`,
				backgroundColor: pureHueHex
			}
		})), /* @__PURE__ */ React.createElement("div", { className: "bcc-hex-row" }, /* @__PURE__ */ React.createElement("label", { className: "bcc-hex-field" }, /* @__PURE__ */ React.createElement("span", { className: "bcc-sr-only" }, "Hex color code for ", label), /* @__PURE__ */ React.createElement("span", {
			className: "bcc-hex-chip",
			style: { backgroundColor: activeHex },
			"aria-hidden": "true"
		}), /* @__PURE__ */ React.createElement("input", {
			type: "text",
			className: "bcc-hex-input",
			value: hexText,
			spellCheck: false,
			autoComplete: "off",
			"aria-invalid": hexError ? true : void 0,
			"aria-describedby": hexError ? "bcc-hex-error-msg" : void 0,
			placeholder: "#1475E1",
			onChange: (event) => commitHexText(event.target.value, false, false),
			onPaste: (event) => {
				const pasted = event.clipboardData?.getData("text");
				if (typeof pasted === "string") {
					event.preventDefault();
					commitHexText(pasted, true, true);
				}
			},
			onBlur: () => commitHexText(hexText, true, false),
			onKeyDown: (event) => {
				if (event.key === "Enter") {
					event.preventDefault();
					commitHexText(hexText, true, true);
				}
			}
		})), hasEyeDropper ? /* @__PURE__ */ React.createElement("button", {
			type: "button",
			className: "bcc-icon-btn",
			"aria-label": "Pick a color from the screen",
			title: "Pick from screen",
			onClick: () => void handleEyeDropper()
		}, /* @__PURE__ */ React.createElement("svg", {
			width: "16",
			height: "16",
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true"
		}, /* @__PURE__ */ React.createElement("path", { d: "m2 22 1-1h3l9-9" }), /* @__PURE__ */ React.createElement("path", { d: "M3 21v-3l9-9" }), /* @__PURE__ */ React.createElement("path", { d: "m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z" }))) : /* @__PURE__ */ React.createElement("label", {
			className: "bcc-icon-btn",
			title: "Open system color picker",
			"aria-label": "Open system color picker"
		}, /* @__PURE__ */ React.createElement("svg", {
			width: "16",
			height: "16",
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true"
		}, /* @__PURE__ */ React.createElement("path", { d: "m2 22 1-1h3l9-9" }), /* @__PURE__ */ React.createElement("path", { d: "M3 21v-3l9-9" }), /* @__PURE__ */ React.createElement("path", { d: "m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z" })), /* @__PURE__ */ React.createElement("input", {
			type: "color",
			className: "bcc-native-color-input",
			value: activeHex,
			"aria-label": "Open system color picker",
			onChange: (event) => commitHexText(event.target.value, true, false)
		}))), hexError && /* @__PURE__ */ React.createElement("p", {
			id: "bcc-hex-error-msg",
			className: "bcc-hex-error",
			role: "alert"
		}, hexError), recent.length > 0 && /* @__PURE__ */ React.createElement("div", { className: "bcc-recent-wrap" }, /* @__PURE__ */ React.createElement("span", { className: "bcc-recent-label" }, "Recent"), /* @__PURE__ */ React.createElement("div", { className: "bcc-recent-row" }, recent.map((hex) => /* @__PURE__ */ React.createElement("button", {
			key: hex,
			type: "button",
			className: "bcc-recent-swatch",
			style: { backgroundColor: hex },
			"aria-label": `Use recent color ${hex}`,
			title: hex,
			onClick: () => commitHexText(hex, true, true)
		})))), /* @__PURE__ */ React.createElement("div", { className: "bcc-popover-footer" }, /* @__PURE__ */ React.createElement("span", { className: "bcc-contrast-line" }, isLowHighlight && highlightRatio !== null ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("span", {
			"aria-hidden": "true",
			style: {
				color: "#b45309",
				fontWeight: 700
			}
		}, "!"), /* @__PURE__ */ React.createElement("span", null, "Hard to see on background (", formatContrast(highlightRatio), ")")) : /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("span", {
			"aria-hidden": "true",
			style: {
				color: "#1e6a49",
				fontWeight: 700
			}
		}, "✓"), /* @__PURE__ */ React.createElement("span", null, inkLabel, " on this color: ", formatContrast(textRatio)))), canFollowAccent && onFollowAccent && /* @__PURE__ */ React.createElement("button", {
			type: "button",
			className: "bcc-text-btn",
			onClick: () => {
				onFollowAccent();
				onClose();
			}
		}, "Follow accent")));
	};
}
// src/Preview.tsx
function createPreview(React) {
	return function Preview({ mode, resolved, showNumbers }) {
		const modeLabel = mode === "dark" ? "Dark" : "Light";
		return /* @__PURE__ */ React.createElement("div", {
			className: "bcc-preview-col",
			"aria-label": `Live ${modeLabel} preview`
		}, /* @__PURE__ */ React.createElement("div", { className: "bcc-preview-head" }, /* @__PURE__ */ React.createElement("span", null, "Preview"), /* @__PURE__ */ React.createElement("span", null, modeLabel)), /* @__PURE__ */ React.createElement("div", {
			className: "bcc-preview-window",
			style: {
				backgroundColor: resolved.bgApp,
				color: resolved.textStandard,
				borderColor: resolved.borderStandard
			}
		}, /* @__PURE__ */ React.createElement("div", {
			className: "bcc-preview-sidebar",
			"aria-hidden": "true"
		}, /* @__PURE__ */ React.createElement("div", {
			className: "bcc-preview-channel-hdr",
			style: { color: resolved.textSubtle }
		}, "Channels"), /* @__PURE__ */ React.createElement("div", {
			className: "bcc-preview-row",
			style: { color: resolved.textStandard }
		}, /* @__PURE__ */ React.createElement("span", null, "general")), /* @__PURE__ */ React.createElement("div", {
			className: "bcc-preview-row",
			style: {
				backgroundColor: resolved.selectedRowFill,
				color: resolved.selectedRowText,
				fontWeight: 600
			}
		}, /* @__PURE__ */ React.createElement("span", null, "design"), showNumbers && /* @__PURE__ */ React.createElement("span", {
			className: "bcc-preview-callout",
			style: {
				top: "-0.45rem",
				right: "-0.45rem"
			}
		}, "1")), /* @__PURE__ */ React.createElement("div", {
			className: "bcc-preview-row",
			style: { color: resolved.textStandard }
		}, /* @__PURE__ */ React.createElement("span", null, "random"), /* @__PURE__ */ React.createElement("span", {
			className: "bcc-preview-unread-pill",
			style: {
				backgroundColor: resolved.unreadBadgeFill,
				color: resolved.unreadBadgeText
			}
		}, "3"), showNumbers && /* @__PURE__ */ React.createElement("span", {
			className: "bcc-preview-callout",
			style: {
				top: "50%",
				right: "-0.65rem",
				transform: "translateY(-50%)"
			}
		}, "5")), /* @__PURE__ */ React.createElement("div", {
			className: "bcc-preview-row",
			style: { color: resolved.textStandard }
		}, /* @__PURE__ */ React.createElement("span", null, "help"))), /* @__PURE__ */ React.createElement("div", {
			className: "bcc-preview-chat",
			style: {
				backgroundColor: resolved.conversationSurface,
				border: `1px solid ${resolved.conversationBorder}`
			},
			"aria-hidden": "true"
		}, /* @__PURE__ */ React.createElement("div", { className: "bcc-preview-messages" }, /* @__PURE__ */ React.createElement("div", {
			className: "bcc-preview-bubble bcc-preview-bubble-received",
			style: {
				backgroundColor: resolved.conversationMessage,
				color: resolved.conversationText
			}
		}, /* @__PURE__ */ React.createElement("span", null, "Photos are in "), /* @__PURE__ */ React.createElement("span", { style: {
			color: resolved.conversationLinkColor,
			textDecoration: "underline",
			textUnderlineOffset: "2px"
		} }, "the folder"), showNumbers && /* @__PURE__ */ React.createElement("span", {
			className: "bcc-preview-callout",
			style: {
				top: "-0.45rem",
				right: "-0.45rem"
			}
		}, "4")), /* @__PURE__ */ React.createElement("div", {
			className: "bcc-preview-bubble bcc-preview-bubble-own",
			style: {
				backgroundColor: resolved.ownMessageFill,
				color: resolved.ownMessageText
			}
		}, /* @__PURE__ */ React.createElement("span", null, "Got them, thanks"), showNumbers && /* @__PURE__ */ React.createElement("span", {
			className: "bcc-preview-callout",
			style: {
				top: "-0.45rem",
				left: "-0.45rem"
			}
		}, "2")), /* @__PURE__ */ React.createElement("div", {
			className: "bcc-preview-bubble bcc-preview-bubble-received",
			style: {
				backgroundColor: resolved.conversationMessage,
				color: resolved.conversationText
			}
		}, /* @__PURE__ */ React.createElement("span", null, "See you at 2"))), /* @__PURE__ */ React.createElement("div", {
			className: "bcc-preview-composer",
			style: {
				backgroundColor: resolved.conversationComposer,
				border: `1px solid ${resolved.conversationBorder}`
			}
		}, /* @__PURE__ */ React.createElement("span", { style: { color: resolved.conversationTextSubtle } }, "Message"), /* @__PURE__ */ React.createElement("span", {
			className: "bcc-preview-send",
			style: {
				backgroundColor: resolved.sendButtonFill,
				color: resolved.sendButtonText
			}
		}, "↑"), showNumbers && /* @__PURE__ */ React.createElement("span", {
			className: "bcc-preview-callout",
			style: {
				top: "-0.45rem",
				right: "-0.45rem"
			}
		}, "3")))), /* @__PURE__ */ React.createElement("p", { className: "bcc-preview-caption" }, "Text switches between black and white by itself, so it stays readable on any color."));
	};
}
// src/tokens.ts
/** Stock Buzz defaults used for live preview and contrast calculation when not overridden. */
var BUZZ_STOCK = {
	light: {
		bgApp: "#F1F1F2",
		surfacePanel: "#FFFFFF",
		surfaceComposer: "#FFFFFF",
		surfaceMessage: "#F3F3F4",
		textStandard: "#0F0F0F",
		textSubtle: "#525252",
		borderStandard: "#E8E8E8",
		defaultAccent: "#1475E1"
	},
	dark: {
		bgApp: "#101010",
		surfacePanel: "#1A1A1A",
		surfaceComposer: "#232323",
		surfaceMessage: "#292929",
		textStandard: "#FFFFFF",
		textSubtle: "#C7C7C7",
		borderStandard: "#333333",
		defaultAccent: "#1475E1"
	}
};
/**
* Background presets sourced directly from Buzz's own tokens.css ramps:
* Light: Default + step 3 of bee, magenta, iris, cobalt, jade.
* Dark: Default + step 4 of bee, magenta, iris, cobalt, jade (distinct at swatch size).
*/
var BACKGROUND_PRESETS = {
	light: [
		{
			id: "default",
			label: "Buzz default",
			hex: null,
			previewHex: "#F1F1F2"
		},
		{
			id: "bee",
			label: "Warm",
			hex: "#FAF3DF",
			previewHex: "#FAF3DF"
		},
		{
			id: "magenta",
			label: "Blush",
			hex: "#FFEEF3",
			previewHex: "#FFEEF3"
		},
		{
			id: "iris",
			label: "Lavender",
			hex: "#F0F2FF",
			previewHex: "#F0F2FF"
		},
		{
			id: "cobalt",
			label: "Sky",
			hex: "#ECF4FF",
			previewHex: "#ECF4FF"
		},
		{
			id: "jade",
			label: "Sage",
			hex: "#E2F9F0",
			previewHex: "#E2F9F0"
		}
	],
	dark: [
		{
			id: "default",
			label: "Buzz default",
			hex: null,
			previewHex: "#101010"
		},
		{
			id: "bee",
			label: "Warm dark",
			hex: "#312B1C",
			previewHex: "#312B1C"
		},
		{
			id: "magenta",
			label: "Plum dark",
			hex: "#38252C",
			previewHex: "#38252C"
		},
		{
			id: "iris",
			label: "Indigo dark",
			hex: "#272A3C",
			previewHex: "#272A3C"
		},
		{
			id: "cobalt",
			label: "Navy dark",
			hex: "#212C3A",
			previewHex: "#212C3A"
		},
		{
			id: "jade",
			label: "Pine dark",
			hex: "#1E3029",
			previewHex: "#1E3029"
		}
	]
};
/**
* Conversation presets: "Follows background" (null) followed by the exact same
* Light/Dark tints as Background.
*/
var CONVERSATION_PRESETS = {
	light: [{
		id: "same",
		label: "Follows background",
		hex: null,
		previewHex: "#FFFFFF"
	}, ...BACKGROUND_PRESETS.light.slice(1)],
	dark: [{
		id: "same",
		label: "Follows background",
		hex: null,
		previewHex: "#1A1A1A"
	}, ...BACKGROUND_PRESETS.dark.slice(1)]
};
/**
* Canonical Buzz Accent presets (matching ACCENTS in shared/design-system/tokens/brand.ts
* and step-9 hex values in shared/design-system/styles/tokens.css).
*/
var ACCENT_PRESETS = {
	light: [
		{
			id: "bee",
			label: "Honey",
			hex: "#F5C518",
			previewHex: "#F5C518"
		},
		{
			id: "magenta",
			label: "Magenta",
			hex: "#DF1E85",
			previewHex: "#DF1E85"
		},
		{
			id: "iris",
			label: "Iris",
			hex: "#5F55FA",
			previewHex: "#5F55FA"
		},
		{
			id: "cobalt",
			label: "Cobalt",
			hex: "#1475E1",
			previewHex: "#1475E1"
		},
		{
			id: "citrus",
			label: "Citrus",
			hex: "#BEDA36",
			previewHex: "#BEDA36"
		},
		{
			id: "mono",
			label: "Mono",
			hex: "#1A1A1A",
			previewHex: "#1A1A1A"
		}
	],
	dark: [
		{
			id: "bee",
			label: "Honey",
			hex: "#F5C518",
			previewHex: "#F5C518"
		},
		{
			id: "magenta",
			label: "Magenta",
			hex: "#DF1E85",
			previewHex: "#DF1E85"
		},
		{
			id: "iris",
			label: "Iris",
			hex: "#5F55FA",
			previewHex: "#5F55FA"
		},
		{
			id: "cobalt",
			label: "Cobalt",
			hex: "#1475E1",
			previewHex: "#1475E1"
		},
		{
			id: "citrus",
			label: "Citrus",
			hex: "#BEDA36",
			previewHex: "#BEDA36"
		},
		{
			id: "mono",
			label: "Mono",
			hex: "#E6E6E6",
			previewHex: "#E6E6E6"
		}
	]
};
/**
* Centralized token table: every Buzz CSS custom property overridden by this plugin,
* grouped by the five highlight roles and background/accent layers.
*/
var HIGHLIGHTS = [
	{
		key: "selectedRow",
		number: 1,
		label: "Selected row",
		minContrast: 3,
		surfaceRole: "bgApp",
		tokens: [
			"--surface-sidebar-selected",
			"--text-sidebar-selected",
			"--surface-navigation-selected",
			"--text-navigation-selected",
			"--affordance-navigation-selected",
			"--text-row-selected",
			"--text-row-selected-subtle",
			"--text-row-selected-metadata",
			"--affordance-sidebar-hover",
			"--text-sidebar-hover"
		]
	},
	{
		key: "ownMessages",
		number: 2,
		label: "Your messages",
		minContrast: 3,
		surfaceRole: "surfacePanel",
		tokens: [
			"--surface-message-own",
			"--surface-message-own-hover",
			"--text-message-own",
			"--text-message-link-own",
			"--text-mention-own",
			"--icon-subtle-own",
			"--text-metadata-own",
			"--icon-success-own",
			"--icon-categorical-purple-own",
			"--surface-text-selection-own",
			"--text-on-selection-own",
			"--affordance-reaction-self",
			"--text-reaction-self",
			"--affordance-reaction-self-own",
			"--text-reaction-self-own"
		]
	},
	{
		key: "sendButton",
		number: 3,
		label: "Send button",
		minContrast: 3,
		surfaceRole: "surfaceComposer",
		tokens: [
			"--affordance-accent-prominent",
			"--affordance-accent-prominent-hover",
			"--affordance-accent-prominent-pressed",
			"--text-on-accent"
		]
	},
	{
		key: "links",
		number: 4,
		label: "Links and mentions",
		minContrast: 4.5,
		surfaceRole: "surfacePanel",
		tokens: [
			"--text-message-link",
			"--text-link",
			"--accent-link",
			"--accent-link-hover",
			"--affordance-link-hover",
			"--affordance-mention-self",
			"--affordance-mention-self-hover",
			"--text-mention-self"
		]
	},
	{
		key: "unreadBadges",
		number: 5,
		label: "Unread dots and counts",
		minContrast: 3,
		surfaceRole: "bgApp",
		tokens: [
			"--surface-corner-count",
			"--text-corner-count",
			"--text-unread-divider",
			"--border-unread-divider",
			"--text-dock-count"
		]
	}
];
var HIGHLIGHT_KEYS = HIGHLIGHTS.map((h) => h.key);
// src/state.ts
var STORAGE_KEY = "buzz-custom-colors.v1";
var MAX_RECENT = 6;
function createEmptyHighlights() {
	return {
		selectedRow: null,
		ownMessages: null,
		sendButton: null,
		links: null,
		unreadBadges: null
	};
}
function createDefaultModePalette() {
	return {
		background: null,
		conversation: null,
		accent: null,
		highlights: createEmptyHighlights()
	};
}
function createDefaultConfig() {
	return {
		version: 1,
		light: createDefaultModePalette(),
		dark: createDefaultModePalette(),
		recent: []
	};
}
function isModeCustomized(palette) {
	if (palette.background !== null || palette.conversation !== null || palette.accent !== null) return true;
	return HIGHLIGHT_KEYS.some((key) => palette.highlights[key] !== null);
}
function isAnyCustomized(config) {
	return isModeCustomized(config.light) || isModeCustomized(config.dark);
}
function hasCustomHighlights(palette) {
	return HIGHLIGHT_KEYS.some((key) => palette.highlights[key] !== null);
}
function isPlainObject(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function sanitizeModePalette(raw) {
	const result = createDefaultModePalette();
	if (!isPlainObject(raw)) return result;
	result.background = normalizeHexOrNull(raw.background);
	result.conversation = normalizeHexOrNull(raw.conversation);
	result.accent = normalizeHexOrNull(raw.accent);
	if (isPlainObject(raw.highlights)) for (const key of HIGHLIGHT_KEYS) result.highlights[key] = normalizeHexOrNull(raw.highlights[key]);
	return result;
}
function sanitizeConfig(raw) {
	const defaults = createDefaultConfig();
	if (!isPlainObject(raw)) return defaults;
	const recent = [];
	if (Array.isArray(raw.recent)) for (const item of raw.recent) {
		const hex = normalizeHexOrNull(item);
		if (hex && !recent.includes(hex)) recent.push(hex);
		if (recent.length >= MAX_RECENT) break;
	}
	return {
		version: 1,
		light: sanitizeModePalette(raw.light),
		dark: sanitizeModePalette(raw.dark),
		recent
	};
}
function addRecentColor(recent, hex) {
	const normalized = hex.toUpperCase();
	return [normalized, ...recent.filter((c) => c.toUpperCase() !== normalized)].slice(0, MAX_RECENT);
}
/** Compact, single-line shareable JSON for Copy colors / Paste colors. */
function serializeColorsForCopy(config) {
	const packMode = (palette) => {
		const out = {};
		if (palette.background) out.bg = palette.background;
		if (palette.conversation) out.conversation = palette.conversation;
		if (palette.accent) out.accent = palette.accent;
		const hl = {};
		for (const key of HIGHLIGHT_KEYS) {
			const val = palette.highlights[key];
			if (val) hl[key] = val;
		}
		if (Object.keys(hl).length > 0) out.highlights = hl;
		return out;
	};
	return JSON.stringify({
		buzzColors: 1,
		light: packMode(config.light),
		dark: packMode(config.dark)
	});
}
var ALLOWED_TOP_KEYS = /* @__PURE__ */ new Set([
	"buzzColors",
	"light",
	"dark"
]);
var ALLOWED_MODE_KEYS = /* @__PURE__ */ new Set([
	"bg",
	"background",
	"conversation",
	"threadBg",
	"threadBackground",
	"accent",
	"highlights"
]);
var ALLOWED_HIGHLIGHT_KEYS = new Set(HIGHLIGHT_KEYS);
function parseModeStrict(raw, modeName) {
	if (raw === void 0) return {
		ok: true,
		palette: createDefaultModePalette()
	};
	if (!isPlainObject(raw)) return {
		ok: false,
		error: `Invalid ${modeName} palette: expected an object.`
	};
	for (const key of Object.keys(raw)) if (!ALLOWED_MODE_KEYS.has(key)) return {
		ok: false,
		error: `Unknown field "${key}" in ${modeName} colors.`
	};
	const palette = createDefaultModePalette();
	const bgRaw = raw.bg !== void 0 ? raw.bg : raw.background;
	if (bgRaw !== void 0 && bgRaw !== null) {
		if (typeof bgRaw !== "string") return {
			ok: false,
			error: `Invalid ${modeName} background color.`
		};
		const parsed = parseHex(bgRaw);
		if (!parsed.ok) return {
			ok: false,
			error: `Invalid ${modeName} background color "${bgRaw}".`
		};
		palette.background = parsed.hex;
	}
	const convRaw = raw.conversation !== void 0 ? raw.conversation : raw.threadBg !== void 0 ? raw.threadBg : raw.threadBackground;
	if (convRaw !== void 0 && convRaw !== null) {
		if (typeof convRaw !== "string") return {
			ok: false,
			error: `Invalid ${modeName} conversation color.`
		};
		const parsed = parseHex(convRaw);
		if (!parsed.ok) return {
			ok: false,
			error: `Invalid ${modeName} conversation color "${convRaw}".`
		};
		palette.conversation = parsed.hex;
	}
	if (raw.accent !== void 0 && raw.accent !== null) {
		if (typeof raw.accent !== "string") return {
			ok: false,
			error: `Invalid ${modeName} accent color.`
		};
		const parsed = parseHex(raw.accent);
		if (!parsed.ok) return {
			ok: false,
			error: `Invalid ${modeName} accent color "${raw.accent}".`
		};
		palette.accent = parsed.hex;
	}
	if (raw.highlights !== void 0 && raw.highlights !== null) {
		if (!isPlainObject(raw.highlights)) return {
			ok: false,
			error: `Invalid ${modeName} highlights: expected an object.`
		};
		for (const [k, v] of Object.entries(raw.highlights)) {
			if (!ALLOWED_HIGHLIGHT_KEYS.has(k)) return {
				ok: false,
				error: `Unknown highlight "${k}" in ${modeName} colors.`
			};
			if (v === null || v === void 0) continue;
			if (typeof v !== "string") return {
				ok: false,
				error: `Invalid ${modeName} highlight "${k}".`
			};
			const parsed = parseHex(v);
			if (!parsed.ok) return {
				ok: false,
				error: `Invalid ${modeName} highlight "${k}" color "${v}".`
			};
			palette.highlights[k] = parsed.hex;
		}
	}
	return {
		ok: true,
		palette
	};
}
/** Strict parser for Paste colors; rejects malformed strings without mutating state. */
function parseCopiedColors(rawText, existingRecent = []) {
	const trimmed = rawText.trim();
	if (!trimmed) return {
		ok: false,
		error: "Nothing to paste. Copy colors first, then paste them here."
	};
	let parsed;
	try {
		parsed = JSON.parse(trimmed);
	} catch {
		return {
			ok: false,
			error: "That doesn't look like copied Buzz colors. Nothing was changed."
		};
	}
	if (!isPlainObject(parsed) || parsed.buzzColors !== 1) return {
		ok: false,
		error: "Unrecognized color format. Use Copy colors from Custom colors to share a set."
	};
	for (const key of Object.keys(parsed)) if (!ALLOWED_TOP_KEYS.has(key)) return {
		ok: false,
		error: `Unknown field "${key}" in pasted colors. Nothing was changed.`
	};
	const light = parseModeStrict(parsed.light, "light");
	if (!light.ok) return light;
	const dark = parseModeStrict(parsed.dark, "dark");
	if (!dark.ok) return dark;
	let recent = [...existingRecent];
	for (const palette of [light.palette, dark.palette]) {
		if (palette.background) recent = addRecentColor(recent, palette.background);
		if (palette.conversation) recent = addRecentColor(recent, palette.conversation);
		if (palette.accent) recent = addRecentColor(recent, palette.accent);
		for (const key of HIGHLIGHT_KEYS) {
			const val = palette.highlights[key];
			if (val) recent = addRecentColor(recent, val);
		}
	}
	return {
		ok: true,
		config: {
			version: 1,
			light: light.palette,
			dark: dark.palette,
			recent
		}
	};
}
var ACCENT_FILL_HIGHLIGHT_KEYS = [
	"selectedRow",
	"ownMessages",
	"sendButton",
	"unreadBadges"
];
/**
* Returns the exact set of surfaces a highlight role is evaluated against,
* shared between SettingsPanel warnings and PickerPopover live contrast status.
*/
function getHighlightCheckSurfaces(key, resolved) {
	if (key === "links") {
		if (resolved.hasCustomConversation) return [resolved.conversationSurface, resolved.conversationMessage];
		return [
			resolved.surfacePanel,
			resolved.surfaceMessage,
			resolved.bgApp
		];
	}
	if (key === "ownMessages") return [resolved.conversationSurface];
	if (key === "sendButton") return [resolved.conversationComposer];
	return [resolved.bgApp];
}
/**
* Returns the surfaces evaluated for an accent color (covering the fill
* highlights that currently follow the accent). When `palette` is omitted,
* returns all fill surfaces across window and conversation.
*/
function getAccentCheckSurfaces(resolved, palette) {
	const keys = palette ? ACCENT_FILL_HIGHLIGHT_KEYS.filter((k) => palette.highlights[k] === null) : ACCENT_FILL_HIGHLIGHT_KEYS;
	const out = [];
	for (const key of keys) for (const s of getHighlightCheckSurfaces(key, resolved)) if (!out.includes(s)) out.push(s);
	return out;
}
/**
* Resolves the concrete preview colors and contrast warnings for a mode
* (using stock Buzz values for any slot that has not been customized).
*/
function resolveModePreview(palette, mode, hostAccentHex) {
	const stock = BUZZ_STOCK[mode];
	const ladder = palette.background ? generateBackgroundLadder(palette.background, mode) : null;
	const bgApp = ladder ? ladder.bgApp : stock.bgApp;
	const surfacePanel = ladder ? ladder.surfacePanel : stock.surfacePanel;
	const surfaceComposer = ladder ? ladder.surfaceComposer : stock.surfaceComposer;
	const surfaceMessage = ladder ? ladder.surfaceMessage : stock.surfaceMessage;
	const borderStandard = ladder ? ladder.borderStandard : stock.borderStandard;
	const textStandard = ladder ? ladder.textStandard : stock.textStandard;
	const textSubtle = ladder ? ladder.textSubtle : stock.textSubtle;
	const accentHex = palette.accent ?? hostAccentHex ?? stock.defaultAccent;
	const accentRamp = generateAccentRamp(accentHex, mode, surfacePanel);
	const hasCustomConversation = palette.conversation !== null;
	const convLadder = palette.conversation ? generateConversationLadder(palette.conversation, mode, accentHex) : null;
	const conversationSurface = convLadder ? convLadder.surfacePanel : surfacePanel;
	const conversationComposer = convLadder ? convLadder.surfaceComposer : surfaceComposer;
	const conversationMessage = convLadder ? convLadder.surfaceMessage : surfaceMessage;
	const conversationBorder = convLadder ? convLadder.borderStandard : borderStandard;
	const conversationText = convLadder ? convLadder.textStandard : textStandard;
	const conversationTextSubtle = convLadder ? convLadder.textSubtle : textSubtle;
	const selectedRowFill = palette.highlights.selectedRow ?? accentHex;
	const selectedRowText = bestInk(selectedRowFill);
	const ownMessageFill = palette.highlights.ownMessages ?? accentHex;
	const ownMessageText = bestInk(ownMessageFill);
	const sendButtonFill = palette.highlights.sendButton ?? accentHex;
	const sendButtonText = bestInk(sendButtonFill);
	const linkColor = palette.highlights.links ? palette.highlights.links : deriveReadableLinkColor(accentRamp.steps[8], [
		bgApp,
		surfacePanel,
		surfaceMessage,
		surfaceComposer
	], 4.55);
	const conversationLinkColor = palette.highlights.links ? palette.highlights.links : convLadder ? deriveReadableLinkColor(accentRamp.steps[8], [
		convLadder.surfacePanel,
		convLadder.surfaceMessage,
		convLadder.surfaceComposer,
		convLadder.affordanceSubtleHover
	], 4.55) : linkColor;
	const unreadBadgeFill = palette.highlights.unreadBadges ?? accentHex;
	const unreadBadgeText = bestInk(unreadBadgeFill);
	const surfaceRef = {
		bgApp,
		surfacePanel,
		surfaceComposer,
		surfaceMessage,
		hasCustomConversation,
		conversationSurface,
		conversationComposer,
		conversationMessage
	};
	const effectiveByKey = {
		selectedRow: selectedRowFill,
		ownMessages: ownMessageFill,
		sendButton: sendButtonFill,
		links: conversationLinkColor,
		unreadBadges: unreadBadgeFill
	};
	const warnings = {};
	for (const def of HIGHLIGHTS) {
		const currentHex = effectiveByKey[def.key];
		const checkSurfaces = getHighlightCheckSurfaces(def.key, surfaceRef);
		let bindingRatio = Infinity;
		let bindingSurface = checkSurfaces[0];
		for (const s of checkSurfaces) {
			const r = contrastRatio(currentHex, s);
			if (r < bindingRatio) {
				bindingRatio = r;
				bindingSurface = s;
			}
		}
		if (bindingRatio < def.minContrast) {
			const target = def.key === "links" ? 4.6 : 3.5;
			const suggested = def.key === "links" ? deriveReadableLinkColor(currentHex, checkSurfaces, 4.6) : suggestClearerShadeMulti(currentHex, checkSurfaces, target);
			warnings[def.key] = {
				key: def.key,
				ratio: bindingRatio,
				minRatio: def.minContrast,
				surfaceHex: bindingSurface,
				currentHex,
				suggestedHex: suggested
			};
		}
	}
	const accentFollowingFillKeys = ACCENT_FILL_HIGHLIGHT_KEYS.filter((key) => palette.highlights[key] === null);
	let accentWarning = null;
	const affectedFollowing = accentFollowingFillKeys.filter((k) => warnings[k] !== void 0);
	if (affectedFollowing.length > 0) {
		let worstRatio = Infinity;
		let worstSurface = bgApp;
		const surfacesToClear = [];
		for (const key of accentFollowingFillKeys) for (const s of getHighlightCheckSurfaces(key, surfaceRef)) {
			if (!surfacesToClear.includes(s)) surfacesToClear.push(s);
			const r = contrastRatio(accentHex, s);
			if (r < worstRatio) {
				worstRatio = r;
				worstSurface = s;
			}
		}
		if (worstRatio < 3) {
			const singleSuggested = suggestClearerShadeMulti(accentHex, surfacesToClear, 3.5, 3);
			const canFixWithSingleAccent = Math.min(...surfacesToClear.map((s) => contrastRatio(singleSuggested, s))) >= 3;
			const suggestedHighlights = {};
			if (!canFixWithSingleAccent) for (const key of affectedFollowing) {
				const w = warnings[key];
				if (w) suggestedHighlights[key] = w.suggestedHex;
			}
			accentWarning = {
				ratio: worstRatio,
				minRatio: 3,
				surfaceHex: worstSurface,
				currentHex: accentHex,
				suggestedHex: singleSuggested,
				fixMode: canFixWithSingleAccent ? "accent" : "highlights",
				suggestedHighlights,
				affectedKeys: affectedFollowing
			};
		}
	}
	return {
		bgApp,
		surfacePanel,
		surfaceComposer,
		surfaceMessage,
		borderStandard,
		textStandard,
		textSubtle,
		hasCustomConversation,
		conversationSurface,
		conversationComposer,
		conversationMessage,
		conversationBorder,
		conversationText,
		conversationTextSubtle,
		conversationLinkColor,
		accentHex,
		selectedRowFill,
		selectedRowText,
		ownMessageFill,
		ownMessageText,
		sendButtonFill,
		sendButtonText,
		linkColor,
		unreadBadgeFill,
		unreadBadgeText,
		accentWarning,
		warnings
	};
}
/**
* Applies an AccentContrastWarning one-click fix to a ModePalette.
* - When `warning.fixMode === "accent"`, updates the mode's accent color.
* - When `warning.fixMode === "highlights"` (incompatible backgrounds), adjusts only
*   the affected accent-following highlights individually and preserves the accent
*   plus every explicit highlight override.
*/
function applyAccentContrastFix(palette, warning) {
	if (warning.fixMode === "highlights") {
		const nextHighlights = { ...palette.highlights };
		for (const key of warning.affectedKeys) {
			const suggested = warning.suggestedHighlights[key];
			if (nextHighlights[key] === null && suggested) nextHighlights[key] = normalizeHexOrNull(suggested);
		}
		return {
			...palette,
			highlights: nextHighlights
		};
	}
	return {
		...palette,
		accent: normalizeHexOrNull(warning.suggestedHex)
	};
}
function createCustomColorsStore(storage) {
	let state = createDefaultConfig();
	if (storage) try {
		const raw = storage.getItem(STORAGE_KEY);
		if (raw) state = sanitizeConfig(JSON.parse(raw));
	} catch {
		state = createDefaultConfig();
	}
	const listeners = /* @__PURE__ */ new Set();
	const resetListeners = /* @__PURE__ */ new Set();
	const persist = (next) => {
		state = next;
		if (storage) try {
			if (!isAnyCustomized(next) && next.recent.length === 0) storage.removeItem(STORAGE_KEY);
			else storage.setItem(STORAGE_KEY, JSON.stringify(next));
		} catch {}
		for (const listener of listeners) listener();
	};
	const updateMode = (mode, updater, recentHex) => {
		const nextPalette = updater(state[mode]);
		const nextRecent = recentHex ? addRecentColor(state.recent, recentHex) : state.recent;
		persist({
			...state,
			[mode]: nextPalette,
			recent: nextRecent
		});
	};
	return {
		snapshot: () => state,
		subscribe: (listener) => {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		subscribeReset: (listener) => {
			resetListeners.add(listener);
			return () => {
				resetListeners.delete(listener);
			};
		},
		setBackground: (mode, hex, record = false) => {
			const norm = hex ? normalizeHexOrNull(hex) : null;
			updateMode(mode, (p) => ({
				...p,
				background: norm
			}), record && norm ? norm : null);
		},
		setConversation: (mode, hex, record = false) => {
			const norm = hex ? normalizeHexOrNull(hex) : null;
			updateMode(mode, (p) => ({
				...p,
				conversation: norm
			}), record && norm ? norm : null);
		},
		setAccent: (mode, hex, record = false) => {
			const norm = hex ? normalizeHexOrNull(hex) : null;
			updateMode(mode, (p) => ({
				...p,
				accent: norm
			}), record && norm ? norm : null);
		},
		setHighlight: (mode, key, hex, record = false) => {
			const norm = hex ? normalizeHexOrNull(hex) : null;
			updateMode(mode, (p) => ({
				...p,
				highlights: {
					...p.highlights,
					[key]: norm
				}
			}), record && norm ? norm : null);
		},
		applyAccentFix: (mode, warning) => {
			const nextPalette = applyAccentContrastFix(state[mode], warning);
			let nextRecent = state.recent;
			if (warning.fixMode === "highlights") for (const key of warning.affectedKeys) {
				const applied = nextPalette.highlights[key];
				if (applied && state[mode].highlights[key] === null) nextRecent = addRecentColor(nextRecent, applied);
			}
			else if (nextPalette.accent) nextRecent = addRecentColor(nextRecent, nextPalette.accent);
			persist({
				...state,
				[mode]: nextPalette,
				recent: nextRecent
			});
		},
		recordRecent: (hex) => {
			const norm = normalizeHexOrNull(hex);
			if (!norm) return;
			persist({
				...state,
				recent: addRecentColor(state.recent, norm)
			});
		},
		resetHighlightsToAccent: (mode) => {
			updateMode(mode, (p) => ({
				...p,
				highlights: createEmptyHighlights()
			}));
		},
		replaceAll: (next) => {
			persist(sanitizeConfig(next));
		},
		resetAll: () => {
			const previous = state;
			persist({
				...createDefaultConfig(),
				recent: state.recent
			});
			if (isAnyCustomized(previous)) for (const listener of resetListeners) listener(previous);
			return previous;
		}
	};
}
// src/SettingsPanel.tsx
function createSettingsPanel(React, deps) {
	const Preview = createPreview(React);
	const PickerPopover = createPickerPopover(React);
	return function CustomColorsSettingsPanel() {
		const config = React.useSyncExternalStore(deps.store.subscribe, deps.store.snapshot);
		const hostMode = React.useSyncExternalStore(deps.subscribeHostMode, deps.getHostMode);
		const [editMode, setEditMode] = React.useState(() => deps.getHostMode());
		const userPickedModeRef = React.useRef(false);
		React.useEffect(() => {
			if (!userPickedModeRef.current) setEditMode(hostMode);
		}, [hostMode]);
		const palette = config[editMode];
		const [highlightsOpen, setHighlightsOpen] = React.useState(() => hasCustomHighlights(config[deps.getHostMode()]));
		const [pickerTarget, setPickerTarget] = React.useState(null);
		const [pickerAnchor, setPickerAnchor] = React.useState(null);
		const [pasteOpen, setPasteOpen] = React.useState(false);
		const [pasteDraft, setPasteDraft] = React.useState("");
		const [status, setStatus] = React.useState(null);
		const bgSwatchesRef = React.useRef([]);
		const convSwatchesRef = React.useRef([]);
		const accentSwatchesRef = React.useRef([]);
		const highlightButtonsRef = React.useRef({});
		const pasteInputRef = React.useRef(null);
		React.useEffect(() => {
			return deps.store.subscribeReset((previous) => {
				setPickerTarget(null);
				setPickerAnchor(null);
				setStatus({
					text: "Restored Buzz default colors.",
					isError: false,
					undoConfig: previous
				});
			});
		}, []);
		const bgPresets = BACKGROUND_PRESETS[editMode];
		const convPresets = CONVERSATION_PRESETS[editMode];
		const accentPresets = ACCENT_PRESETS[editMode];
		const hostAccentHex = deps.getHostAccentHex(editMode);
		const resolved = resolveModePreview(palette, editMode, hostAccentHex);
		const bgIsCustom = palette.background !== null && !bgPresets.some((preset) => preset.hex?.toUpperCase() === palette.background?.toUpperCase());
		const convIsCustom = palette.conversation !== null && !convPresets.some((preset) => preset.hex?.toUpperCase() === palette.conversation?.toUpperCase());
		const accentIsCustom = palette.accent !== null && !accentPresets.some((preset) => preset.hex?.toUpperCase() === palette.accent?.toUpperCase());
		const activeBgIndex = bgIsCustom ? bgPresets.length : Math.max(0, bgPresets.findIndex((p) => p.hex === null ? palette.background === null : p.hex.toUpperCase() === palette.background?.toUpperCase()));
		const activeConvIndex = convIsCustom ? convPresets.length : Math.max(0, convPresets.findIndex((p) => p.hex === null ? palette.conversation === null : p.hex.toUpperCase() === palette.conversation?.toUpperCase()));
		const activeAccentIndex = accentIsCustom ? accentPresets.length : accentPresets.findIndex((p) => palette.accent === null ? p.hex?.toUpperCase() === hostAccentHex.toUpperCase() : p.hex?.toUpperCase() === palette.accent.toUpperCase());
		const closePicker = React.useCallback(() => {
			const returnTarget = pickerAnchor;
			setPickerTarget(null);
			setPickerAnchor(null);
			if (returnTarget && returnTarget.isConnected) returnTarget.focus();
		}, [pickerAnchor]);
		const openPicker = (target, anchor) => {
			setPickerTarget(target);
			setPickerAnchor(anchor);
		};
		const handleSwatchRadioKeyDown = (event, index, total, refs, onSelectIndex) => {
			let next = index;
			if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % total;
			else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + total) % total;
			else if (event.key === "Home") next = 0;
			else if (event.key === "End") next = total - 1;
			else return;
			event.preventDefault();
			const btn = refs.current[next] ?? null;
			btn?.focus();
			onSelectIndex(next, btn);
		};
		const handleCopy = async () => {
			const payload = serializeColorsForCopy(config);
			if (await deps.writeClipboard(payload)) {
				setStatus({
					text: "Copied colors to clipboard.",
					isError: false
				});
				deps.notify?.("Copied colors");
			} else {
				setPasteDraft(payload);
				setPasteOpen(true);
				setStatus({
					text: "Clipboard access was unavailable. Copy the text from the box below.",
					isError: false
				});
			}
		};
		const applyPastedText = (text) => {
			const parsed = parseCopiedColors(text, config.recent);
			if (!parsed.ok) {
				setStatus({
					text: parsed.error,
					isError: true
				});
				return false;
			}
			deps.store.replaceAll(parsed.config);
			setPasteOpen(false);
			setPasteDraft("");
			setStatus({
				text: "Applied pasted colors.",
				isError: false
			});
			deps.notify?.("Applied pasted colors");
			return true;
		};
		const handlePasteClick = async () => {
			const clipText = await deps.readClipboard();
			if (clipText !== null && clipText.trim().length > 0) {
				if (applyPastedText(clipText)) return;
			}
			setPasteOpen(true);
			setTimeout(() => pasteInputRef.current?.focus(), 0);
		};
		const handleReset = () => {
			const previous = deps.store.resetAll();
			deps.notify?.("Restored Buzz default colors", () => {
				deps.store.replaceAll(previous);
				setStatus({
					text: "Restored your previous colors.",
					isError: false
				});
			});
		};
		let pickerValue = resolved.bgApp;
		let pickerLabel = "Background color";
		let pickerSurfaceForWarning;
		let pickerCanFollowAccent = false;
		let pickerOnFollowAccent;
		let pickerOnChange = () => {};
		if (pickerTarget?.kind === "background") {
			pickerValue = palette.background ?? resolved.bgApp;
			pickerLabel = `${editMode === "dark" ? "Dark" : "Light"} background color`;
			pickerOnChange = (hex, commit) => deps.store.setBackground(editMode, hex, commit);
		} else if (pickerTarget?.kind === "conversation") {
			pickerValue = palette.conversation ?? resolved.conversationSurface;
			pickerLabel = `${editMode === "dark" ? "Dark" : "Light"} conversation color`;
			pickerOnChange = (hex, commit) => deps.store.setConversation(editMode, hex, commit);
		} else if (pickerTarget?.kind === "accent") {
			pickerValue = palette.accent ?? resolved.accentHex;
			pickerLabel = `${editMode === "dark" ? "Dark" : "Light"} accent color`;
			pickerSurfaceForWarning = {
				surfaces: getAccentCheckSurfaces(resolved, palette),
				minContrast: 3
			};
			pickerOnChange = (hex, commit) => deps.store.setAccent(editMode, hex, commit);
		} else if (pickerTarget?.kind === "highlight") {
			const def = HIGHLIGHTS.find((h) => h.key === pickerTarget.key);
			const currentOverride = palette.highlights[def.key];
			pickerValue = currentOverride ?? (def.key === "links" ? resolved.conversationLinkColor : resolved.accentHex);
			pickerLabel = `${def.label} color`;
			pickerSurfaceForWarning = {
				surfaces: getHighlightCheckSurfaces(def.key, resolved),
				minContrast: def.minContrast
			};
			pickerCanFollowAccent = currentOverride !== null;
			pickerOnFollowAccent = () => deps.store.setHighlight(editMode, def.key, null);
			pickerOnChange = (hex, commit) => deps.store.setHighlight(editMode, def.key, hex, commit);
		}
		const anyCustom = isAnyCustomized(config);
		const modeHasHighlights = hasCustomHighlights(palette);
		return /* @__PURE__ */ React.createElement("section", {
			className: "bcc-root",
			"aria-labelledby": "bcc-heading"
		}, /* @__PURE__ */ React.createElement("div", { className: "bcc-header" }, /* @__PURE__ */ React.createElement("div", { className: "bcc-header-title-wrap" }, /* @__PURE__ */ React.createElement("h2", {
			id: "bcc-heading",
			className: "bcc-title"
		}, "Colors"), /* @__PURE__ */ React.createElement("p", { className: "bcc-subtitle" }, "One set for each mode")), /* @__PURE__ */ React.createElement("div", {
			className: "bcc-mode-switch",
			role: "radiogroup",
			"aria-label": "Color set to edit"
		}, ["light", "dark"].map((m) => {
			const selected = editMode === m;
			return /* @__PURE__ */ React.createElement("button", {
				key: m,
				type: "button",
				role: "radio",
				"aria-checked": selected,
				tabIndex: selected ? 0 : -1,
				className: "bcc-mode-btn",
				onClick: () => {
					userPickedModeRef.current = true;
					setEditMode(m);
					setPickerTarget(null);
				},
				onKeyDown: (event) => {
					if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
						event.preventDefault();
						userPickedModeRef.current = true;
						setEditMode(m === "light" ? "dark" : "light");
						setPickerTarget(null);
					}
				}
			}, m === "light" ? "Light" : "Dark");
		}))), /* @__PURE__ */ React.createElement("div", { className: "bcc-card" }, /* @__PURE__ */ React.createElement("div", { className: "bcc-controls-col" }, /* @__PURE__ */ React.createElement("div", { className: "bcc-section" }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("h3", { className: "bcc-section-label" }, "Background"), /* @__PURE__ */ React.createElement("p", { className: "bcc-section-hint" }, "The window and the sidebar.")), /* @__PURE__ */ React.createElement("div", {
			className: "bcc-swatch-row",
			role: "radiogroup",
			"aria-label": `${editMode === "dark" ? "Dark" : "Light"} background color`
		}, bgPresets.map((preset, idx) => {
			const checked = activeBgIndex === idx;
			return /* @__PURE__ */ React.createElement("button", {
				key: preset.id,
				ref: (el) => {
					bgSwatchesRef.current[idx] = el;
				},
				type: "button",
				role: "radio",
				"aria-checked": checked,
				"aria-label": `${preset.label} background${preset.hex ? ` (${preset.hex})` : ""}`,
				title: preset.label,
				tabIndex: checked ? 0 : -1,
				className: "bcc-swatch",
				onClick: () => {
					deps.store.setBackground(editMode, preset.hex);
					setPickerTarget(null);
				},
				onKeyDown: (event) => handleSwatchRadioKeyDown(event, idx, bgPresets.length + 1, bgSwatchesRef, (nextIdx) => {
					if (nextIdx < bgPresets.length) deps.store.setBackground(editMode, bgPresets[nextIdx].hex);
				})
			}, /* @__PURE__ */ React.createElement("span", {
				className: "bcc-swatch-inner",
				style: { backgroundColor: preset.previewHex }
			}));
		}), /* @__PURE__ */ React.createElement("button", {
			ref: (el) => {
				bgSwatchesRef.current[bgPresets.length] = el;
			},
			type: "button",
			role: "radio",
			"aria-checked": bgIsCustom,
			"aria-label": bgIsCustom && palette.background ? `Custom background color ${palette.background}, open color picker` : "Choose custom background color",
			title: bgIsCustom && palette.background ? `Custom (${palette.background})` : "Choose any background color",
			tabIndex: bgIsCustom ? 0 : -1,
			className: bgIsCustom ? "bcc-swatch" : "bcc-swatch bcc-swatch-plus",
			onClick: (event) => openPicker({ kind: "background" }, event.currentTarget),
			onKeyDown: (event) => handleSwatchRadioKeyDown(event, bgPresets.length, bgPresets.length + 1, bgSwatchesRef, (nextIdx) => {
				if (nextIdx < bgPresets.length) deps.store.setBackground(editMode, bgPresets[nextIdx].hex);
			})
		}, bgIsCustom && palette.background ? /* @__PURE__ */ React.createElement("span", {
			className: "bcc-swatch-inner",
			style: { backgroundColor: palette.background }
		}) : /* @__PURE__ */ React.createElement("span", { "aria-hidden": "true" }, "+")))), /* @__PURE__ */ React.createElement("div", { className: "bcc-section" }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("h3", { className: "bcc-section-label" }, "Conversation"), /* @__PURE__ */ React.createElement("p", { className: "bcc-section-hint" }, "Behind messages in channels, DMs and replies.")), /* @__PURE__ */ React.createElement("div", {
			className: "bcc-swatch-row",
			role: "radiogroup",
			"aria-label": `${editMode === "dark" ? "Dark" : "Light"} conversation color`
		}, convPresets.map((preset, idx) => {
			const checked = activeConvIndex === idx;
			const swatchFill = preset.hex === null ? resolved.surfacePanel : preset.previewHex;
			return /* @__PURE__ */ React.createElement("button", {
				key: preset.id,
				ref: (el) => {
					convSwatchesRef.current[idx] = el;
				},
				type: "button",
				role: "radio",
				"aria-checked": checked,
				"aria-label": preset.hex === null ? preset.label : `${preset.label} conversation (${preset.hex})`,
				title: preset.label,
				tabIndex: checked ? 0 : -1,
				className: "bcc-swatch",
				onClick: () => {
					deps.store.setConversation(editMode, preset.hex);
					setPickerTarget(null);
				},
				onKeyDown: (event) => handleSwatchRadioKeyDown(event, idx, convPresets.length + 1, convSwatchesRef, (nextIdx) => {
					if (nextIdx < convPresets.length) deps.store.setConversation(editMode, convPresets[nextIdx].hex);
				})
			}, /* @__PURE__ */ React.createElement("span", {
				className: "bcc-swatch-inner",
				style: { backgroundColor: swatchFill }
			}));
		}), /* @__PURE__ */ React.createElement("button", {
			ref: (el) => {
				convSwatchesRef.current[convPresets.length] = el;
			},
			type: "button",
			role: "radio",
			"aria-checked": convIsCustom,
			"aria-label": convIsCustom && palette.conversation ? `Custom conversation color ${palette.conversation}, open color picker` : "Choose custom conversation color",
			title: convIsCustom && palette.conversation ? `Custom (${palette.conversation})` : "Choose any conversation color",
			tabIndex: convIsCustom ? 0 : -1,
			className: convIsCustom ? "bcc-swatch" : "bcc-swatch bcc-swatch-plus",
			onClick: (event) => openPicker({ kind: "conversation" }, event.currentTarget),
			onKeyDown: (event) => handleSwatchRadioKeyDown(event, convPresets.length, convPresets.length + 1, convSwatchesRef, (nextIdx) => {
				if (nextIdx < convPresets.length) deps.store.setConversation(editMode, convPresets[nextIdx].hex);
			})
		}, convIsCustom && palette.conversation ? /* @__PURE__ */ React.createElement("span", {
			className: "bcc-swatch-inner",
			style: { backgroundColor: palette.conversation }
		}) : /* @__PURE__ */ React.createElement("span", { "aria-hidden": "true" }, "+")))), /* @__PURE__ */ React.createElement("div", { className: "bcc-section" }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("h3", { className: "bcc-section-label" }, "Accent"), /* @__PURE__ */ React.createElement("p", { className: "bcc-section-hint" }, "Your messages, Send and selected rows.")), /* @__PURE__ */ React.createElement("div", {
			className: "bcc-swatch-row",
			role: "radiogroup",
			"aria-label": `${editMode === "dark" ? "Dark" : "Light"} accent color`
		}, accentPresets.map((preset, idx) => {
			const checked = activeAccentIndex === idx;
			const tabActive = activeAccentIndex === -1 ? idx === 0 : checked;
			return /* @__PURE__ */ React.createElement("button", {
				key: preset.id,
				ref: (el) => {
					accentSwatchesRef.current[idx] = el;
				},
				type: "button",
				role: "radio",
				"aria-checked": checked,
				"aria-label": `${preset.label} accent (${preset.previewHex})`,
				title: preset.label,
				tabIndex: tabActive ? 0 : -1,
				className: "bcc-swatch",
				onClick: () => {
					deps.store.setAccent(editMode, preset.hex);
					setPickerTarget(null);
				},
				onKeyDown: (event) => handleSwatchRadioKeyDown(event, idx, accentPresets.length + 1, accentSwatchesRef, (nextIdx) => {
					if (nextIdx < accentPresets.length) deps.store.setAccent(editMode, accentPresets[nextIdx].hex);
				})
			}, /* @__PURE__ */ React.createElement("span", {
				className: "bcc-swatch-inner",
				style: { backgroundColor: preset.previewHex }
			}));
		}), /* @__PURE__ */ React.createElement("button", {
			ref: (el) => {
				accentSwatchesRef.current[accentPresets.length] = el;
			},
			type: "button",
			role: "radio",
			"aria-checked": accentIsCustom,
			"aria-label": accentIsCustom && palette.accent ? `Custom accent color ${palette.accent}, open color picker` : "Choose custom accent color",
			title: accentIsCustom && palette.accent ? `Custom (${palette.accent})` : "Choose any accent color",
			tabIndex: accentIsCustom ? 0 : -1,
			className: accentIsCustom ? "bcc-swatch" : "bcc-swatch bcc-swatch-plus",
			onClick: (event) => openPicker({ kind: "accent" }, event.currentTarget),
			onKeyDown: (event) => handleSwatchRadioKeyDown(event, accentPresets.length, accentPresets.length + 1, accentSwatchesRef, (nextIdx) => {
				if (nextIdx < accentPresets.length) deps.store.setAccent(editMode, accentPresets[nextIdx].hex);
			})
		}, accentIsCustom && palette.accent ? /* @__PURE__ */ React.createElement("span", {
			className: "bcc-swatch-inner",
			style: { backgroundColor: palette.accent }
		}) : /* @__PURE__ */ React.createElement("span", { "aria-hidden": "true" }, "+"))), resolved.accentWarning && /* @__PURE__ */ React.createElement("div", {
			className: "bcc-warning-banner",
			role: "status"
		}, /* @__PURE__ */ React.createElement("span", null, resolved.accentWarning.fixMode === "highlights" ? "One accent can’t stay readable on both backgrounds" : resolved.hasCustomConversation && resolved.accentWarning.surfaceHex !== resolved.bgApp ? "Hard to see on this conversation" : "Hard to see on this background", " ", "(", formatContrast(resolved.accentWarning.ratio), ")."), /* @__PURE__ */ React.createElement("button", {
			type: "button",
			className: "bcc-fix-btn",
			onClick: () => {
				const warning = resolved.accentWarning;
				deps.store.applyAccentFix(editMode, warning);
				if (warning.fixMode === "highlights") {
					setHighlightsOpen(true);
					const labels = warning.affectedKeys.map((k) => HIGHLIGHTS.find((h) => h.key === k)?.label.toLowerCase()).filter(Boolean).join(", ");
					setStatus({
						text: `Adjusted ${labels} for clearer contrast while keeping your other colors.`,
						isError: false
					});
				} else setStatus({
					text: `Updated accent to ${warning.suggestedHex} for clearer contrast.`,
					isError: false
				});
				accentSwatchesRef.current[accentPresets.length]?.focus();
			}
		}, resolved.accentWarning.fixMode === "highlights" ? "Adjust affected highlights" : "Use a clearer shade"))), /* @__PURE__ */ React.createElement("div", { className: "bcc-section" }, /* @__PURE__ */ React.createElement("div", { className: "bcc-section-head" }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("h3", { className: "bcc-section-label" }, "Highlights"), /* @__PURE__ */ React.createElement("p", { className: "bcc-section-hint" }, highlightsOpen ? "Numbers match the preview." : "Give any of five places its own color.")), !highlightsOpen ? /* @__PURE__ */ React.createElement("button", {
			type: "button",
			className: "bcc-pill-btn",
			"aria-expanded": false,
			onClick: () => setHighlightsOpen(true)
		}, "Set each one") : /* @__PURE__ */ React.createElement("button", {
			type: "button",
			className: "bcc-pill-btn",
			"aria-expanded": true,
			onClick: () => {
				if (modeHasHighlights) {
					deps.store.resetHighlightsToAccent(editMode);
					setStatus({
						text: "All five highlights now follow the accent.",
						isError: false
					});
				} else setHighlightsOpen(false);
			}
		}, "Use the accent for all")), highlightsOpen && /* @__PURE__ */ React.createElement("div", { className: "bcc-highlights-list" }, HIGHLIGHTS.map((def) => {
			const customHex = palette.highlights[def.key];
			const effectiveHex = customHex ?? (def.key === "links" ? resolved.conversationLinkColor : resolved.accentHex);
			const warning = resolved.warnings[def.key];
			const isConversationRole = def.key === "ownMessages" || def.key === "sendButton" || def.key === "links";
			return /* @__PURE__ */ React.createElement("div", {
				key: def.key,
				className: "bcc-highlight-item"
			}, /* @__PURE__ */ React.createElement("div", { className: "bcc-highlight-row" }, /* @__PURE__ */ React.createElement("span", { className: "bcc-highlight-name" }, /* @__PURE__ */ React.createElement("span", {
				className: "bcc-num-badge",
				"aria-hidden": "true"
			}, def.number), /* @__PURE__ */ React.createElement("span", null, def.label)), /* @__PURE__ */ React.createElement("button", {
				ref: (el) => {
					highlightButtonsRef.current[def.key] = el;
				},
				type: "button",
				className: "bcc-row-picker-btn",
				"aria-label": `${def.label}: ${customHex ?? "Accent"}, choose color`,
				"aria-haspopup": "dialog",
				onClick: (event) => openPicker({
					kind: "highlight",
					key: def.key
				}, event.currentTarget)
			}, /* @__PURE__ */ React.createElement("span", { className: "bcc-row-picker-left" }, /* @__PURE__ */ React.createElement("span", {
				className: "bcc-row-dot",
				style: { backgroundColor: effectiveHex },
				"aria-hidden": "true"
			}), /* @__PURE__ */ React.createElement("span", null, customHex ?? "Accent")), /* @__PURE__ */ React.createElement("span", { "aria-hidden": "true" }, "⌄"))), warning && /* @__PURE__ */ React.createElement("div", {
				className: "bcc-warning-banner",
				role: "status"
			}, /* @__PURE__ */ React.createElement("span", null, resolved.hasCustomConversation && isConversationRole ? "Hard to see on this conversation" : "Hard to see on this background", " ", "(", formatContrast(warning.ratio), ")."), /* @__PURE__ */ React.createElement("button", {
				type: "button",
				className: "bcc-fix-btn",
				onClick: () => {
					deps.store.setHighlight(editMode, def.key, warning.suggestedHex, true);
					setStatus({
						text: `Updated ${def.label.toLowerCase()} to ${warning.suggestedHex} for clearer contrast.`,
						isError: false
					});
					highlightButtonsRef.current[def.key]?.focus();
				}
			}, "Use a clearer shade")));
		}))), /* @__PURE__ */ React.createElement("div", { className: "bcc-footer" }, /* @__PURE__ */ React.createElement("div", { className: "bcc-footer-left" }, /* @__PURE__ */ React.createElement("button", {
			type: "button",
			className: "bcc-text-btn",
			onClick: () => void handleCopy()
		}, "Copy colors"), /* @__PURE__ */ React.createElement("button", {
			type: "button",
			className: "bcc-text-btn",
			onClick: () => void handlePasteClick()
		}, "Paste colors")), /* @__PURE__ */ React.createElement("button", {
			type: "button",
			className: "bcc-text-btn",
			disabled: !anyCustom,
			title: "Shortcut: Cmd/Ctrl+Shift+0",
			onClick: handleReset
		}, "Reset to Buzz colors")), pasteOpen && /* @__PURE__ */ React.createElement("div", { className: "bcc-paste-box" }, /* @__PURE__ */ React.createElement("label", {
			className: "bcc-section-hint",
			htmlFor: "bcc-paste-field"
		}, "Paste copied Buzz colors below:"), /* @__PURE__ */ React.createElement("div", { className: "bcc-paste-row" }, /* @__PURE__ */ React.createElement("input", {
			id: "bcc-paste-field",
			ref: pasteInputRef,
			type: "text",
			className: "bcc-paste-input",
			value: pasteDraft,
			placeholder: "{\"buzzColors\":1,\"light\":{...},\"dark\":{...}}",
			onChange: (event) => setPasteDraft(event.target.value),
			onKeyDown: (event) => {
				if (event.key === "Enter") {
					event.preventDefault();
					applyPastedText(pasteDraft);
				} else if (event.key === "Escape") setPasteOpen(false);
			}
		}), /* @__PURE__ */ React.createElement("button", {
			type: "button",
			className: "bcc-pill-btn",
			onClick: () => applyPastedText(pasteDraft)
		}, "Apply"), /* @__PURE__ */ React.createElement("button", {
			type: "button",
			className: "bcc-text-btn",
			onClick: () => {
				setPasteOpen(false);
				setPasteDraft("");
			}
		}, "Cancel"))), status && /* @__PURE__ */ React.createElement("div", { className: "bcc-status-row" }, /* @__PURE__ */ React.createElement("p", {
			className: `bcc-status-msg${status.isError ? " bcc-status-error" : ""}`,
			role: status.isError ? "alert" : "status",
			"aria-live": "polite"
		}, status.text), status.undoConfig && /* @__PURE__ */ React.createElement("button", {
			type: "button",
			className: "bcc-undo-btn",
			onClick: () => {
				const prev = status.undoConfig;
				if (prev) {
					deps.store.replaceAll(prev);
					setStatus({
						text: "Restored your previous colors.",
						isError: false
					});
				}
			}
		}, "Undo"))), /* @__PURE__ */ React.createElement(Preview, {
			mode: editMode,
			resolved,
			showNumbers: highlightsOpen
		})), pickerTarget && /* @__PURE__ */ React.createElement(PickerPopover, {
			label: pickerLabel,
			value: pickerValue,
			anchorEl: pickerAnchor,
			recent: config.recent,
			surfaceForWarning: pickerSurfaceForWarning,
			canFollowAccent: pickerCanFollowAccent,
			onFollowAccent: pickerOnFollowAccent,
			onChange: pickerOnChange,
			onCommitRecent: (hex) => deps.store.recordRecent(hex),
			onClose: closePicker
		}));
	};
}
// src/stylesheet.ts
var THEME_STYLE_ID = "buzz-custom-colors-theme";
var UI_STYLE_ID = "buzz-custom-colors-ui";
function modeSelectors(mode) {
	return [
		`html:root[data-color-mode="${mode}"]`,
		`html:root[data-color-mode="${mode}"][data-accent]`,
		`html:root[data-color-mode="${mode}"][data-color-level]`,
		`html:root[data-color-mode="${mode}"][data-color-level][data-accent]`
	].join(",\n");
}
function levelSelectors(mode, level) {
	return [`html:root[data-color-mode="${mode}"][data-color-level="${level}"]`, `html:root[data-color-mode="${mode}"][data-color-level="${level}"][data-accent]`].join(",\n");
}
function conversationSurfaceSelectors(mode, level) {
	const prefix = level ? `html:root[data-color-mode="${mode}"][data-color-level="${level}"]` : `html:root[data-color-mode="${mode}"]`;
	return [
		`${prefix} div:has(> [data-channel-history])`,
		`${prefix} [data-reading-surface][aria-label="Thread"]`,
		`${prefix} [data-reading-surface]:has([data-thread-history-frame], [data-message-scroller])`,
		`${prefix} [data-channel-timeline]`,
		`${prefix} [data-thread-history-frame]`,
		`${prefix} [data-message-scroller]`
	].join(",\n");
}
function conversationBackdropSelectors(mode) {
	const prefix = `html:root[data-color-mode="${mode}"]`;
	return [
		`${prefix} div:has(> [data-channel-history])`,
		`${prefix} [data-reading-surface][aria-label="Thread"]`,
		`${prefix} [data-reading-surface]:has([data-thread-history-frame], [data-message-scroller])`,
		`${prefix} [data-channel-timeline]:not([data-channel-history] *, [data-reading-surface] *)`,
		`${prefix} [data-thread-history-frame]:not([data-channel-history] *, [data-reading-surface] *)`,
		`${prefix} [data-message-scroller]:not([data-channel-history] *, [data-reading-surface] *)`
	].join(",\n");
}
function conversationComposerSelectors(mode) {
	const prefix = `html:root[data-color-mode="${mode}"]`;
	return [
		`${prefix} div:has(> [data-channel-history]) [data-composer-surface]`,
		`${prefix} [data-reading-surface][aria-label="Thread"] [data-composer-surface]`,
		`${prefix} [data-reading-surface]:has([data-thread-history-frame], [data-message-scroller]) [data-composer-surface]`
	].join(",\n");
}
function conversationThreadHeaderSelectors(mode) {
	const prefix = `html:root[data-color-mode="${mode}"]`;
	return [`${prefix} [data-reading-surface][aria-label="Thread"] > :is(header, .panel-header)`, `${prefix} [data-reading-surface]:has([data-thread-history-frame], [data-message-scroller]) > :is(header, .panel-header)`].join(",\n");
}
function buildModeCss(mode, palette, hostAccentHex) {
	if (!isModeCustomized(palette)) return "";
	const vars = [];
	const extraRules = [];
	const stock = BUZZ_STOCK[mode];
	const ladder = palette.background ? generateBackgroundLadder(palette.background, mode) : null;
	if (ladder) {
		vars.push(`--bg-app: ${ladder.bgApp};`, `--surface-base: ${ladder.surfaceBase};`, `--surface-panel: ${ladder.surfacePanel};`, `--bg-panel: ${ladder.surfacePanel};`, `--surface-composer: ${ladder.surfaceComposer};`, `--surface-popover: ${ladder.surfacePopover};`, `--bg-float: ${ladder.surfacePopover};`, `--surface-inset: ${ladder.surfaceInset};`, `--surface-inset-subtle: ${ladder.surfaceInsetSubtle};`, `--surface-preview-paper: ${ladder.surfacePanel};`, `--surface-sheet-card: ${ladder.surfaceSheetCard};`, `--bg-chrome-selected: ${ladder.surfacePanel};`, `--surface-message: ${ladder.surfaceMessage};`, `--surface-message-hover: ${ladder.surfaceMessageHover};`, `--surface-message-raised: ${ladder.surfaceMessageRaised};`, `--surface-message-raised-hover: ${ladder.surfaceMessageRaisedHover};`, `--surface-search-match: ${ladder.surfaceSearchMatch};`, `--surface-inverse: ${ladder.textStandard};`, `--affordance-prominent: ${ladder.textStandard};`, `--border-standard: ${ladder.borderStandard};`, `--border-primary: ${ladder.borderStandard};`, `--border-message-thread: ${ladder.borderMessageThread};`, `--border-prominent: ${ladder.borderProminent};`, `--border-focus: ${ladder.borderFocus};`, `--affordance-subtle: ${ladder.affordanceSubtle};`, `--affordance-subtle-hover: ${ladder.affordanceSubtleHover};`, `--affordance-subtle-pressed: ${ladder.affordanceSubtlePressed};`, `--affordance-navigation-quiet: ${ladder.affordanceNavigationQuiet};`, `--affordance-row-hover: ${ladder.affordanceRowHover};`, `--affordance-panel-hover: ${ladder.affordanceSubtle};`, `--affordance-floating-hover: ${ladder.affordanceSubtleHover};`, `--affordance-popover-selected: ${ladder.affordanceSelected};`, `--affordance-floating-control: ${ladder.affordanceFloatingControl};`, `--affordance-floating-control-hover: ${ladder.affordanceFloatingControlHover};`, `--affordance-floating-control-pressed: ${ladder.affordanceFloatingControlPressed};`, `--affordance-chrome: ${ladder.affordanceChrome};`, `--affordance-chrome-hover: ${ladder.affordanceChromeHover};`, `--affordance-selected: ${ladder.affordanceSelected};`, `--text-standard: ${ladder.textStandard};`, `--text-primary: ${ladder.textStandard};`, `--text-accent: ${ladder.textStandard};`, `--text-subtle: ${ladder.textSubtle};`, `--text-secondary: ${ladder.textSubtle};`, `--text-metadata: ${ladder.textMetadata};`, `--text-tertiary: ${ladder.textMetadata};`, `--text-quiet-control: ${ladder.textQuietControl};`, `--text-unavailable: ${ladder.textUnavailable};`, `--text-disabled: ${ladder.textDisabled};`, `--text-danger: ${ladder.textDanger};`, `--text-call-leave: ${ladder.textCallLeave};`, `--text-warning: ${ladder.textWarning};`, `--text-success: ${ladder.textSuccess};`, `--text-search-match: ${ladder.textSearchMatch};`, `--text-categorical-purple: ${ladder.textCategoricalPurple};`, `--text-categorical-blue: ${ladder.textCategoricalBlue};`, `--text-categorical-green: ${ladder.textCategoricalGreen};`, `--text-categorical-amber: ${ladder.textCategoricalAmber};`, `--text-navigation: ${ladder.textNavigation};`, `--text-navigation-unread: ${ladder.textNavigationUnread};`, `--text-row: ${ladder.textNavigation};`, `--text-row-subtle: ${ladder.textSubtle};`, `--text-row-metadata: ${ladder.textMetadata};`, `--text-row-selected-detail: ${ladder.textStandard};`, `--text-control-selected: ${ladder.textStandard};`, `--text-chrome-subtle: ${ladder.textSubtle};`, `--text-mention: ${ladder.textStandard};`, `--text-inverse: ${ladder.textInverse};`, `--text-on-prominent: ${ladder.textInverse};`, `--icon-subtle: ${ladder.textSubtle};`, `--texture-dots-color: ${ladder.textureDotsColor};`);
		if (mode === "dark") extraRules.push(`html:root[data-color-mode="dark"] [data-composer-surface] {\n  --affordance-subtle: ${ladder.affordanceFloatingControl};\n  --affordance-subtle-hover: ${ladder.affordanceFloatingControlHover};\n  --affordance-subtle-pressed: ${ladder.affordanceFloatingControlPressed};\n}`);
	}
	const refBgApp = ladder ? ladder.bgApp : stock.bgApp;
	const refPanel = ladder ? ladder.surfacePanel : stock.surfacePanel;
	const linkSurfaces = [
		refBgApp,
		refPanel,
		ladder ? ladder.surfaceMessage : stock.surfaceMessage,
		ladder ? ladder.surfaceComposer : stock.surfaceComposer
	];
	const accentRamp = palette.accent ? generateAccentRamp(palette.accent, mode, refPanel) : null;
	if (accentRamp) {
		for (let i = 0; i < 12; i++) vars.push(`--accent-${i + 1}: ${accentRamp.steps[i]};`);
		const overlayBase = accentRamp.usesDarkInk ? "rgb(0 0 0 / 10%)" : "rgb(255 255 255 / 16%)";
		const overlayHover = accentRamp.usesDarkInk ? "rgb(0 0 0 / 16%)" : "rgb(255 255 255 / 22%)";
		const overlaySoft = accentRamp.usesDarkInk ? "rgb(0 0 0 / 6%)" : "rgb(255 255 255 / 10%)";
		const overlayQuiet = accentRamp.usesDarkInk ? "rgb(0 0 0 / 4%)" : "rgb(255 255 255 / 8%)";
		const safeLink = deriveReadableLinkColor(accentRamp.steps[8], linkSurfaces, 4.55);
		vars.push(`--accent-contrast: ${accentRamp.contrast};`, `--accent-ink: ${accentRamp.ink};`, `--accent-pressed: ${accentRamp.pressed};`, `--accent-link: ${safeLink};`, `--accent-link-hover: ${accentRamp.linkHover};`, `--accent-overlay: ${overlayBase};`, `--accent-overlay-hover: ${overlayHover};`, `--accent-overlay-soft: ${overlaySoft};`, `--accent-overlay-quiet: ${overlayQuiet};`, `--accent-overlay-highlight: ${overlayBase};`, `--surface-message-highlight: ${accentRamp.steps[2]};`, `--surface-sidebar-selected: ${accentRamp.steps[8]};`, `--text-sidebar-selected: ${accentRamp.contrast};`, `--affordance-sidebar-hover: ${mode === "dark" ? accentRamp.steps[2] : accentRamp.steps[1]};`, `--text-sidebar-hover: ${accentRamp.steps[11]};`, `--affordance-accent-prominent: ${accentRamp.steps[8]};`, `--affordance-accent-prominent-hover: ${accentRamp.steps[9]};`, `--affordance-accent-prominent-pressed: ${accentRamp.pressed};`, `--text-on-accent: ${accentRamp.contrast};`, `--text-link: ${safeLink};`, `--text-message-link: ${safeLink};`, `--text-unread-divider: ${safeLink};`, `--border-unread-divider: ${accentRamp.steps[7]};`, `--surface-corner-count: ${accentRamp.steps[8]};`, `--text-corner-count: ${accentRamp.contrast};`, `--text-dock-count: ${safeLink};`);
		const touchOwnSurface = accentRamp.steps[3];
		const touchOwnInk = bestInk(touchOwnSurface);
		const touchOwnLink = deriveReadableLinkColor(accentRamp.steps[8], [touchOwnSurface], 4.55);
		const touchOwnMeta = deriveReadableInk([touchOwnSurface], touchOwnInk, .25, 4.55);
		extraRules.push(`${levelSelectors(mode, "touch")} {\n  --surface-message-own: ${touchOwnSurface};\n  --text-message-own: ${touchOwnInk};\n  --text-message-link-own: ${touchOwnLink};\n  --text-metadata-own: ${touchOwnMeta};\n  --icon-subtle-own: ${touchOwnMeta};\n  --text-mention-own: ${touchOwnInk};\n  --affordance-reaction-self: ${accentRamp.steps[8]};\n  --text-reaction-self: ${accentRamp.ink};\n}`, `${levelSelectors(mode, "high")} {\n  --surface-message-own: ${accentRamp.steps[8]};\n  --text-message-own: ${accentRamp.ink};\n  --text-message-link-own: ${accentRamp.ink};\n  --text-mention-own: ${accentRamp.ink};\n  --icon-subtle-own: ${accentRamp.ink};\n  --text-metadata-own: ${accentRamp.ink};\n  --icon-success-own: ${accentRamp.ink};\n  --icon-categorical-purple-own: ${accentRamp.ink};\n  --surface-text-selection-own: ${accentRamp.ink};\n  --text-on-selection-own: ${accentRamp.steps[8]};\n}`);
	} else if (ladder) {
		const safeLink = deriveReadableLinkColor(hostAccentHex ?? stock.defaultAccent, linkSurfaces, 4.55);
		vars.push(`--accent-link: ${safeLink};`, `--text-link: ${safeLink};`, `--text-message-link: ${safeLink};`, `--text-unread-divider: ${safeLink};`, `--text-dock-count: ${safeLink};`);
		extraRules.push(`${levelSelectors(mode, "touch")} {\n  --text-metadata-own: var(--accent-11);\n  --icon-subtle-own: var(--accent-11);\n  --text-mention-own: var(--accent-12);\n  --text-message-link-own: var(--accent-12);\n}`);
	}
	const { selectedRow, ownMessages, sendButton, links, unreadBadges } = palette.highlights;
	if (selectedRow) {
		const ramp = generateAccentRamp(selectedRow, mode, refPanel);
		const ink = bestInk(selectedRow);
		vars.push(`--surface-sidebar-selected: ${selectedRow};`, `--text-sidebar-selected: ${ink};`, `--surface-navigation-selected: ${selectedRow};`, `--text-navigation-selected: ${ink};`, `--affordance-navigation-selected: ${selectedRow};`, `--text-row-selected: ${ink};`, `--text-row-selected-subtle: ${ink};`, `--text-row-selected-metadata: ${ink};`, `--text-row-selected-detail: ${ink};`, `--affordance-sidebar-hover: ${mode === "dark" ? ramp.steps[2] : ramp.steps[1]};`, `--text-sidebar-hover: ${bestInk(mode === "dark" ? ramp.steps[2] : ramp.steps[1])};`);
	}
	if (ownMessages) {
		const ink = bestInk(ownMessages);
		const hover = mixHex(ownMessages, mode === "dark" ? "#FFFFFF" : "#000000", .06);
		const ownVars = [
			`  --surface-message-own: ${ownMessages};`,
			`  --surface-message-own-hover: ${hover};`,
			`  --text-message-own: ${ink};`,
			`  --text-message-link-own: ${ink};`,
			`  --text-mention-own: ${ink};`,
			`  --icon-subtle-own: ${ink};`,
			`  --text-metadata-own: ${ink};`,
			`  --icon-success-own: ${ink};`,
			`  --icon-categorical-purple-own: ${ink};`,
			`  --surface-text-selection-own: ${ink};`,
			`  --text-on-selection-own: ${ownMessages};`,
			`  --affordance-reaction-self: ${ownMessages};`,
			`  --text-reaction-self: ${ink};`
		].join("\n");
		extraRules.push(`${modeSelectors(mode)},\n${levelSelectors(mode, "touch")},\n${levelSelectors(mode, "high")} {\n${ownVars}\n}`);
	}
	if (sendButton) {
		const ramp = generateAccentRamp(sendButton, mode, refPanel);
		const ink = bestInk(sendButton);
		vars.push(`--affordance-accent-prominent: ${sendButton};`, `--affordance-accent-prominent-hover: ${ramp.steps[9]};`, `--affordance-accent-prominent-pressed: ${ramp.pressed};`, `--text-on-accent: ${ink};`);
	}
	if (links) {
		const ramp = generateAccentRamp(links, mode, refPanel);
		const ink = bestInk(links);
		const rootLink = palette.conversation && (contrastRatio(links, refBgApp) < 4.5 || contrastRatio(links, refPanel) < 4.5) ? deriveReadableLinkColor(links, [refBgApp, refPanel], 4.55) : links;
		vars.push(`--text-message-link: ${rootLink};`, `--text-link: ${rootLink};`, `--accent-link: ${rootLink};`, `--accent-link-hover: ${ramp.linkHover};`, `--affordance-link-hover: ${ramp.linkHover};`, `--affordance-mention-self: ${links};`, `--affordance-mention-self-hover: ${ramp.steps[9]};`, `--text-mention-self: ${ink};`);
	}
	if (unreadBadges) {
		const ramp = generateAccentRamp(unreadBadges, mode, refPanel);
		const ink = bestInk(unreadBadges);
		vars.push(`--surface-corner-count: ${unreadBadges};`, `--text-corner-count: ${ink};`, `--text-unread-divider: ${unreadBadges};`, `--border-unread-divider: ${ramp.steps[7]};`, `--text-dock-count: ${unreadBadges};`);
		extraRules.push(`html:root[data-color-mode="${mode}"] [data-tile-unread-dot],\nhtml:root[data-color-mode="${mode}"] [data-channel-needs-you] {\n  --affordance-accent-prominent: ${unreadBadges};\n  --surface-corner-count: ${unreadBadges};\n  --text-corner-count: ${ink};\n}`);
	}
	if (palette.conversation) {
		const effectiveAccentHex = palette.accent ?? hostAccentHex ?? stock.defaultAccent;
		const convLadder = generateConversationLadder(palette.conversation, mode, effectiveAccentHex);
		const convLinkSurfaces = [
			convLadder.surfacePanel,
			convLadder.surfaceMessage,
			convLadder.surfaceMessageHover,
			convLadder.surfaceMessageRaised,
			convLadder.surfaceComposer,
			convLadder.affordanceSubtle,
			convLadder.affordanceSubtleHover,
			convLadder.affordanceSelected,
			convLadder.affordanceFloatingControl,
			convLadder.affordanceFloatingControlHover,
			convLadder.surfaceMessageHighlight,
			convLadder.affordanceMessageHighlight
		];
		const convLink = links ? links : deriveReadableLinkColor(effectiveAccentHex, convLinkSurfaces, 4.55);
		const convUnreadDivider = unreadBadges ? deriveReadableLinkColor(unreadBadges, [convLadder.surfacePanel, convLadder.surfaceMessage], 4.55) : deriveReadableLinkColor(effectiveAccentHex, [convLadder.surfacePanel, convLadder.surfaceMessage], 4.55);
		const convBorderUnread = mixHex(convUnreadDivider, convLadder.surfacePanel, .22);
		const chromePanel = ladder ? ladder.surfacePanel : stock.surfacePanel;
		const chromeBase = ladder ? ladder.surfaceBase : stock.bgApp;
		const chromeText = ladder ? ladder.textStandard : stock.textStandard;
		const chromeSubtle = ladder ? ladder.textSubtle : stock.textSubtle;
		const chromeMetadata = ladder ? ladder.textMetadata : mode === "dark" ? "#A4A4A4" : "#5F5F5F";
		const chromeQuiet = ladder ? ladder.textQuietControl : "#808080";
		const chromeDisabled = ladder ? ladder.textDisabled : mode === "dark" ? "#737373" : "#959595";
		const chromeBorder = ladder ? ladder.borderStandard : stock.borderStandard;
		const chromeBorderProminent = ladder ? ladder.borderProminent : mode === "dark" ? "#525252" : "#CCCCCC";
		const chromeBorderFocus = ladder ? ladder.borderFocus : stock.textStandard;
		const chromeAffSubtle = ladder ? ladder.affordanceSubtle : mode === "dark" ? "#262626" : "#F3F3F4";
		const chromeAffHover = ladder ? ladder.affordanceSubtleHover : mode === "dark" ? "#2E2E2E" : "#EBEBEC";
		const chromeAffPressed = ladder ? ladder.affordanceSubtlePressed : mode === "dark" ? "#383838" : "#DFDFE2";
		const chromeAffChrome = ladder ? ladder.affordanceChrome : mode === "dark" ? "#262626" : "#EBEBEC";
		const chromeAffChromeHover = ladder ? ladder.affordanceChromeHover : mode === "dark" ? "#2E2E2E" : "#E2E2E4";
		const chromeAffSelected = ladder ? ladder.affordanceSelected : mode === "dark" ? "#333333" : "#E5E5E7";
		const chromeLink = links ? contrastRatio(links, refBgApp) < 4.5 || contrastRatio(links, refPanel) < 4.5 ? deriveReadableLinkColor(links, [refBgApp, refPanel], 4.55) : links : deriveReadableLinkColor(effectiveAccentHex, linkSurfaces, 4.55);
		vars.push(`--bcc-chrome-surface-panel: var(--surface-panel, ${chromePanel});`, `--bcc-chrome-bg-panel: var(--bg-panel, ${chromePanel});`, `--bcc-chrome-surface-base: var(--surface-base, ${chromeBase});`, `--bcc-chrome-text-standard: var(--text-standard, ${chromeText});`, `--bcc-chrome-text-primary: var(--text-primary, ${chromeText});`, `--bcc-chrome-text-subtle: var(--text-subtle, ${chromeSubtle});`, `--bcc-chrome-text-secondary: var(--text-secondary, ${chromeSubtle});`, `--bcc-chrome-text-metadata: var(--text-metadata, ${chromeMetadata});`, `--bcc-chrome-text-tertiary: var(--text-tertiary, ${chromeMetadata});`, `--bcc-chrome-text-quiet-control: var(--text-quiet-control, ${chromeQuiet});`, `--bcc-chrome-text-chrome-subtle: var(--text-chrome-subtle, ${chromeSubtle});`, `--bcc-chrome-text-control-selected: var(--text-control-selected, ${chromeText});`, `--bcc-chrome-text-disabled: var(--text-disabled, ${chromeDisabled});`, `--bcc-chrome-text-unavailable: var(--text-unavailable, ${chromeDisabled});`, `--bcc-chrome-text-link: var(--text-link, ${chromeLink});`, `--bcc-chrome-icon-subtle: var(--icon-subtle, ${chromeSubtle});`, `--bcc-chrome-border-standard: var(--border-standard, ${chromeBorder});`, `--bcc-chrome-border-primary: var(--border-primary, ${chromeBorder});`, `--bcc-chrome-border-prominent: var(--border-prominent, ${chromeBorderProminent});`, `--bcc-chrome-border-focus: var(--border-focus, ${chromeBorderFocus});`, `--bcc-chrome-affordance-subtle: var(--affordance-subtle, ${chromeAffSubtle});`, `--bcc-chrome-affordance-subtle-hover: var(--affordance-subtle-hover, ${chromeAffHover});`, `--bcc-chrome-affordance-subtle-pressed: var(--affordance-subtle-pressed, ${chromeAffPressed});`, `--bcc-chrome-affordance-chrome: var(--affordance-chrome, ${chromeAffChrome});`, `--bcc-chrome-affordance-chrome-hover: var(--affordance-chrome-hover, ${chromeAffChromeHover});`, `--bcc-chrome-affordance-selected: var(--affordance-selected, ${chromeAffSelected});`, `--bcc-chrome-affordance-panel-hover: var(--affordance-panel-hover, ${chromeAffSubtle});`);
		const convVars = [
			`--surface-panel: ${convLadder.surfacePanel};`,
			`--bg-panel: ${convLadder.surfacePanel};`,
			`--surface-base: ${convLadder.surfacePanel};`,
			`--surface-composer: ${convLadder.surfaceComposer};`,
			`--surface-popover: ${convLadder.surfacePopover};`,
			`--bg-float: ${convLadder.surfacePopover};`,
			`--surface-inset: ${convLadder.surfaceInset};`,
			`--surface-inset-subtle: ${convLadder.surfaceInsetSubtle};`,
			`--surface-preview-paper: ${convLadder.surfacePanel};`,
			`--surface-sheet-card: ${convLadder.surfaceSheetCard};`,
			`--surface-message: ${convLadder.surfaceMessage};`,
			`--surface-message-hover: ${convLadder.surfaceMessageHover};`,
			`--surface-message-raised: ${convLadder.surfaceMessageRaised};`,
			`--surface-message-raised-hover: ${convLadder.surfaceMessageRaisedHover};`,
			`--surface-message-highlight: ${convLadder.surfaceMessageHighlight};`,
			`--surface-search-match: ${convLadder.surfaceSearchMatch};`,
			`--surface-find-match: ${convLadder.surfaceFindMatch};`,
			`--surface-find-match-active: ${convLadder.surfaceFindMatchActive};`,
			`--surface-text-selection: ${convLadder.surfaceTextSelection};`,
			`--surface-inverse: ${convLadder.textStandard};`,
			`--affordance-prominent: ${convLadder.textStandard};`,
			`--border-standard: ${convLadder.borderStandard};`,
			`--border-primary: ${convLadder.borderStandard};`,
			`--border-message-thread: ${convLadder.borderMessageThread};`,
			`--border-prominent: ${convLadder.borderProminent};`,
			`--border-focus: ${convLadder.borderFocus};`,
			`--border-unread-divider: ${convBorderUnread};`,
			`--affordance-subtle: ${convLadder.affordanceSubtle};`,
			`--affordance-subtle-hover: ${convLadder.affordanceSubtleHover};`,
			`--affordance-subtle-pressed: ${convLadder.affordanceSubtlePressed};`,
			`--affordance-row-hover: ${convLadder.affordanceSubtle};`,
			`--affordance-panel-hover: ${convLadder.affordanceSubtle};`,
			`--affordance-floating-hover: ${convLadder.affordanceSubtleHover};`,
			`--affordance-popover-selected: ${convLadder.affordanceSelected};`,
			`--affordance-selected: ${convLadder.affordanceSelected};`,
			`--affordance-reaction: ${convLadder.affordanceReaction};`,
			`--affordance-agent-preview: ${convLadder.affordanceReaction};`,
			`--affordance-reaction-self-own: ${convLadder.surfaceMessage};`,
			`--affordance-mention: ${convLadder.affordanceMention};`,
			`--affordance-mention-hover: ${convLadder.affordanceMentionHover};`,
			`--affordance-message-highlight: ${convLadder.affordanceMessageHighlight};`,
			`--affordance-chrome: ${convLadder.affordanceChrome};`,
			`--affordance-chrome-hover: ${convLadder.affordanceChromeHover};`,
			`--affordance-floating-control: ${convLadder.affordanceFloatingControl};`,
			`--affordance-floating-control-hover: ${convLadder.affordanceFloatingControlHover};`,
			`--affordance-floating-control-pressed: ${convLadder.affordanceFloatingControlPressed};`,
			`--text-standard: ${convLadder.textStandard};`,
			`--text-primary: ${convLadder.textStandard};`,
			`--text-accent: ${convLadder.textStandard};`,
			`--text-subtle: ${convLadder.textSubtle};`,
			`--text-secondary: ${convLadder.textSubtle};`,
			`--text-metadata: ${convLadder.textMetadata};`,
			`--text-tertiary: ${convLadder.textMetadata};`,
			`--text-quiet-control: ${convLadder.textQuietControl};`,
			`--text-unavailable: ${convLadder.textUnavailable};`,
			`--text-disabled: ${convLadder.textDisabled};`,
			`--text-danger: ${convLadder.textDanger};`,
			`--text-call-leave: ${convLadder.textCallLeave};`,
			`--text-warning: ${convLadder.textWarning};`,
			`--text-success: ${convLadder.textSuccess};`,
			`--text-search-match: ${convLadder.textSearchMatch};`,
			`--text-on-find-match: ${convLadder.textOnFindMatch};`,
			`--text-on-selection: ${convLadder.textOnSelection};`,
			`--text-categorical-purple: ${convLadder.textCategoricalPurple};`,
			`--text-categorical-blue: ${convLadder.textCategoricalBlue};`,
			`--text-categorical-green: ${convLadder.textCategoricalGreen};`,
			`--text-categorical-amber: ${convLadder.textCategoricalAmber};`,
			`--text-mention: ${convLadder.textStandard};`,
			`--text-reaction-self-own: ${convLadder.textStandard};`,
			`--text-control-selected: ${convLadder.textStandard};`,
			`--text-chrome-subtle: ${convLadder.textSubtle};`,
			`--text-inverse: ${convLadder.textInverse};`,
			`--text-on-prominent: ${convLadder.textInverse};`,
			`--text-link: ${convLink};`,
			`--text-message-link: ${convLink};`,
			`--accent-link: ${convLink};`,
			`--accent-link-hover: ${convLadder.affordanceSubtleHover};`,
			`--affordance-link-hover: ${convLadder.affordanceSubtleHover};`,
			`--text-unread-divider: ${convUnreadDivider};`,
			`--icon-subtle: ${convLadder.textSubtle};`,
			`--scrollbar-thumb: ${convLadder.scrollbarThumb};`,
			`--scrollbar-thumb-quiet: ${convLadder.scrollbarThumbQuiet};`,
			`color: ${convLadder.textStandard};`
		];
		extraRules.push(`${conversationSurfaceSelectors(mode)} {\n  ${convVars.join("\n  ")}\n}`, `${conversationBackdropSelectors(mode)} {\n  background-color: ${convLadder.surfacePanel};\n}`, `${conversationThreadHeaderSelectors(mode)} {\n  background-color: var(--bcc-chrome-surface-panel);\n  color: var(--bcc-chrome-text-standard);\n  --surface-panel: var(--bcc-chrome-surface-panel);\n  --bg-panel: var(--bcc-chrome-bg-panel);\n  --surface-base: var(--bcc-chrome-surface-base);\n  --text-standard: var(--bcc-chrome-text-standard);\n  --text-primary: var(--bcc-chrome-text-primary);\n  --text-accent: var(--bcc-chrome-text-standard);\n  --text-subtle: var(--bcc-chrome-text-subtle);\n  --text-secondary: var(--bcc-chrome-text-secondary);\n  --text-metadata: var(--bcc-chrome-text-metadata);\n  --text-tertiary: var(--bcc-chrome-text-tertiary);\n  --text-quiet-control: var(--bcc-chrome-text-quiet-control);\n  --text-chrome-subtle: var(--bcc-chrome-text-chrome-subtle);\n  --text-control-selected: var(--bcc-chrome-text-control-selected);\n  --text-disabled: var(--bcc-chrome-text-disabled);\n  --text-unavailable: var(--bcc-chrome-text-unavailable);\n  --text-link: var(--bcc-chrome-text-link);\n  --icon-subtle: var(--bcc-chrome-icon-subtle);\n  --border-standard: var(--bcc-chrome-border-standard);\n  --border-primary: var(--bcc-chrome-border-primary);\n  --border-prominent: var(--bcc-chrome-border-prominent);\n  --border-focus: var(--bcc-chrome-border-focus);\n  --affordance-subtle: var(--bcc-chrome-affordance-subtle);\n  --affordance-subtle-hover: var(--bcc-chrome-affordance-subtle-hover);\n  --affordance-subtle-pressed: var(--bcc-chrome-affordance-subtle-pressed);\n  --affordance-chrome: var(--bcc-chrome-affordance-chrome);\n  --affordance-chrome-hover: var(--bcc-chrome-affordance-chrome-hover);\n  --affordance-selected: var(--bcc-chrome-affordance-selected);\n  --affordance-panel-hover: var(--bcc-chrome-affordance-panel-hover);\n}`, `${conversationComposerSelectors(mode)} {\n  --affordance-subtle: ${convLadder.isDarkSurface ? convLadder.affordanceFloatingControl : convLadder.affordanceSubtle};\n  --affordance-subtle-hover: ${convLadder.isDarkSurface ? convLadder.affordanceFloatingControlHover : convLadder.affordanceSubtleHover};\n  --affordance-subtle-pressed: ${convLadder.isDarkSurface ? convLadder.affordanceFloatingControlPressed : convLadder.affordanceSubtlePressed};\n}`);
		if (!palette.accent && !ownMessages) extraRules.push(`${conversationSurfaceSelectors(mode, "touch")} {\n  --text-metadata-own: var(--accent-11);\n  --icon-subtle-own: var(--accent-11);\n  --text-mention-own: var(--accent-12);\n  --text-message-link-own: var(--accent-12);\n  --affordance-mention-own: var(--accent-overlay);\n  --affordance-mention-own-hover: var(--accent-overlay-hover);\n  --affordance-reaction-own: var(--accent-overlay);\n  --surface-text-selection-own: var(--accent-12);\n  --text-on-selection-own: var(--accent-4);\n}`);
	}
	const parts = [];
	if (vars.length > 0) parts.push(`${modeSelectors(mode)} {\n  ${vars.join("\n  ")}\n}`);
	parts.push(...extraRules);
	return parts.join("\n\n");
}
/** Builds the complete live CSS override string for Light + Dark modes. */
function buildThemeStylesheet(config, hostAccents) {
	return [buildModeCss("light", config.light, hostAccents?.light), buildModeCss("dark", config.dark, hostAccents?.dark)].filter(Boolean).join("\n\n");
}
/** Scoped CSS for the Custom Colors settings UI and color picker popover. */
var PLUGIN_UI_CSS = `
.bcc-root {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  color: var(--text-standard, #0f0f0f);
  font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif);
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
  container-type: inline-size;
}
.bcc-root *, .bcc-root *::before, .bcc-root *::after,
.bcc-popover, .bcc-popover * {
  box-sizing: border-box;
}
.bcc-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
.bcc-header-title-wrap {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.5rem 0.75rem;
  min-width: 0;
}
.bcc-title {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
  line-height: 1.3;
  color: var(--text-standard, #0f0f0f);
}
.bcc-subtitle {
  margin: 0;
  font-size: 0.875rem;
  color: var(--text-subtle, #525252);
}
.bcc-mode-switch {
  display: inline-flex;
  align-items: center;
  padding: 0.1875rem;
  border-radius: 9999px;
  background: var(--affordance-subtle, #f1f1f2);
  border: 1px solid var(--border-standard, #e8e8e8);
  gap: 0.125rem;
}
.bcc-mode-btn {
  min-height: max(2rem, 32px);
  min-width: max(3.75rem, 48px);
  padding: 0.25rem 0.875rem;
  border-radius: 9999px;
  border: none;
  background: transparent;
  color: var(--text-subtle, #525252);
  font: inherit;
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
}
.bcc-mode-btn[aria-checked="true"] {
  background: var(--surface-panel, #ffffff);
  color: var(--text-standard, #0f0f0f);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
}
.bcc-mode-btn:focus-visible,
.bcc-swatch:focus-visible,
.bcc-pill-btn:focus-visible,
.bcc-row-picker-btn:focus-visible,
.bcc-text-btn:focus-visible,
.bcc-fix-btn:focus-visible,
.bcc-undo-btn:focus-visible,
.bcc-icon-btn:focus-visible,
.bcc-hex-input:focus-visible,
.bcc-paste-input:focus-visible,
.bcc-shade-area:focus-visible,
.bcc-hue-track:focus-visible {
  outline: 2px solid var(--border-focus, #000000);
  outline-offset: 2px;
}
.bcc-card {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(15rem, 0.95fr);
  border: 1px solid var(--border-standard, #e8e8e8);
  border-radius: 1rem;
  background: var(--surface-panel, #ffffff);
  overflow: visible;
  min-width: 0;
}
@container (max-width: 40rem) {
  .bcc-card {
    grid-template-columns: minmax(0, 1fr);
  }
  .bcc-preview-col {
    order: -1;
    border-left: none !important;
    border-bottom: 1px solid var(--border-standard, #e8e8e8);
  }
}
@media (max-width: 720px) {
  .bcc-card {
    grid-template-columns: minmax(0, 1fr);
  }
  .bcc-preview-col {
    order: -1;
    border-left: none !important;
    border-bottom: 1px solid var(--border-standard, #e8e8e8);
  }
}
.bcc-controls-col {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.bcc-section {
  padding: 1.125rem 1.25rem;
  border-bottom: 1px solid var(--border-standard, #e8e8e8);
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
}
.bcc-section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 0.75rem;
}
.bcc-section-label {
  font-size: 0.9375rem;
  font-weight: 600;
  margin: 0;
  color: var(--text-standard, #0f0f0f);
}
.bcc-section-hint {
  font-size: 0.8125rem;
  margin: 0.125rem 0 0;
  color: var(--text-subtle, #525252);
}
.bcc-swatch-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.625rem;
}
.bcc-swatch {
  position: relative;
  width: 2.125rem;
  height: 2.125rem;
  min-width: 32px;
  min-height: 32px;
  padding: 0;
  border-radius: 9999px;
  border: 1px solid rgba(128, 128, 128, 0.35);
  background: transparent;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.bcc-swatch-inner {
  width: 100%;
  height: 100%;
  border-radius: 9999px;
  display: block;
}
.bcc-swatch[aria-checked="true"] {
  border: 2.5px solid var(--text-standard, #0f0f0f);
  padding: 2px;
}
.bcc-swatch-plus {
  border: 1.5px dashed var(--text-subtle, #525252);
  color: var(--text-standard, #0f0f0f);
  background: transparent;
  font-size: 1.25rem;
  line-height: 1;
}
.bcc-pill-btn {
  min-height: max(2.125rem, 32px);
  min-width: 32px;
  padding: 0.375rem 0.875rem;
  border-radius: 9999px;
  border: 1px solid var(--border-prominent, #b3b3b3);
  background: var(--surface-panel, #ffffff);
  color: var(--text-standard, #0f0f0f);
  font: inherit;
  font-size: 0.8125rem;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}
.bcc-pill-btn:hover {
  background: var(--affordance-subtle-hover, #f1f1f2);
}
.bcc-highlights-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin-top: 0.25rem;
}
.bcc-highlight-item {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.bcc-highlight-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 0.75rem;
  min-height: max(2.25rem, 32px);
}
.bcc-highlight-name {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--text-standard, #0f0f0f);
  min-width: 0;
}
.bcc-num-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.25rem;
  height: 1.25rem;
  border-radius: 9999px;
  background: #141414;
  color: #ffffff;
  font-size: 0.75rem;
  font-weight: 700;
  flex-shrink: 0;
  border: 1.5px solid #ffffff;
}
.bcc-row-picker-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: max(2.125rem, 32px);
  min-width: max(7.5rem, 96px);
  padding: 0.25rem 0.625rem;
  border-radius: 9999px;
  border: 1px solid var(--border-standard, #d4d4d4);
  background: var(--surface-panel, #ffffff);
  color: var(--text-standard, #0f0f0f);
  font: inherit;
  font-size: 0.8125rem;
  font-weight: 500;
  cursor: pointer;
  justify-content: space-between;
}
.bcc-row-picker-btn:hover {
  background: var(--affordance-subtle, #f5f5f6);
}
.bcc-row-picker-left {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}
.bcc-row-dot {
  width: 1.125rem;
  height: 1.125rem;
  border-radius: 9999px;
  border: 1px solid rgba(128, 128, 128, 0.35);
  flex-shrink: 0;
}
.bcc-warning-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 0.75rem;
  padding: 0.625rem 0.75rem;
  border-radius: 0.625rem;
  background: #fdf2d6;
  color: #2c1e00;
  border: 1px solid #e7c97a;
  font-size: 0.8125rem;
}
.bcc-fix-btn {
  min-height: max(2rem, 32px);
  min-width: 32px;
  padding: 0.25rem 0.75rem;
  border-radius: 9999px;
  border: 1px solid #8a6d1f;
  background: #ffffff;
  color: #141414;
  font: inherit;
  font-size: 0.8125rem;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}
.bcc-fix-btn:hover {
  background: #f5f5f5;
}
.bcc-footer {
  padding: 0.875rem 1.25rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
}
.bcc-footer-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.75rem;
}
.bcc-text-btn {
  min-height: max(2rem, 32px);
  min-width: 32px;
  padding: 0.25rem 0.5rem;
  border: none;
  border-radius: 0.375rem;
  background: transparent;
  color: var(--text-standard, #0f0f0f);
  font: inherit;
  font-size: 0.8125rem;
  font-weight: 600;
  cursor: pointer;
}
.bcc-text-btn:hover:not(:disabled) {
  text-decoration: underline;
}
.bcc-text-btn:disabled {
  color: var(--text-disabled, #959595);
  cursor: default;
}
.bcc-paste-box {
  padding: 0 1.25rem 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.bcc-paste-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
}
.bcc-paste-input {
  flex: 1 1 12rem;
  min-width: 0;
  min-height: max(2.125rem, 32px);
  padding: 0.375rem 0.625rem;
  border-radius: 0.5rem;
  border: 1px solid var(--border-prominent, #b3b3b3);
  background: var(--surface-panel, #ffffff);
  color: var(--text-standard, #0f0f0f);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.8125rem;
}
.bcc-status-row {
  padding: 0 1.25rem 0.875rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.75rem;
}
.bcc-status-msg {
  font-size: 0.8125rem;
  color: var(--text-subtle, #525252);
  margin: 0;
}
.bcc-status-error {
  color: var(--text-danger, #a9252c);
  font-weight: 500;
}
.bcc-undo-btn {
  min-height: max(2rem, 32px);
  min-width: 32px;
  padding: 0.25rem 0.625rem;
  border-radius: 9999px;
  border: 1px solid var(--border-prominent, #b3b3b3);
  background: var(--surface-panel, #ffffff);
  color: var(--text-standard, #0f0f0f);
  font: inherit;
  font-size: 0.8125rem;
  font-weight: 600;
  cursor: pointer;
}
.bcc-undo-btn:hover {
  background: var(--affordance-subtle-hover, #f1f1f2);
}
.bcc-preview-col {
  padding: 1.125rem 1.25rem;
  border-left: 1px solid var(--border-standard, #e8e8e8);
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
}
.bcc-preview-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--text-subtle, #525252);
}
.bcc-preview-window {
  display: grid;
  grid-template-columns: minmax(5.25rem, 0.72fr) minmax(0, 1.38fr);
  gap: 0.5rem;
  padding: 0.625rem;
  border-radius: 0.75rem;
  border: 1px solid rgba(128, 128, 128, 0.25);
  min-height: 14.5rem;
  font-size: 0.75rem;
  overflow: hidden;
  container-type: inline-size;
}
@container (max-width: 17rem) {
  .bcc-preview-window {
    grid-template-columns: minmax(0, 1fr);
  }
}
.bcc-preview-sidebar {
  display: flex;
  flex-direction: column;
  gap: 0.3125rem;
  padding: 0.25rem 0.125rem;
  min-width: 0;
}
.bcc-preview-channel-hdr {
  font-size: 0.6875rem;
  font-weight: 600;
  opacity: 0.78;
  padding: 0 0.4rem 0.15rem;
}
.bcc-preview-row {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.25rem;
  padding: 0.3125rem 0.5rem;
  border-radius: 9999px;
  font-weight: 500;
  min-width: 0;
}
.bcc-preview-unread-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.125rem;
  height: 1.125rem;
  padding: 0 0.3rem;
  border-radius: 9999px;
  font-size: 0.6875rem;
  font-weight: 700;
  flex-shrink: 0;
}
.bcc-preview-chat {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.5rem;
  border-radius: 0.625rem;
  min-width: 0;
}
.bcc-preview-messages {
  display: flex;
  flex-direction: column;
  gap: 0.4375rem;
}
.bcc-preview-bubble {
  position: relative;
  padding: 0.375rem 0.625rem;
  border-radius: 0.75rem;
  line-height: 1.35;
  max-width: 92%;
  word-break: break-word;
}
.bcc-preview-bubble-own {
  align-self: flex-end;
}
.bcc-preview-bubble-received {
  align-self: flex-start;
}
.bcc-preview-composer {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.375rem;
  padding: 0.25rem 0.25rem 0.25rem 0.625rem;
  border-radius: 9999px;
}
.bcc-preview-send {
  width: 1.375rem;
  height: 1.375rem;
  border-radius: 9999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 0.75rem;
  flex-shrink: 0;
}
.bcc-preview-callout {
  position: absolute;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.125rem;
  height: 1.125rem;
  border-radius: 9999px;
  background: #141414;
  color: #ffffff;
  font-size: 0.6875rem;
  font-weight: 700;
  border: 1.5px solid #ffffff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.28);
  pointer-events: none;
  z-index: 2;
}
.bcc-preview-caption {
  margin: 0;
  font-size: 0.75rem;
  line-height: 1.45;
  color: var(--text-subtle, #525252);
}

/* Popover color picker (Screen 2) */
.bcc-popover {
  position: fixed;
  z-index: 1200;
  width: min(18rem, calc(100vw - 1.5rem));
  max-height: calc(100vh - 1.5rem);
  overflow-y: auto;
  padding: 0.875rem;
  border-radius: 1rem;
  border: 1px solid var(--border-standard, #e0e0e0);
  background: var(--surface-popover, #ffffff);
  color: var(--text-standard, #0f0f0f);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.18), 0 2px 6px rgba(0, 0, 0, 0.08);
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif);
}
.bcc-shade-area {
  position: relative;
  width: 100%;
  height: 9.25rem;
  border-radius: 0.625rem;
  cursor: crosshair;
  touch-action: none;
  user-select: none;
  overflow: hidden;
  border: 1px solid rgba(128, 128, 128, 0.25);
}
.bcc-shade-thumb {
  position: absolute;
  width: 1rem;
  height: 1rem;
  border-radius: 9999px;
  border: 2px solid #ffffff;
  box-shadow: 0 0 0 1.5px rgba(0, 0, 0, 0.55), 0 1px 4px rgba(0, 0, 0, 0.35);
  transform: translate(-50%, -50%);
  pointer-events: none;
}
.bcc-hue-track {
  position: relative;
  width: 100%;
  height: 0.875rem;
  border-radius: 9999px;
  background: linear-gradient(
    to right,
    #ff0000 0%,
    #ffff00 17%,
    #00ff00 33%,
    #00ffff 50%,
    #0000ff 67%,
    #ff00ff 83%,
    #ff0000 100%
  );
  cursor: ew-resize;
  touch-action: none;
  user-select: none;
}
.bcc-hue-thumb {
  position: absolute;
  top: 50%;
  width: 1.125rem;
  height: 1.125rem;
  border-radius: 9999px;
  border: 2px solid #ffffff;
  box-shadow: 0 0 0 1.5px rgba(0, 0, 0, 0.5), 0 1px 4px rgba(0, 0, 0, 0.3);
  transform: translate(-50%, -50%);
  pointer-events: none;
}
.bcc-hex-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.bcc-hex-field {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.25rem 0.625rem;
  min-height: max(2.25rem, 32px);
  border-radius: 0.625rem;
  border: 1px solid var(--border-prominent, #b3b3b3);
  background: var(--surface-panel, #ffffff);
}
.bcc-hex-chip {
  width: 1.125rem;
  height: 1.125rem;
  border-radius: 0.25rem;
  border: 1px solid rgba(128, 128, 128, 0.35);
  flex-shrink: 0;
}
.bcc-hex-input {
  width: 100%;
  min-width: 0;
  border: none;
  background: transparent;
  color: var(--text-standard, #0f0f0f);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.875rem;
  outline: none;
}
.bcc-icon-btn {
  position: relative;
  width: 2.25rem;
  height: 2.25rem;
  min-width: 32px;
  min-height: 32px;
  border-radius: 0.625rem;
  border: 1px solid var(--border-prominent, #b3b3b3);
  background: var(--surface-panel, #ffffff);
  color: var(--text-standard, #0f0f0f);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  overflow: hidden;
}
.bcc-icon-btn:hover {
  background: var(--affordance-subtle-hover, #f1f1f2);
}
.bcc-native-color-input {
  position: absolute;
  inset: 0;
  opacity: 0;
  width: 100%;
  height: 100%;
  cursor: pointer;
}
.bcc-hex-error {
  margin: -0.375rem 0 0;
  font-size: 0.75rem;
  color: var(--text-danger, #a9252c);
}
.bcc-recent-wrap {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}
.bcc-recent-label {
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--text-subtle, #525252);
}
.bcc-recent-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
}
.bcc-recent-swatch {
  width: 2rem;
  height: 2rem;
  min-width: 32px;
  min-height: 32px;
  border-radius: 9999px;
  border: 1px solid rgba(128, 128, 128, 0.35);
  cursor: pointer;
  padding: 0;
}
.bcc-popover-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding-top: 0.5rem;
  border-top: 1px solid var(--border-standard, #e8e8e8);
  font-size: 0.75rem;
}
.bcc-contrast-line {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  color: var(--text-standard, #0f0f0f);
  min-width: 0;
}
.bcc-popover-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
.bcc-fallback-toast {
  position: fixed;
  left: 50%;
  bottom: 1.25rem;
  transform: translateX(-50%);
  z-index: 1400;
  display: inline-flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0.875rem;
  border-radius: 9999px;
  border: 1px solid var(--border-prominent, #b3b3b3);
  background: var(--surface-popover, #1a1a1a);
  color: var(--text-standard, #ffffff);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.24);
  font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif);
  font-size: 0.8125rem;
  font-weight: 500;
}
.bcc-fallback-toast-btn {
  min-height: 32px;
  min-width: 32px;
  padding: 0.25rem 0.625rem;
  border-radius: 9999px;
  border: 1px solid currentColor;
  background: transparent;
  color: inherit;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.bcc-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
`;
// src/index.tsx
var inject = [
	"react",
	"settingsCards",
	"shortcuts"
];
function readDocumentColorMode() {
	if (typeof document === "undefined") return "light";
	const attr = document.documentElement.dataset.colorMode;
	if (attr === "dark") return "dark";
	if (attr === "light") return "light";
	return document.documentElement.classList.contains("dark") ? "dark" : "light";
}
function readDocumentAccentHex(mode) {
	if (typeof document === "undefined") return BUZZ_STOCK[mode].defaultAccent;
	const accentId = document.documentElement.dataset.accent;
	return ACCENT_PRESETS[mode].find((p) => p.id === accentId)?.previewHex ?? BUZZ_STOCK[mode].defaultAccent;
}
function apply(ctx) {
	const React = ctx.react;
	const ui = ctx.reflect.get("ui");
	const host = ctx.reflect.get("host");
	const store = createCustomColorsStore(typeof window !== "undefined" && typeof window.localStorage !== "undefined" ? window.localStorage : null);
	let activeFallbackToast = null;
	let fallbackToastTimer = null;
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
	const showFallbackToast = (message, undo) => {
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
		fallbackToastTimer = setTimeout(clearFallbackToast, undo ? 8e3 : 4e3);
	};
	let syncThemeNow = () => {};
	ctx.effect(() => {
		if (typeof document === "undefined") return () => {};
		const ensureStyle = (id) => {
			let el = document.getElementById(id);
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
				dark: readDocumentAccentHex("dark")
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
	const hostModeListeners = /* @__PURE__ */ new Set();
	let currentHostMode = readDocumentColorMode();
	let currentHostAccent = typeof document !== "undefined" ? document.documentElement.dataset.accent ?? "" : "";
	ctx.effect(() => {
		if (typeof document === "undefined" || typeof MutationObserver === "undefined") return () => {};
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
			attributeFilter: [
				"data-color-mode",
				"data-accent",
				"class"
			]
		});
		return () => observer.disconnect();
	});
	const writeClipboard = async (text) => {
		try {
			if (typeof host?.writeClipboardText === "function") {
				await host.writeClipboardText(text);
				return true;
			}
		} catch {}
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
	const readClipboard = async () => {
		try {
			if (typeof navigator !== "undefined" && navigator.clipboard?.readText) return await navigator.clipboard.readText();
		} catch {
			return null;
		}
		return null;
	};
	const notify = (message, undo) => {
		if (typeof ui?.toast?.({
			message,
			tone: "success",
			...undo ? { action: {
				label: "Undo",
				onClick: undo
			} } : {}
		}) === "function") return;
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
		notify
	});
	ctx.settingsCards.register({
		id: "custom-colors",
		title: "Custom colors",
		group: "App",
		component: SettingsPanel
	});
	ctx.shortcuts.register({
		id: "reset-colors",
		title: "Reset custom colors to Buzz defaults",
		binding: [
			{
				key: "0",
				mod: true,
				shift: true
			},
			{
				key: ")",
				mod: true,
				shift: true
			},
			{
				key: "0",
				mod: true,
				shift: true,
				alt: true
			},
			{
				key: ")",
				mod: true,
				shift: true,
				alt: true
			},
			{
				key: "‚",
				mod: true,
				shift: true,
				alt: true
			},
			{
				key: "º",
				mod: true,
				shift: true,
				alt: true
			}
		],
		allowInEditable: true,
		allowInModal: true,
		run: () => {
			const previous = store.resetAll();
			notify("Restored Buzz default colors", () => {
				store.replaceAll(previous);
			});
		}
	});
}
export { apply, inject };

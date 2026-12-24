import { parseColorString } from './parseColorString';
import { rgbToHex } from './rgbToHex';
import type { RGB } from './rgb';

/**
 * A colour in the OKLCH space: perceptual lightness `l` in [0, 1], chroma `c` (0 for greys, about 0.37 at most inside sRGB) and hue `h` in degrees, [0, 360).
 */
export type Oklch = { l: number; c: number; h: number };

/** Linear sRGB to cone response (Björn Ottosson's OKLab matrix M1, sRGB variant). */
const SRGB_TO_LMS = [
  [0.4122214708, 0.5363325363, 0.0514459929],
  [0.2119034982, 0.6806995451, 0.1073969566],
  [0.0883024619, 0.2817188376, 0.6299787005]
] as const;

/** Non-linear cone response to OKLab (Ottosson's matrix M2). */
const LMS_TO_OKLAB = [
  [0.2104542553, 0.793617785, -0.0040720468],
  [1.9779984951, -2.428592205, 0.4505937099],
  [0.0259040371, 0.7827717662, -0.808675766]
] as const;

/** OKLab to non-linear cone response (the inverse of `LMS_TO_OKLAB`). */
const OKLAB_TO_LMS = [
  [1, 0.3963377774, 0.2158037573],
  [1, -0.1055613458, -0.0638541728],
  [1, -0.0894841775, -1.291485548]
] as const;

/** Cone response to linear sRGB (the inverse of `SRGB_TO_LMS`). */
const LMS_TO_SRGB = [
  [4.0767416621, -3.3077115913, 0.2309699292],
  [-1.2684380046, 2.6097574011, -0.3413193965],
  [-0.0041960863, -0.7034186147, 1.707614701]
] as const;

/** The number of halvings of the chroma interval when bringing a colour into the sRGB gamut. */
const GAMUT_SEARCH_STEPS = 24;

/** How far outside [0, 1] a linear channel may fall from floating-point error and still count as in gamut. */
const GAMUT_EPSILON = 1e-6;

/**
 * Converts a six- or three-digit hex colour to OKLCH.
 * @param hex - The colour, with or without `#`. Any other colour syntax is rejected.
 * @returns The OKLCH colour, or `undefined` if `hex` is not a hex colour.
 */
export function hexToOklch(hex: string): Oklch | undefined {
  if (!/^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex)) return undefined;
  const rgb = parseColorString(hex);
  if (!rgb) return undefined;
  const linear = rgb.map((v) => toLinear(v / 255)) as [number, number, number];
  const lms = multiply(SRGB_TO_LMS, linear).map(Math.cbrt) as [number, number, number];
  const [l, a, b] = multiply(LMS_TO_OKLAB, lms);
  const hue = (Math.atan2(b, a) * 180) / Math.PI;
  return { l, c: Math.hypot(a, b), h: hue < 0 ? hue + 360 : hue };
}

/**
 * Converts an OKLCH colour to hex. A colour outside the sRGB gamut has its chroma reduced, keeping its lightness and hue, until it fits.
 * @param color - The OKLCH colour.
 * @returns The colour as lowercase `#rrggbb`.
 */
export function oklchToHex(color: Oklch): string {
  let linear = toLinearSrgb(color);
  if (!inGamut(linear)) {
    let low = 0;
    let high = color.c;
    for (let i = 0; i < GAMUT_SEARCH_STEPS; i++) {
      const mid = (low + high) / 2;
      if (inGamut(toLinearSrgb({ ...color, c: mid }))) low = mid;
      else high = mid;
    }
    linear = toLinearSrgb({ ...color, c: low });
  }
  const rgb = linear.map((v) => Math.round(fromLinear(Math.min(Math.max(v, 0), 1)) * 255)) as RGB;
  return rgbToHex(rgb).toLowerCase();
}

/**
 * Converts an OKLCH colour to linear sRGB channels, which may fall outside [0, 1].
 * @param color - The OKLCH colour.
 * @returns The linear red, green and blue channels.
 */
function toLinearSrgb({ l, c, h }: Oklch): [number, number, number] {
  const radians = (h * Math.PI) / 180;
  const lab: [number, number, number] = [l, c * Math.cos(radians), c * Math.sin(radians)];
  const lms = multiply(OKLAB_TO_LMS, lab).map((v) => v * v * v) as [number, number, number];
  return multiply(LMS_TO_SRGB, lms);
}

/**
 * Tells whether every linear channel is inside [0, 1].
 * @param linear - Linear sRGB channels.
 * @returns `true` when the colour is inside the sRGB gamut.
 */
function inGamut(linear: ReadonlyArray<number>): boolean {
  return linear.every((v) => v >= -GAMUT_EPSILON && v <= 1 + GAMUT_EPSILON);
}

/**
 * Multiplies a 3×3 matrix by a vector.
 * @param matrix - The matrix, row by row.
 * @param vector - The vector.
 * @returns The product.
 */
function multiply(
  matrix: ReadonlyArray<readonly [number, number, number]>,
  vector: readonly [number, number, number]
): [number, number, number] {
  return matrix.map((row) => row[0] * vector[0] + row[1] * vector[1] + row[2] * vector[2]) as [number, number, number];
}

/**
 * The sRGB transfer function of CSS Color 4, from an encoded channel in [0, 1] to linear light.
 * @param v - The encoded channel.
 * @returns The linear channel.
 */
function toLinear(v: number): number {
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

/**
 * The inverse of `toLinear`.
 * @param v - The linear channel in [0, 1].
 * @returns The encoded channel.
 */
function fromLinear(v: number): number {
  return v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
}

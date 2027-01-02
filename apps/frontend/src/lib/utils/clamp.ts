/**
 * Keep a number inside a range.
 * @param n - The number.
 * @param min - The least value returned.
 * @param max - The greatest value returned.
 * @returns `n`, or the bound it lies beyond.
 */
export function clamp(n: number, min: number, max: number): number {
  return Math.min(Math.max(n, min), max);
}

/**
 * The spec of the mask an identity-provider identifier is shown under: how many characters stay visible at its start and end, and the text that replaces the rest.
 *
 * Pure functions and constants with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Functions and vitest.
 *
 * A deployment sets the spec in `IDENTITY_MATCH_MASK`, a JSON object, from its identity-provider configuration; unset or empty means {@link DEFAULT_IDENTITY_MASK}. This module only resolves the spec. The database function `private.mask_identity_value` renders every masked value and bounds the spec again the same way, so a value is never unmasked here.
 */

import { isPlainObject } from './guards.ts';

/** How an identifier is masked: the characters kept at its start and end, and the text shown between them. */
export interface IdentityMaskSpec {
  /** Characters kept at the start, 0 to {@link MAX_KEEP}. */
  keepStart: number;
  /** Characters kept at the end, 0 to {@link MAX_KEEP}. */
  keepEnd: number;
  /** The text shown in place of the hidden characters, at most {@link MAX_MASK_LENGTH} characters. */
  mask: string;
}

/** The spec used when a deployment sets none: `010190-123X` is shown as `010190-***X`. */
export const DEFAULT_IDENTITY_MASK: Readonly<IdentityMaskSpec> = Object.freeze({
  keepStart: 7,
  keepEnd: 1,
  mask: '***'
});

/** The most characters a spec may keep at either end. */
const MAX_KEEP = 64;

/** The longest mask text, in characters. */
const MAX_MASK_LENGTH = 16;

/**
 * Resolve the mask spec from the value of `IDENTITY_MATCH_MASK`.
 *
 * Each field is read on its own: a number of kept characters is floored and clamped to 0..64, the mask is kept when it is a string of at most 16 characters, and a field that is absent or of another shape takes the default's value. Never throws: a value that is not a JSON object reads as the default.
 *
 * @param envValue - The variable's value, or undefined when it is unset
 * @returns The spec, a new object
 */
export function resolveIdentityMask(envValue: string | undefined): IdentityMaskSpec {
  const resolved: IdentityMaskSpec = { ...DEFAULT_IDENTITY_MASK };
  if (envValue === undefined || envValue.trim() === '') return resolved;
  let raw: unknown;
  try {
    raw = JSON.parse(envValue);
  } catch {
    return resolved;
  }
  if (!isPlainObject(raw)) return resolved;
  const keepStart = keepCount(raw.keepStart);
  const keepEnd = keepCount(raw.keepEnd);
  if (keepStart !== null) resolved.keepStart = keepStart;
  if (keepEnd !== null) resolved.keepEnd = keepEnd;
  if (typeof raw.mask === 'string' && [...raw.mask].length <= MAX_MASK_LENGTH) resolved.mask = raw.mask;
  return resolved;
}

/**
 * A count of kept characters, floored and clamped to 0..{@link MAX_KEEP}, or null when the value is not a finite number.
 */
function keepCount(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.max(0, Math.min(Math.floor(value), MAX_KEEP));
}

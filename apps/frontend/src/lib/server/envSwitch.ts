/**
 * Whether an environment variable switches something on. Only `true` does, in any letter case and with surrounding whitespace ignored, so a value that merely looks affirmative leaves it off.
 * @param raw - The raw environment value.
 * @returns `true` when it is on.
 */
export function isSwitchedOn(raw: unknown): boolean {
  return typeof raw === 'string' && raw.trim().toLowerCase() === 'true';
}

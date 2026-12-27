/**
 * The tab's `sessionStorage`, for values an app works without: where it is missing or refuses, a read answers null, and a write or a removal does nothing.
 */

/**
 * Read an item.
 * @param key - The item's key.
 * @returns The value, or null when there is none or it cannot be read.
 */
export function readTabItem(key: string): string | null {
  return attempt(() => sessionStorage.getItem(key)) ?? null;
}

/**
 * Store an item, in place of the one the key has.
 * @param key - The item's key.
 * @param value - The value.
 */
export function writeTabItem(key: string, value: string): void {
  attempt(() => sessionStorage.setItem(key, value));
}

/**
 * Remove an item.
 * @param key - The item's key.
 */
export function removeTabItem(key: string): void {
  attempt(() => sessionStorage.removeItem(key));
}

/** What `use` answers, or undefined when it throws, as it does where `sessionStorage` is missing or refuses. */
function attempt<TAnswer>(use: () => TAnswer): TAnswer | undefined {
  try {
    return use();
  } catch {
    return undefined;
  }
}

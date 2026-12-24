/**
 * Leave the page by a full load of the address. `location.assign` only starts the load, and an engine may fire `beforeunload` after it has returned, so whoever awaits this stands by until the document has gone.
 * @param address - Where to go.
 * @returns A `Promise` that never settles.
 */
export function leaveByFullLoad(address: string): Promise<void> {
  location.assign(address);
  return new Promise<void>(() => undefined);
}

/**
 * Replace the page by a full load of the address, as {@link leaveByFullLoad} but without a history entry of its own: for a client-side navigation that has already written its entry, as one has when `onNavigate` runs.
 *
 * When the address is the page's own and has a hash, `location.replace` would only scroll, so the page is reloaded instead. A load that does not replace the document, such as one the user stops, leaves the page as it was, and the next navigation runs as usual.
 * @param address - Where to go, on this origin.
 * @returns A `Promise` that never settles.
 */
export function replaceByFullLoad(address: string): Promise<void> {
  const { href, hash } = new URL(address, location.href);
  if (hash && href === location.href) location.reload();
  else location.replace(address);
  return new Promise<void>(() => undefined);
}

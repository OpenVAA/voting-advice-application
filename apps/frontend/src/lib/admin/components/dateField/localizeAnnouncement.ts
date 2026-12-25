/**
 * Reword the last announcement in each live region of the date library, which writes English there and offers no property to change it.
 * @param replace - Gives the text to announce for an announced one, the same text to leave it.
 */
export function localizeAnnouncement(replace: (text: string) => string): void {
  for (const log of document.querySelectorAll('[data-bits-announcer] [aria-live]')) {
    const entry = log.lastElementChild;
    const text = entry?.textContent;
    if (!entry || !text) continue;
    const replaced = replace(text);
    if (replaced !== text) entry.textContent = replaced;
  }
}

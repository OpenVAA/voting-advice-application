/**
 * The once-only events of the results preview.
 *
 * The marks live in a module variable for the life of the document, the same lifetime as the visit id: a reload starts again, and starting over in the app, a remount of the preview or a change of question does not.
 */

/** An event of the results preview sent at most once per document. */
export type PreviewEventKind = 'shown' | 'auto';

/** The kinds already marked in this document. */
const marked = new Set<PreviewEventKind>();

/**
 * Mark a once-only event as sent.
 *
 * @param kind - `shown` for the first time the preview has results, `auto` for its first opening by itself.
 * @returns `true` the first time `kind` is marked in this document, `false` after.
 */
export function markOnce(kind: PreviewEventKind): boolean {
  if (marked.has(kind)) return false;
  marked.add(kind);
  return true;
}

/**
 * Forget the marks, so that each kind can be marked again. For tests only.
 */
export function resetPreviewEventsForTests(): void {
  marked.clear();
}

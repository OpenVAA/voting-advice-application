import type { Attachment } from 'svelte/attachments';

const REVEAL_EVENT = 'reveal';

/** Ask whatever hides a field to show it, before focus goes there. */
export function reveal(field: HTMLElement): void {
  field.dispatchEvent(new Event(REVEAL_EVENT, { bubbles: true }));
}

/**
 * Attach to an element that hides some of the fields in it.
 * @param show - Shows them; called when an error summary leads to a field in the element.
 */
export function onReveal(show: () => void): Attachment<HTMLElement> {
  return (node) => {
    node.addEventListener(REVEAL_EVENT, show);
    return () => node.removeEventListener(REVEAL_EVENT, show);
  };
}

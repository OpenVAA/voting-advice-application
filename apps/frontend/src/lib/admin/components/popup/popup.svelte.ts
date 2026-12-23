/**
 * What every popup of the kit shares: where it is rendered, who takes Escape and how its surface looks.
 */

/** The look of a popup's surface. */
export const POPUP_CLASS =
  'vaa-control-edge rounded-lg bg-base-100 text-base-content z-50 max-w-[calc(100vw-2rem)] shadow-lg';

/**
 * The element a popup is rendered into: the modal dialog that holds its trigger, else the page's body.
 *
 * A modal `<dialog>` is painted above everything outside it, so a popup in `body` would be covered. The `<dialog>` element spans the viewport, so its box does not clip the popup as a scrolling table or the dialog's own panel would.
 *
 * @param trigger - The element that opens the popup.
 */
export function popupTarget(trigger: Element | null | undefined): Element | undefined {
  if (typeof document === 'undefined') return undefined;
  return trigger?.closest('dialog') ?? document.body;
}

/** The open popups, the one opened last at the end. */
let openPopups: Array<symbol> = [];

/**
 * Close a popup, and only it, on Escape. Call it once while the component initialises.
 *
 * `ModalContainer` listens for Escape on `document` before a popup opened inside it can, and would close the dialog under the popup. The capture phase comes before both, and the event goes no further.
 *
 * @param isOpen - Whether the popup is open, read reactively.
 * @param close - Closes the popup.
 */
export function closeOnEscape(isOpen: () => boolean, close: () => void): void {
  $effect(() => {
    if (!isOpen()) return;
    const token = Symbol();
    openPopups = [...openPopups, token];
    function handleKeydown(event: KeyboardEvent): void {
      if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented || openPopups.at(-1) !== token) return;
      event.preventDefault();
      event.stopPropagation();
      close();
    }
    document.addEventListener('keydown', handleKeydown, { capture: true });
    return () => {
      openPopups = openPopups.filter((other) => other !== token);
      document.removeEventListener('keydown', handleKeydown, { capture: true });
    };
  });
}

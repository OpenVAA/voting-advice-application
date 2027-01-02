/**
 * What every popup of the kit shares: where it is rendered and placed, who takes Escape and how its surface looks.
 */

/** The look of a popup's surface. */
export const POPUP_CLASS =
  'vaa-control-edge rounded-lg bg-base-100 text-base-content z-50 max-w-[calc(100vw-2rem)] shadow-lg';

/** Keeps the surface of a popover within the window's height, its content scrolling inside it. */
export const POPUP_SCROLL_CLASS = 'max-h-[var(--bits-popover-content-available-height)] overflow-y-auto';

/** The look of an item that the arrow keys move to. The outline marks the active one, since the fill alone has too little contrast. */
export const POPUP_ITEM_CLASS =
  'gap-sm px-sm py-xs min-h-touch flex cursor-pointer items-center rounded-md outline-none data-highlighted:bg-base-300 data-highlighted:outline-2 data-highlighted:-outline-offset-2 data-highlighted:outline-primary data-highlighted:outline-solid';

/** Where a popup is placed by its trigger. The page behind it stays scrollable. */
export const POPUP_CONTENT_PROPS = { sideOffset: 4, collisionPadding: 8, preventScroll: false } as const;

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

class Popup {
  open = $state(false);
  trigger = $state<HTMLElement | null>(null);
  close = (): void => {
    this.open = false;
    this.trigger?.focus();
  };
}

/**
 * The state of a popup that closes on Escape. Call it once while the component initialises, and bind `open` and `trigger` to the popup's root and trigger.
 *
 * @returns Whether the popup is `open`, its `trigger`, and `close`, which closes it and gives focus back to the trigger.
 */
export function createPopup(): { open: boolean; trigger: HTMLElement | null; close: () => void } {
  const popup = new Popup();
  closeOnEscape(() => popup.open, popup.close);
  return popup;
}

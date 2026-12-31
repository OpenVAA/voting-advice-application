import type { DrawerSide } from './drawerHostState.svelte';

/** The one motion of a column and of the page that gives it room. */
export const COLUMN_SLIDE = { duration: 280, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' } as const;

/** Slide a column that has its place in the layout in from the edge of the screen. */
export function slideIn(column: HTMLElement, side: DrawerSide): void {
  const x = distanceOut(column.getBoundingClientRect(), side);
  column.animate([{ transform: `translateX(${x}px)` }, { transform: 'none' }], COLUMN_SLIDE);
}

/** How far a column has to move, in pixels, to be out of the screen at its own side. */
function distanceOut(box: DOMRect, side: DrawerSide): number {
  const isLtr = getComputedStyle(document.documentElement).direction === 'ltr';
  return (side === 'end') === isLtr ? innerWidth - box.left : -box.right;
}

/**
 * Slide a column out over the page, which has already taken its room.
 * @param onEnd - Called when the column is out of the screen, and not when the slide is cancelled.
 * @returns A function that cancels the slide and puts the column's own styles back.
 */
export function slideOut(column: HTMLElement, side: DrawerSide, onEnd: () => void): () => void {
  const box = column.getBoundingClientRect();
  Object.assign(column.style, {
    position: 'fixed',
    inset: 'auto',
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    height: `${box.height}px`
  });
  const slide = column.animate([{ transform: 'none' }, { transform: `translateX(${distanceOut(box, side)}px)` }], {
    ...COLUMN_SLIDE,
    fill: 'forwards'
  });
  slide.onfinish = onEnd;
  return () => {
    slide.cancel();
    for (const property of ['position', 'inset', 'left', 'top', 'width', 'height'])
      column.style.removeProperty(property);
  };
}

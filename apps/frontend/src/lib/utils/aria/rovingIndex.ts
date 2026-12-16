/**
 * The arrow keys a group of items answers to: Left and Right, Up and Down, or all four.
 */
export type RovingOrientation = 'horizontal' | 'vertical' | 'both';

/**
 * The arrow keys of each orientation: the keys that move forward, then those that move back.
 */
const ARROWS: Record<RovingOrientation, { forward: Array<string>; backward: Array<string> }> = {
  horizontal: { forward: ['ArrowRight'], backward: ['ArrowLeft'] },
  vertical: { forward: ['ArrowDown'], backward: ['ArrowUp'] },
  both: { forward: ['ArrowDown', 'ArrowRight'], backward: ['ArrowUp', 'ArrowLeft'] }
};

/**
 * The index of the item a key moves to in a group of items navigated with the arrow keys, Home and End: the orientation's forward and backward arrows move to the next and previous item, wrapping at either end, and Home and End to the first and last.
 * @param event - The keydown.
 * @param current - The index of the item that has focus, or a negative number when none has. Then a forward arrow moves to the first item and a backward arrow to the last.
 * @param count - The number of items.
 * @param orientation - Which arrow keys move between the items.
 * @returns The index to move to, or `undefined` when Alt, Ctrl or Meta is held, when there are no items, or when the key is none of the orientation's arrows, Home or End.
 */
export function rovingIndex(
  event: KeyboardEvent,
  current: number,
  count: number,
  orientation: RovingOrientation
): number | undefined {
  if (event.altKey || event.ctrlKey || event.metaKey || count === 0) return undefined;
  const { forward, backward } = ARROWS[orientation];
  if (forward.includes(event.key)) return current < 0 ? 0 : (current + 1) % count;
  if (backward.includes(event.key)) return current < 0 ? count - 1 : (current - 1 + count) % count;
  if (event.key === 'Home') return 0;
  if (event.key === 'End') return count - 1;
  return undefined;
}

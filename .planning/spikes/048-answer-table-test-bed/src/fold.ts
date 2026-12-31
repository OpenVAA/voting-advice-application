import { cubicOut } from 'svelte/easing';
import { prefersReducedMotion } from '#lib/utils/motion.ts';

/**
 * Opens and closes a `display: contents` element by its height. It has a box only while it moves, since a sticky row in it could not leave the box otherwise.
 * `onintroend` has to call `unbox`.
 */
export function fold(node: HTMLElement) {
  node.style.display = 'block';
  const height = node.offsetHeight;
  return {
    duration: prefersReducedMotion() ? 0 : 250,
    easing: cubicOut,
    css: (t: number) => `overflow: clip; height: ${t * height}px`
  };
}
export const unbox = (e: { currentTarget: EventTarget | null }) =>
  ((e.currentTarget as HTMLElement).style.display = '');

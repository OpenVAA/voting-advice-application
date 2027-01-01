import { cubicOut } from 'svelte/easing';
import { prefersReducedMotion } from '#lib/utils/motion.ts';
import type { TransitionConfig } from 'svelte/transition';

const DURATION = 300;
const running = new WeakMap<HTMLElement, Animation>();
/** Ends the latest hold, so that two never scroll in different directions. */
let releaseHold: (() => void) | undefined;

/**
 * Let an element grow or shrink to its present height from the one it had before its content changed. At once with reduced motion.
 * @param element - The element
 * @param from - The height it had, in pixels
 */
export function animateHeight(element: HTMLElement, from: number): void {
  running.get(element)?.cancel();
  const to = element.offsetHeight;
  if (prefersReducedMotion() || Math.abs(from - to) < 2) return;
  // Clipped with room around it, so that the ring of a focused control is not cut.
  const clip = { overflow: 'clip', overflowClipMargin: '4px' };
  running.set(
    element,
    element.animate(
      [
        { height: `${from}px`, ...clip },
        { height: `${to}px`, ...clip }
      ],
      { duration: DURATION, easing: 'ease-in-out' }
    )
  );
}

/**
 * Keep an element at the same place on the screen while the content above it changes height, until the user scrolls.
 * @param element - The element
 * @param top - The distance from the top of the viewport to keep, in pixels
 */
export function holdInPlace(element: HTMLElement, top: number): void {
  releaseHold?.();
  const scroller = scrollerOf(element);
  const end = performance.now() + (prefersReducedMotion() ? 0 : DURATION + 50);
  const listeners = new AbortController();
  function release(): void {
    listeners.abort();
  }
  releaseHold = release;
  for (const type of ['wheel', 'touchmove', 'keydown'] as const)
    addEventListener(type, release, { once: true, passive: true, signal: listeners.signal });
  function step(): void {
    if (listeners.signal.aborted) return;
    scroller?.scrollBy?.({ top: element.getBoundingClientRect().top - top, behavior: 'instant' });
    if (performance.now() < end) requestAnimationFrame(step);
    else release();
  }
  step();
}

/** The nearest ancestor that scrolls the element, or the page. */
function scrollerOf(element: HTMLElement): Element | null {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(parent).overflowY) && parent.scrollHeight > parent.clientHeight)
      return parent;
  }
  return document.scrollingElement;
}

/**
 * A Svelte transition that folds a `display: contents` element by its height. The element has a box only while it moves, as a sticky element inside could not stay in view past the box otherwise. `onintroend` has to call `unfolded`.
 */
export function fold(element: HTMLElement): TransitionConfig {
  element.style.display = 'block';
  const height = element.offsetHeight;
  return {
    duration: prefersReducedMotion() ? 0 : DURATION,
    easing: cubicOut,
    css: (t) => `overflow: clip; height: ${t * height}px`
  };
}

/** Take away the box `fold` gave an element, once it is open. */
export function unfolded({ currentTarget }: { currentTarget: HTMLElement }): void {
  currentTarget.style.display = '';
}

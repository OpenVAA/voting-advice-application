import { prefersReducedMotion } from '#lib/utils/motion.ts';

const DURATION = 300;
const running = new WeakMap<HTMLElement, Animation>();
/** Ends the latest hold, so that two never pull the page in different directions. */
let release = () => {};

/** Lets an element grow or shrink to its new height from the one it had before its content changed. */
export function animateHeight(element: HTMLElement, from: number) {
  running.get(element)?.cancel();
  const to = element.offsetHeight;
  if (prefersReducedMotion() || Math.abs(from - to) < 2) return;
  // Clipped with room around it, so that the ring of a focused control is not cut.
  const clip = { overflow: 'clip', overflowClipMargin: '4px' };
  const animation = element.animate([{ height: `${from}px`, ...clip }, { height: `${to}px`, ...clip }], { duration: DURATION, easing: 'ease-in-out' });
  running.set(element, animation);
}

/** Keeps an element at the same place on the screen while the content above it changes height. */
export function holdInPlace(element: HTMLElement, top: number) {
  const end = performance.now() + (prefersReducedMotion() ? 0 : DURATION + 50);
  release();
  let stopped = false;
  const stop = () => (stopped = true);
  release = stop;
  for (const type of ['wheel', 'touchmove', 'keydown'] as const) addEventListener(type, stop, { once: true, passive: true });
  const step = () => {
    if (stopped) return;
    scrollBy({ top: element.getBoundingClientRect().top - top, behavior: 'instant' });
    if (performance.now() < end) requestAnimationFrame(step);
  };
  step();
}

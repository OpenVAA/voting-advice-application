import { cubicOut } from 'svelte/easing';

/** How the digits turn. */
export type RollOptions = {
  /** `wheel` bends the digits round a drum, `strip` slides them past flat. */
  look: 'wheel' | 'strip';
  /** `digits`: each wheel turns on through its own digits to the new one. `count`: through every number between the two, so the last digit goes round and round. `step`: the old digit out and the new one in. */
  path: 'digits' | 'count' | 'step';
  duration: number;
  delay?: number;
};

type Wheel = { from: number; to: number; label: (n: number) => string; turn?: Animation };
type Roll = { value: number; wheels: Array<Wheel>; layer: HTMLElement; timer: ReturnType<typeof setTimeout> };

const FACE = 36;
const rolls = new WeakMap<HTMLElement, Roll>();
const mod = (n: number) => ((n % 10) + 10) % 10;

/** The digit of `value` at the place `k`, 0 being the last, or nothing before its first digit. */
function digitAt(value: number, k: number): string {
  const rest = Math.floor(value / 10 ** k);
  return rest === 0 && k > 0 ? '' : String(rest % 10);
}

/** Where the wheel is now, in digits. */
function position({ from, to, turn }: Wheel): number {
  const progress = turn?.effect?.getComputedTiming().progress;
  return progress == null ? to : from + (to - from) * progress;
}

function nextWheel(k: number, before: number, after: number, path: RollOptions['path'], old?: Wheel): Wheel {
  const up = after > before ? 1 : -1;
  const [start, end] = [digitAt(before, k), digitAt(after, k)];
  if (path === 'count') {
    const at = (value: number) => Math.floor(value / 10 ** k);
    return { from: old ? position(old) : at(before), to: at(after), label: (n) => (n === 0 && k > 0 ? '' : String(mod(n))) };
  }
  const from = old ? position(old) : Number(start);
  if (path === 'step') {
    if (start === end && !old) return { from, to: from, label: () => end };
    const to = start === end ? old!.to : Math.round(from) + up;
    return { from, to, label: (n) => (n === to ? end : (old?.label(n) ?? start)) };
  }
  // The place that is not there yet, or no longer, is a blank in place of the 0
  const label = (n: number) => (mod(n) === 0 && (!start || !end) ? '' : String(mod(n)));
  if (start === end && !old) return { from, to: from, label };
  const goal = Number(end);
  if (start === end) return { from, to: old!.to, label: old!.label };
  const distance = up > 0 ? mod(goal - from) : mod(from - goal);
  return { from, to: Math.round(from + up * distance), label };
}

function draw(wheel: Wheel, height: number, { look, duration, delay = 0 }: RollOptions): HTMLElement {
  const box = document.createElement('span');
  const drum = box.appendChild(document.createElement('span'));
  box.style.cssText = `display:block;width:1ch;height:${height}px;${look === 'wheel' ? `perspective:${height * 5}px` : ''}`;
  drum.style.cssText = 'display:block;position:relative;height:100%;transform-style:preserve-3d;will-change:transform';
  const radius = height / 2 / Math.tan((FACE / 2) * (Math.PI / 180));
  const [low, high] = [Math.floor(Math.min(wheel.from, wheel.to)), Math.ceil(Math.max(wheel.from, wheel.to))];
  const seen = new Set<string>();
  for (let n = low - 1; n <= high + 1; n++) {
    const outside = n < low || n > high;
    const digit = outside && look === 'strip' ? '' : outside ? '' : wheel.label(n);
    const key = `${mod(n)}-${digit}`;
    if (!digit || (look === 'wheel' && seen.has(key))) continue;
    seen.add(key);
    const face = drum.appendChild(document.createElement('span'));
    // Drawn by CSS, so that the page's text stays the one true score
    face.dataset.digit = digit;
    face.className = 'before:content-[attr(data-digit)]';
    face.style.cssText = `position:absolute;inset:0;text-align:center;backface-visibility:hidden;transform:${
      look === 'wheel' ? `rotateX(${-n * FACE}deg) translateZ(${radius}px)` : `translateY(${n * height}px)`
    }`;
  }
  const at = (p: number) => (look === 'wheel' ? `translateZ(${-radius}px) rotateX(${p * FACE}deg)` : `translateY(${-p * height}px)`);
  drum.style.transform = at(wheel.to);
  if (wheel.from !== wheel.to)
    wheel.turn = drum.animate(
      { transform: [at(wheel.from), at(wheel.to)] },
      { duration, delay, fill: 'backwards', easing: EASING }
    );
  return box;
}

/** `cubicOut`, as `flip` moves the cards, in the form an animation takes. */
const EASING = `linear(${Array.from({ length: 21 }, (_, i) => cubicOut(i / 20).toFixed(3)).join()})`;

/**
 * Turn the digits of the number in `text` from `before` to `after`, as on a wheel. The element's text is already the new one and stays so: a layer over it shows the turning digits and goes when they have landed. A turn that starts in the middle of another goes on from where the wheels are.
 * @param text - The element that holds the text, alone in a positioned parent with tabular numbers.
 */
export function rollNumber(text: HTMLElement, before: string, after: string, options: RollOptions): void {
  const old = rolls.get(text);
  const [a, b] = [before, after].map((s) => /^(\D*)(\d+)(\D*)$/.exec(s));
  if (!a || !b || !options.duration) return stop(text);
  const [was, now] = [Number(a[2]), Number(b[2])];
  const height = text.offsetHeight;
  const places = Math.max(a[2].length, b[2].length, old?.wheels.length ?? 0);
  const wheels = Array.from({ length: places }, (_, k) => nextWheel(k, was, now, options.path, old?.wheels[k]));
  stop(text);

  const layer = document.createElement('span');
  layer.setAttribute('aria-hidden', 'true');
  layer.dataset.roll = '';
  const edge = height * 0.15;
  layer.style.cssText = `position:absolute;inset-block:${-edge}px;padding-block:${edge}px;right:0;display:flex;direction:ltr;white-space:pre;overflow:hidden;pointer-events:none;mask-image:linear-gradient(transparent,#000 ${edge * 1.6}px calc(100% - ${edge * 1.6}px),transparent)`;
  const still = (s: string) => {
    const e = document.createElement('span');
    e.dataset.digit = s;
    e.className = 'before:content-[attr(data-digit)]';
    return e;
  };
  layer.append(still(b[1]), ...wheels.map((w) => draw(w, height, options)).toReversed(), still(b[3]));
  text.parentElement!.append(layer);
  text.style.opacity = '0';
  rolls.set(text, { value: now, wheels, layer, timer: setTimeout(() => stop(text), options.duration + (options.delay ?? 0)) });
}

/** End the turn at once. */
export function stop(text: HTMLElement): void {
  const roll = rolls.get(text);
  if (!roll) return;
  clearTimeout(roll.timer);
  roll.layer.remove();
  text.style.opacity = '';
  rolls.delete(text);
}

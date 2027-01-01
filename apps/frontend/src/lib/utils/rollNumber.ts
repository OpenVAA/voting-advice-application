import { cubicOut } from 'svelte/easing';

/** One turning digit. Its places are numbered as they go by, one for each digit it has shown, whatever the digit. */
type Wheel = { from: number; to: number; digitAt: (place: number) => string; turn?: Animation };
type Roll = { wheels: Array<Wheel>; layer: HTMLElement; timer: ReturnType<typeof setTimeout> };

/** The angle between the digits on a wheel. */
const FACE = 36;
/** `cubicOut` in the form an animation takes, so that the digits turn as `flip` moves the cards. */
const EASING = `linear(${Array.from({ length: 21 }, (_, i) => cubicOut(i / 20).toFixed(3)).join()})`;

const rolls = new WeakMap<HTMLElement, Roll>();

/**
 * Turn the digits of the number in `text` from `before` to `after`, each straight to the new digit as on a wheel, up when the number rises. The element's text is already the new one and stays so for assistive technology: a layer over it shows the turning digits and goes when they have landed. A turn that starts in the middle of another goes on from where the wheels are. Without a single whole number in both texts nothing turns.
 * @param text - The element that holds the text alone, a block in a positioned parent with tabular numbers.
 */
export function rollNumber(text: HTMLElement, before: string, after: string, duration: number): void {
  const old = rolls.get(text)?.wheels;
  const [start, end] = [before, after].map((string) => /^(\D*)(\d+)(\D*)$/.exec(string));
  if (!start || !end) return stopRolling(text);

  const [, prefix, digits, suffix] = end;
  const isUp = Number(digits) > Number(start[2]);
  const numWheels = Math.max(start[2].length, digits.length, old?.length ?? 0);
  // From the last digit to the first
  const wheels = Array.from({ length: numWheels }, (_, i) =>
    nextWheel(start[2].at(-1 - i), digits.at(-1 - i), isUp, old?.[i])
  );
  const height = text.offsetHeight;
  stopRolling(text);

  const layer = document.createElement('span');
  layer.setAttribute('aria-hidden', 'true');
  const edge = height * 0.15;
  const fade = `${edge * 1.6}px`;
  layer.style.cssText = `position:absolute;inset-block:${-edge}px;padding-block:${edge}px;right:0;display:flex;direction:ltr;white-space:pre;overflow:hidden;pointer-events:none;mask-image:linear-gradient(transparent,#000 ${fade} calc(100% - ${fade}),transparent)`;
  layer.append(
    drawnText(prefix),
    ...wheels.map((wheel) => startWheel(wheel, height, duration)).toReversed(),
    drawnText(suffix)
  );
  text.parentElement?.append(layer);
  text.style.opacity = '0';
  rolls.set(text, { wheels, layer, timer: setTimeout(() => stopRolling(text), duration) });
}

/** End the turn at once. */
export function stopRolling(text: HTMLElement): void {
  const roll = rolls.get(text);
  if (!roll) return;
  clearTimeout(roll.timer);
  roll.layer.remove();
  text.style.opacity = '';
  rolls.delete(text);
}

/** The turn from `start` to `end`, either of which is missing where its number has fewer digits, or on from where `old` is. */
function nextWheel(start: string | undefined, end: string | undefined, isUp: boolean, old?: Wheel): Wheel {
  const from = old ? positionOf(old) : 0;
  if (start === end) return { from, to: old?.to ?? from, digitAt: old?.digitAt ?? (() => end ?? '') };
  const to = Math.round(from) + (isUp ? 1 : -1);
  return { from, to, digitAt: (place) => (place === to ? (end ?? '') : (old?.digitAt(place) ?? start ?? '')) };
}

function positionOf({ from, to, turn }: Wheel): number {
  const progress = turn?.effect?.getComputedTiming().progress;
  return progress == null ? to : from + (to - from) * progress;
}

function startWheel(wheel: Wheel, height: number, duration: number): HTMLElement {
  const box = document.createElement('span');
  box.style.cssText = `display:block;width:1ch;height:${height}px;perspective:${height * 5}px`;
  const drum = box.appendChild(document.createElement('span'));
  drum.style.cssText = 'display:block;position:relative;height:100%;transform-style:preserve-3d';
  const radius = height / 2 / Math.tan((FACE / 2) * (Math.PI / 180));

  const { from, to, digitAt } = wheel;
  for (let place = Math.floor(Math.min(from, to)); place <= Math.ceil(Math.max(from, to)); place++) {
    const face = drum.appendChild(drawnText(digitAt(place)));
    face.style.cssText = `position:absolute;inset:0;text-align:center;backface-visibility:hidden;transform:rotateX(${-place * FACE}deg) translateZ(${radius}px)`;
  }

  function turnedTo(position: number): string {
    return `translateZ(${-radius}px) rotateX(${position * FACE}deg)`;
  }
  drum.style.transform = turnedTo(to);
  if (from !== to)
    wheel.turn = drum.animate({ transform: [turnedTo(from), turnedTo(to)] }, { duration, easing: EASING });
  return box;
}

/** An element whose text CSS draws, so that the page's own text has the number only once. */
function drawnText(text: string): HTMLElement {
  const element = document.createElement('span');
  element.dataset.text = text;
  element.className = 'before:content-[attr(data-text)]';
  return element;
}

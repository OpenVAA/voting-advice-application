/**
 * `MatchScore`: the digits that turn when the score changes. The page's text is the new score at once, and the turning digits are a layer that assistive technology does not read.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubMatchMedia } from '#lib/testing/matchMedia.ts';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (_key: string, params?: { score: unknown }) => (params ? `${params.score}%` : '') })
}));
stubMatchMedia();
const { default: MatchScore } = await import('./MatchScore.svelte');

const props = $state({ score: 0 });
let progress = 0;
let turns: Array<[string, string]> = [];
let teardown: (() => void) | undefined;

beforeEach(() => {
  vi.useFakeTimers();
  turns = [];
  progress = 0;
  Element.prototype.animate = function (keyframes) {
    const [from, to] = (keyframes as { transform: Array<string> }).transform;
    turns.push([placeOf(from), placeOf(to)]);
    return { effect: { getComputedTiming: () => ({ progress }) } } as unknown as Animation;
  };
});
afterEach(() => {
  teardown?.();
  teardown = undefined;
  vi.useRealTimers();
});

/** The place on the wheel that is in front with the transform. */
function placeOf(transform: string): string {
  return String(Number(/rotateX\((.+)deg\)/.exec(transform)![1]) / 36);
}

function render(score: number) {
  props.score = score;
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(MatchScore, {
    target,
    props: {
      get score() {
        return props.score;
      }
    }
  });
  flushSync();
  teardown = () => {
    void unmount(component);
    target.remove();
  };
  return {
    text: () => target.textContent?.trim(),
    layers: () => target.querySelectorAll('[aria-hidden]').length,
    drawn: () => [...target.querySelectorAll<HTMLElement>('[data-text]')].map(({ dataset }) => dataset.text),
    change(next: number) {
      turns = [];
      props.score = next;
      flushSync();
    }
  };
}

describe('the digits', () => {
  it('do not turn at first', () => {
    const { text, layers } = render(75);
    expect(text()).toBe('75%');
    expect(layers()).toBe(0);
  });

  it('turn on to a longer number, and the layer goes when they have landed', () => {
    const { text, layers, change, drawn } = render(9);
    change(10);
    expect(text()).toBe('10%');
    expect(turns.toSorted()).toEqual([
      ['0', '1'],
      ['0', '1']
    ]);
    // The first digit comes out of nothing, not a zero.
    expect(drawn()).toEqual(['', '', '1', '9', '0', '%']);
    vi.runAllTimers();
    expect(layers()).toBe(0);
  });

  it('turn back to a shorter number', () => {
    const { change, drawn } = render(100);
    change(99);
    expect(turns.toSorted()).toEqual([
      ['0', '-1'],
      ['0', '-1'],
      ['0', '-1']
    ]);
    expect(drawn()).toEqual(['', '', '1', '9', '0', '9', '0', '%']);
  });

  it('go on from where they are when the score changes again', () => {
    const { change, layers, drawn } = render(70);
    change(74);
    expect(turns).toEqual([['0', '1']]);
    progress = 0.75;
    change(71);
    expect(turns).toEqual([['0.75', '0']]);
    // The 4 that was coming is still there to turn away.
    expect(drawn()).toEqual(['', '7', '1', '4', '%']);
    expect(layers()).toBe(1);
  });

  it('leave nothing behind when the score goes in the middle of a turn', () => {
    const { change } = render(70);
    change(74);
    teardown?.();
    teardown = undefined;
    expect(vi.getTimerCount()).toBe(0);
  });
});

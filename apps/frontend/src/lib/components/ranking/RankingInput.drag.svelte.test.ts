/**
 * Dragging in `RankingInput`: a drop that changes the ranking is announced and moves focus to a control of the dropped row; a drop that changes nothing does neither; a locked or disabled input does not drag.
 *
 * jsdom lays nothing out, so each ranked row is given a rectangle 40 px below the previous one, the list one around them and everything else one far below.
 */

import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANNOUNCEMENT_DELAY_MS } from '#lib/components/input/liveAnnouncer.svelte.ts';
import {
  cleanup,
  expectAnnounced,
  msg,
  poolButton,
  rankedLabels,
  renderRanking,
  rowButton,
  settle,
  STATUS
} from './__tests__/rankingTestHarness.svelte';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    locale: 'en',
    locales: ['en'],
    t: (key: string, params?: Record<string, unknown>) => (params ? `${key}:${JSON.stringify(params)}` : key),
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

const ROW_STEP = 40;

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const el = this as HTMLElement;
    if (el.dataset.rankedItem !== undefined)
      return DOMRect.fromRect({ x: 0, y: Number(el.dataset.index) * ROW_STEP, width: 200, height: 32 });
    if (el.dataset.testid === 'ranking-list') {
      const rows = el.querySelectorAll('[data-ranked-item]').length;
      return DOMRect.fromRect({ x: 0, y: 0, width: 200, height: Math.max(rows, 1) * ROW_STEP });
    }
    return DOMRect.fromRect({ x: 0, y: 500, width: 200, height: 32 });
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  expect(document.querySelectorAll('[data-drag-ghost]')).toHaveLength(0);
});

/** The drag handle of the ranked row at `index`. */
function handleOf(root: HTMLElement, index: number): HTMLElement {
  const handle = root.querySelector<HTMLElement>(
    `[data-ranked-item][data-index="${index}"] [data-testid="ranking-drag-handle"]`
  );
  if (!handle) throw new Error(`No handle at ${index}`);
  return handle;
}

/** Press `node`, drag it past the threshold to `y` and release it there. */
async function drag(node: HTMLElement, y: number, pointerType = 'mouse'): Promise<void> {
  const init = { pointerId: 1, pointerType, clientX: 10 };
  node.dispatchEvent(new PointerEvent('pointerdown', { ...init, button: 0, buttons: 1, clientY: 520, bubbles: true }));
  window.dispatchEvent(new PointerEvent('pointermove', { ...init, buttons: 1, clientY: y + 30 }));
  window.dispatchEvent(new PointerEvent('pointermove', { ...init, buttons: 1, clientY: y }));
  window.dispatchEvent(new PointerEvent('pointerup', { ...init, clientY: y }));
  await settle();
}

describe('RankingInput — drag', () => {
  it('adds a pool row dropped at gap 0 first, announces it and focuses its first enabled control', async () => {
    const h = renderRanking({ value: ['a', 'b'] });
    await drag(poolButton(h.root, 'C'), 5);
    expect(h.onChange).toHaveBeenLastCalledWith(['c', 'a', 'b']);
    expect(rankedLabels(h.root)).toEqual(['C', 'A', 'B']);
    expect(document.activeElement).toBe(rowButton(h.root, 'down', 0));
    await expectAnnounced(
      h.root,
      `${msg('components.ranking.added', { option: 'C', rank: 1, count: 3 })} ${msg('components.ranking.complete')}`
    );
  });

  it('moves a ranked row dragged by its handle, announces it and focuses its Move up', async () => {
    const h = renderRanking({ value: ['a', 'b', 'c'] });
    await drag(handleOf(h.root, 0), 110);
    expect(h.onChange).toHaveBeenLastCalledWith(['b', 'c', 'a']);
    expect(document.activeElement).toBe(rowButton(h.root, 'up', 2));
    await expectAnnounced(h.root, msg('components.ranking.moved', { option: 'A', rank: 3, count: 3 }));
  });

  it('focuses Remove when it is the dropped row’s only enabled control', async () => {
    const h = renderRanking({
      options: [
        { id: 'a', label: 'A' },
        { id: 'b', label: 'B' }
      ],
      minSelections: 1
    });
    await drag(poolButton(h.root, 'B'), 5);
    expect(h.value).toEqual(['b']);
    expect(document.activeElement).toBe(rowButton(h.root, 'remove', 0));
  });

  it('changes, announces and focuses nothing on a release at the dragged row’s own gap', async () => {
    const h = renderRanking({ value: ['a', 'b', 'c'] });
    const focused = rowButton(h.root, 'up', 2)!;
    focused.focus();
    vi.useFakeTimers();
    await drag(handleOf(h.root, 1), 45);
    expect(h.onChange).not.toHaveBeenCalled();
    expect(rankedLabels(h.root)).toEqual(['A', 'B', 'C']);
    expect(document.activeElement).toBe(focused);
    vi.advanceTimersByTime(ANNOUNCEMENT_DELAY_MS);
    flushSync();
    expect(h.root.querySelector(STATUS)?.textContent?.trim()).toBe('');
  });

  it('renders the drop cue at the gap under the pointer while dragging', async () => {
    const h = renderRanking({ value: ['a', 'b'] });
    const node = poolButton(h.root, 'C');
    node.dispatchEvent(
      new PointerEvent('pointerdown', {
        pointerId: 1,
        pointerType: 'mouse',
        button: 0,
        buttons: 1,
        clientX: 10,
        clientY: 520,
        bubbles: true
      })
    );
    window.dispatchEvent(
      new PointerEvent('pointermove', { pointerId: 1, pointerType: 'mouse', buttons: 1, clientX: 10, clientY: 5 })
    );
    await settle();
    expect(h.root.querySelectorAll('[data-testid="drop-cue"]')).toHaveLength(1);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await settle();
    expect(h.root.querySelector('[data-testid="drop-cue"]')).toBeNull();
    expect(h.onChange).not.toHaveBeenCalled();
  });

  it('does not drag a disabled input', async () => {
    const h = renderRanking({ disabled: true, value: ['a', 'b'] });
    await drag(poolButton(h.root, 'C'), 5);
    await drag(handleOf(h.root, 1), 5);
    expect(h.onChange).not.toHaveBeenCalled();
    expect(document.querySelectorAll('[data-drag-ghost]')).toHaveLength(0);
  });

  it('does not drag a locked input', async () => {
    const h = renderRanking({ locked: true, value: ['a', 'b'] });
    expect(h.root.querySelector('[data-testid="ranking-drag-handle"]')).toBeNull();
    const row = h.root.querySelector<HTMLElement>('[data-testid="ranking-display"] li:nth-child(2)')!;
    await drag(row.firstElementChild as HTMLElement, 5);
    expect(h.onChange).not.toHaveBeenCalled();
  });
});

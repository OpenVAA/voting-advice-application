/**
 * `RankingDisplay` showing a ranking read-only: the ranked choices in rank order, each with its number, then the choices left unranked on one line, with the range labels given above and below the list. A message is its key followed by its parameters as JSON.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { choices, msg } from './__tests__/rankingTestHarness.svelte';
import type { Id } from '@openvaa/core';
import type { RankingDisplayProps } from './RankingDisplay.type';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: msg })
}));

const { default: RankingDisplay } = await import('./RankingDisplay.svelte');

const OPTIONS = choices(4);
const SEPARATOR = msg('common.multipleAnswerSeparator');

let cleanup: (() => void) | undefined;

afterEach(() => {
  cleanup?.();
  cleanup = undefined;
});

/** Mount the display with choices A–D, the choices of `ids` ranked in that order, and the given props, and return its target. */
function render(ids: Array<Id>, props: Partial<RankingDisplayProps> = {}): HTMLElement {
  const ranked = ids.map((id) => OPTIONS.find((option) => option.id === id)!);
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(RankingDisplay, { target, props: { options: OPTIONS, ranked, ...props } });
  flushSync();
  cleanup = () => {
    unmount(component);
    target.remove();
  };
  return target;
}

function list(target: HTMLElement): HTMLElement {
  return target.querySelector<HTMLElement>('[data-testid="ranking-display"]')!;
}

function items(target: HTMLElement): Array<HTMLLIElement> {
  return [...list(target).querySelectorAll('li')];
}

/** The visible label of each item, in order. */
function labels(target: HTMLElement): Array<string | undefined> {
  return items(target).map((li) => li.querySelector('[data-testid="ranking-display-label"]')?.textContent?.trim());
}

/** The visually hidden number of each item, in order. */
function hiddenNumbers(target: HTMLElement): Array<string | undefined> {
  return items(target).map((li) => li.querySelector('.sr-only')?.textContent?.trim());
}

function unrankedLine(target: HTMLElement): string | undefined {
  return target.querySelector('[data-testid="ranking-display-unranked"]')?.textContent?.trim();
}

describe('RankingDisplay', () => {
  it('lists the ranked choices in rank order with their numbers, then the unranked ones', () => {
    const target = render(['c', 'a']);
    const ol = list(target);
    expect(ol.tagName).toBe('OL');
    expect(ol.getAttribute('role')).toBe('list');
    expect(labels(target)).toEqual(['C', 'A']);
    expect(hiddenNumbers(target)).toEqual(['1', '2']);
    const rankNumbers = items(target).map((li) => li.querySelector('[aria-hidden="true"] > span')?.textContent);
    expect(rankNumbers).toEqual(['1', '2']);
    expect(unrankedLine(target)).toBe(msg('components.ranking.notRankedList', { options: `B${SEPARATOR}D` }));
  });

  /** A DOM without layout cannot show a label wrapping; the page-width check of the end-to-end suite does that. */
  it('lets each ranked label and the unranked line break a word wider than their space', () => {
    const target = render(['c', 'a']);
    for (const li of items(target)) {
      expect(
        li.querySelector('[data-testid="ranking-display-label"]')?.parentElement?.classList.contains('wrap-anywhere')
      ).toBe(true);
    }
    expect(target.querySelector('[data-testid="ranking-display-unranked"]')?.classList.contains('wrap-anywhere')).toBe(
      true
    );
  });

  it('shows no unranked line when every choice is ranked', () => {
    const target = render(['a', 'b', 'c', 'd']);
    expect(labels(target)).toEqual(['A', 'B', 'C', 'D']);
    expect(unrankedLine(target)).toBeUndefined();
  });

  it('numbers the ranked choices in the order given, whatever their order among the options', () => {
    const target = render(['d', 'b']);
    expect(labels(target)).toEqual(['D', 'B']);
    expect(hiddenNumbers(target)).toEqual(['1', '2']);
    expect(unrankedLine(target)).toBe(msg('components.ranking.notRankedList', { options: `A${SEPARATOR}C` }));
  });

  it('lists every choice as unranked when nothing is ranked', () => {
    const target = render([]);
    expect(items(target)).toHaveLength(0);
    expect(unrankedLine(target)).toBe(
      msg('components.ranking.notRankedList', { options: ['A', 'B', 'C', 'D'].join(SEPARATOR) })
    );
  });

  it('passes other attributes to its root element', () => {
    const target = render(['a'], {
      class: 'custom-class',
      'data-testid': 'my-display'
    } as Partial<RankingDisplayProps>);
    const root = target.firstElementChild as HTMLElement;
    expect(root.dataset.testid).toBe('my-display');
    expect(root.classList.contains('custom-class')).toBe(true);
  });

  it('has no WCAG 2.1 A or AA violation', async () => {
    await expectNoAxeViolations(render(['c', 'a']));
    cleanup?.();
    await expectNoAxeViolations(render(['a', 'b', 'c', 'd']));
  });
  describe('range labels', () => {
    const RANGE = { top: 'Most important', bottom: 'Least important' };

    function rangeLabel(target: HTMLElement, end: 'top' | 'bottom'): HTMLElement | null {
      return target.querySelector<HTMLElement>(`[data-testid="ranking-display-range-${end}"]`);
    }

    it('shows the top label above the list and the bottom one below it, before the unranked line', () => {
      const target = render(['c', 'a'], { rangeLabels: RANGE });
      const top = rangeLabel(target, 'top')!;
      const bottom = rangeLabel(target, 'bottom')!;
      const unranked = target.querySelector('[data-testid="ranking-display-unranked"]')!;
      expect(top.textContent?.trim()).toBe(RANGE.top);
      expect(bottom.textContent?.trim()).toBe(RANGE.bottom);
      expect(top.nextElementSibling).toBe(list(target));
      expect(list(target).nextElementSibling).toBe(bottom);
      expect(bottom.nextElementSibling).toBe(unranked);
      for (const label of [top, bottom]) expect(label.classList.contains('small-label')).toBe(true);
    });

    it('shows only the labels given and non-blank', () => {
      const onlyTop = render(['a'], { rangeLabels: { top: RANGE.top } });
      expect(rangeLabel(onlyTop, 'top')).not.toBeNull();
      expect(rangeLabel(onlyTop, 'bottom')).toBeNull();
      cleanup?.();
      const blankTop = render(['a'], { rangeLabels: { top: '', bottom: RANGE.bottom } });
      expect(rangeLabel(blankTop, 'top')).toBeNull();
      expect(rangeLabel(blankTop, 'bottom')).not.toBeNull();
    });

    it('renders the same markup with no label as with none given', () => {
      const html = render(['c', 'a']).innerHTML;
      cleanup?.();
      expect(render(['c', 'a'], { rangeLabels: { top: ' ', bottom: '' } }).innerHTML).toBe(html);
    });

    it('renders a label as text, never as markup', () => {
      const target = render(['a'], { rangeLabels: { bottom: '<b>x</b>' } });
      expect(rangeLabel(target, 'bottom')?.textContent).toBe('<b>x</b>');
      expect(rangeLabel(target, 'bottom')?.querySelector('b')).toBeNull();
    });

    it('has no WCAG 2.1 A or AA violation with labels', async () => {
      await expectNoAxeViolations(render(['c', 'a'], { rangeLabels: RANGE }));
      cleanup?.();
      await expectNoAxeViolations(render([], { rangeLabels: RANGE }));
    });
  });
});

describe('RankingDisplay on a shaded background', () => {
  /** The card of each ranked item: the element holding its label. */
  function cards(target: HTMLElement): Array<HTMLElement> {
    return items(target).map(
      (li) => li.querySelector<HTMLElement>('[data-testid="ranking-display-label"]')!.parentElement!
    );
  }

  it('draws the cards in base-200 by default and in base-100 on a shaded background', () => {
    expect(cards(render(['a'])).every((card) => card.classList.contains('bg-base-200'))).toBe(true);
    cleanup?.();
    expect(cards(render(['a'], { onShadedBg: true })).every((card) => card.classList.contains('bg-base-100'))).toBe(
      true
    );
  });
});

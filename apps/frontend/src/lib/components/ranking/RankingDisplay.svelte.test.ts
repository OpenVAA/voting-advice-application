/**
 * `RankingDisplay` showing a ranking read-only: the ranked choices in rank order, each with its number, then the choices left unranked on one line. A message is its key followed by its parameters as JSON.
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

/** Mount the display with choices A–D and the given props, and return its target. */
function render(answer: Array<Id>, props: Partial<RankingDisplayProps> = {}): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(RankingDisplay, { target, props: { options: OPTIONS, answer, ...props } });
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

  it('shows no unranked line when every choice is ranked', () => {
    const target = render(['a', 'b', 'c', 'd']);
    expect(labels(target)).toEqual(['A', 'B', 'C', 'D']);
    expect(unrankedLine(target)).toBeUndefined();
  });

  it('skips ids that are not among the options and numbers the rest consecutively', () => {
    const target = render(['b', 'x', 'a']);
    expect(labels(target)).toEqual(['B', 'A']);
    expect(hiddenNumbers(target)).toEqual(['1', '2']);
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
});

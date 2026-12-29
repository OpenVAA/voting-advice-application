/**
 * `RankingInput` under its bounds: Remove for a partial ranking, Delete answer for a complete one, the cap, the count sentence, and the locked and disabled states.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  choices,
  cleanup,
  displayLabels,
  expectAnnounced,
  expectFocusOnControl,
  LABEL,
  msg,
  POOL,
  poolButton,
  poolButtons,
  press,
  rankedLabels,
  renderRanking,
  rowButton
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

afterEach(cleanup);

const COUNT = '[data-testid="ranking-count"]';
const CAP = '[data-testid="ranking-cap"]';
const DELETE = '[data-testid="ranking-delete"]';
const DISPLAY = '[data-testid="ranking-display"]';
const DISPLAY_UNRANKED = '[data-testid="ranking-display-unranked"]';

function group(root: HTMLElement): Element {
  const element = root.querySelector('[role="group"]');
  if (!element) throw new Error('No group');
  return element;
}

describe('RankingInput — a complete ranking required', () => {
  it('has rows that only move', () => {
    const { root } = renderRanking({ value: ['b', 'a'] });
    expect(root.querySelectorAll('[data-move]')).toHaveLength(4);
    expect(root.querySelector('[data-remove]')).toBeNull();
    expect(root.querySelector(DELETE)).toBeNull();
  });

  it('has Delete answer once something is ranked when deletable, also when finished', async () => {
    const { root } = renderRanking({ deletable: true, options: choices(2) });
    expect(root.querySelector(DELETE)).toBeNull();
    await press(poolButton(root, 'A'));
    expect(root.querySelector(DELETE)).not.toBeNull();
    await press(poolButton(root, 'B'));
    expect(root.querySelector(DELETE)).not.toBeNull();
  });

  it('empties the ranking on Delete answer, focuses the first pool row and announces it', async () => {
    const h = renderRanking({ deletable: true, value: ['b', 'a'] });
    await press(h.root.querySelector(DELETE));
    expect(h.onChange).toHaveBeenLastCalledWith([]);
    expect(h.value).toEqual([]);
    expect(document.activeElement).toBe(poolButtons(h.root)[0]);
    await expectAnnounced(
      h.root,
      `${msg('components.ranking.cleared')} ${msg('components.ranking.left', { count: 3 })}`
    );
  });
});

describe('RankingInput — a partial ranking allowed', () => {
  it('gives every row a Remove named after the choice, its rank and the label, and has no Delete answer', () => {
    const { root } = renderRanking({ deletable: true, minSelections: 1, value: ['a', 'b'] });
    expect(root.querySelector(DELETE)).toBeNull();
    expect(root.querySelectorAll('[data-remove]')).toHaveLength(2);
    expect(rowButton(root, 'remove', 1)?.getAttribute('aria-label')).toBe(
      msg('components.ranking.rowControl', {
        action: msg('components.ranking.removeOption', { option: 'B' }),
        position: 2,
        count: 3,
        question: LABEL
      })
    );
  });

  it('removes a row, focuses the Remove now at that index, else the previous one, else the first pool row', async () => {
    const h = renderRanking({ minSelections: 1, value: ['a', 'b', 'c'] });
    await press(rowButton(h.root, 'remove', 1));
    expect(h.onChange).toHaveBeenLastCalledWith(['a', 'c']);
    expect(document.activeElement).toBe(rowButton(h.root, 'remove', 1));
    await expectAnnounced(
      h.root,
      `${msg('components.ranking.removed', { option: 'B' })} ${msg('components.ranking.left', { count: 1 })}`
    );
    await press(rowButton(h.root, 'remove', 1));
    expect(rankedLabels(h.root)).toEqual(['A']);
    expect(document.activeElement).toBe(rowButton(h.root, 'remove', 0));
    await press(rowButton(h.root, 'remove', 0));
    expect(h.value).toEqual([]);
    expect(document.activeElement).toBe(poolButtons(h.root)[0]);
    expectFocusOnControl();
  });
});

describe('RankingInput — a ranking of the top 2 of 4', () => {
  it('counts ranks of 2, hides the pool at the cap with a sentence, and brings it back after a removal', async () => {
    const { root } = renderRanking({ options: choices(4), minSelections: 2, maxSelections: 2 });
    await press(poolButton(root, 'C'));
    await expectAnnounced(
      root,
      `${msg('components.ranking.added', { option: 'C', rank: 1, count: 2 })} ${msg('components.ranking.left', { count: 1 })}`
    );
    expect(root.querySelector(CAP)).toBeNull();
    await press(poolButton(root, 'A'));
    await expectAnnounced(
      root,
      `${msg('components.ranking.added', { option: 'A', rank: 2, count: 2 })} ${msg('components.ranking.complete')}`
    );
    expect(root.querySelector(POOL)).toBeNull();
    expect(root.querySelector('[data-testid="ranking-pool"]')).toBeNull();
    const cap = root.querySelector(CAP);
    expect(cap?.textContent?.trim()).toBe(msg('components.ranking.capReached', { count: 2 }));
    expect(group(root).getAttribute('aria-describedby')?.split(' ')).toContain(cap?.id);
    expect(document.activeElement).toBe(rowButton(root, 'up', 1));
    expect(rowButton(root, 'up', 0)?.getAttribute('aria-label')).toBe(
      msg('components.ranking.rowControl', {
        action: msg('components.ranking.moveOptionUp', { option: 'C' }),
        position: 1,
        count: 2,
        question: LABEL
      })
    );
    await press(rowButton(root, 'remove', 0));
    expect(root.querySelector(CAP)).toBeNull();
    expect(poolButtons(root)).toHaveLength(3);
  });
});

describe('RankingInput — a value ranking more choices than the most allowed', () => {
  it('counts ranks of the choices shown, shows no cap sentence and names the bounds while still over them', async () => {
    const { root } = renderRanking({
      options: choices(5),
      minSelections: 1,
      maxSelections: 2,
      value: ['a', 'b', 'c', 'd']
    });
    expect(rankedLabels(root)).toEqual(['A', 'B', 'C', 'D']);
    expect(root.querySelector(CAP)).toBeNull();
    expect(root.querySelector('[data-ranked-item]')?.closest('li')?.firstElementChild?.textContent).toContain('4');
    expect(rowButton(root, 'up', 3)?.getAttribute('aria-label')).toBe(
      msg('components.ranking.rowControl', {
        action: msg('components.ranking.moveOptionUp', { option: 'D' }),
        position: 4,
        count: 4,
        question: LABEL
      })
    );
    await press(rowButton(root, 'remove', 3));
    await expectAnnounced(
      root,
      `${msg('components.ranking.removed', { option: 'D' })} ${msg('components.ranking.rankRange', { min: 1, max: 2 })}`
    );
    await press(rowButton(root, 'remove', 2));
    await expectAnnounced(
      root,
      `${msg('components.ranking.removed', { option: 'C' })} ${msg('components.ranking.complete')}`
    );
    expect(root.querySelector(CAP)?.textContent?.trim()).toBe(msg('components.ranking.capReached', { count: 2 }));
  });
});

describe('RankingInput — the count sentence', () => {
  it.each([
    [{}, msg('components.ranking.rankAll', { count: 5 })],
    [{ minSelections: 3, maxSelections: 3 }, msg('components.ranking.rankTop', { count: 3 })],
    [{ minSelections: 2 }, msg('components.ranking.rankAtLeast', { count: 2 })],
    [{ minSelections: 2, maxSelections: 4 }, msg('components.ranking.rankRange', { min: 2, max: 4 })]
  ])('with bounds %j reads %s, after the caller’s description', (bounds, text) => {
    const { root } = renderRanking({ options: choices(5), describedBy: 'outer', ...bounds });
    const sentence = root.querySelector(COUNT);
    expect(sentence?.textContent?.trim()).toBe(text);
    const ids = ['outer', sentence?.id];
    expect(group(root).getAttribute('aria-describedby')?.split(' ').slice(0, 2)).toEqual(ids);
    for (const button of poolButtons(root)) expect(button.getAttribute('aria-describedby')?.split(' ')).toEqual(ids);
  });

  it('keeps the count sentence in the group’s description when the caller passes aria-describedby', () => {
    const { root } = renderRanking({ 'aria-describedby': 'outer' } as Record<string, unknown>);
    const sentence = root.querySelector(COUNT);
    expect(group(root).getAttribute('aria-describedby')?.split(' ')).toEqual(['outer', sentence?.id]);
  });

  it('is in the warning colour only while asked and the count is outside the bounds', async () => {
    const h = renderRanking({ options: choices(4), minSelections: 2, maxSelections: 3, warnUnmetConstraint: true });
    function sentence(): Element | null {
      return h.root.querySelector(COUNT);
    }
    expect(sentence()?.classList.contains('text-warning')).toBe(true);
    expect(sentence()?.getAttribute('data-unmet')).toBe('true');
    await press(poolButton(h.root, 'A'));
    expect(sentence()?.getAttribute('data-unmet')).toBe('true');
    await press(poolButton(h.root, 'B'));
    expect(sentence()?.classList.contains('text-warning')).toBe(false);
    expect(sentence()?.hasAttribute('data-unmet')).toBe(false);
    h.set({ warnUnmetConstraint: false, value: [] });
    expect(sentence()?.classList.contains('text-warning')).toBe(false);
    expect(sentence()?.hasAttribute('data-unmet')).toBe(false);
    expect(sentence()?.classList.contains('text-secondary')).toBe(true);
  });
});

describe('RankingInput — locked and disabled', () => {
  it('shows a locked ranking as the read-only display, with the unranked choices after it and no control', () => {
    const { root } = renderRanking({ locked: true, value: ['b'] });
    expect(displayLabels(root)).toEqual(['B']);
    expect(root.querySelector(DISPLAY_UNRANKED)?.textContent?.trim()).toBe(
      msg('components.ranking.notRankedList', { options: ['A', 'C'].join(msg('common.multipleAnswerSeparator')) })
    );
    expect(root.querySelector('[data-ranked-item]')).toBeNull();
    expect(root.querySelector('button')).toBeNull();
    expect(root.querySelector('[data-pool-item]')).toBeNull();
    expect(root.querySelector(COUNT)).toBeNull();
  });

  it('gives a locked row its rank in text for assistive technology, in a list with the list role', () => {
    const { root } = renderRanking({ locked: true, value: ['b', 'c'], maxSelections: 2, minSelections: 1 });
    expect(displayLabels(root)).toEqual(['B', 'C']);
    const ranks = [...root.querySelectorAll(`${DISPLAY} li .sr-only`)];
    expect(ranks.map((el) => el.textContent?.trim())).toEqual(['1', '2']);
    for (const el of ranks) expect(el.closest('[aria-hidden="true"]')).toBeNull();
    expect(root.querySelector(DISPLAY)?.getAttribute('role')).toBe('list');
  });

  it('shows no read-only display when not locked, and gives the ranking and the pool the list role', () => {
    const { root } = renderRanking({ value: ['b'] });
    expect(root.querySelector(DISPLAY)).toBeNull();
    expect(root.querySelector('ol')?.getAttribute('role')).toBe('list');
    expect(root.querySelector('[data-testid="ranking-pool"]')?.getAttribute('role')).toBe('list');
  });

  it('disables every button when disabled, and a click changes nothing', async () => {
    const h = renderRanking({ disabled: true, value: ['a'] });
    const buttons = [...h.root.querySelectorAll<HTMLButtonElement>('button')];
    expect(buttons.length).toBeGreaterThan(0);
    for (const button of buttons) expect(button.disabled).toBe(true);
    for (const button of buttons) button.click();
    expect(h.onChange).not.toHaveBeenCalled();
    expect(h.value).toEqual(['a']);
  });
});

describe('RankingInput — the count sentence once complete', () => {
  it('drops the count sentence, and its description, once every choice is ranked', async () => {
    const h = renderRanking({ options: choices(2) });
    expect(h.root.querySelector(COUNT)).not.toBeNull();
    await press(poolButton(h.root, 'A'));
    await press(poolButton(h.root, 'B'));
    expect(h.root.querySelector(COUNT)).toBeNull();
    expect(group(h.root).getAttribute('aria-describedby') ?? '').not.toContain('-count');
  });
});

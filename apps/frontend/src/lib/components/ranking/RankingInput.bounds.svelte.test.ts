/**
 * `RankingInput` under its bounds: Remove for a partial ranking, Start over for a complete one, the cap, the count sentence, and the locked and disabled states.
 */

import { getEffectiveRankingBounds } from '@openvaa/data';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  choices,
  cleanup,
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

const START_OVER = '[data-testid="ranking-start-over"]';
const COUNT = '[data-testid="ranking-count"]';
const CAP = '[data-testid="ranking-cap"]';

function group(root: HTMLElement): Element {
  const element = root.querySelector('[role="group"]');
  if (!element) throw new Error('No group');
  return element;
}

describe('RankingInput — a complete ranking required', () => {
  it('has no Remove, and shows Start over only once something is ranked', async () => {
    const { root } = renderRanking({});
    expect(root.querySelector(START_OVER)).toBeNull();
    await press(poolButton(root, 'A'));
    expect(root.querySelector('[data-remove]')).toBeNull();
    expect(root.querySelector(START_OVER)).not.toBeNull();
  });

  it('clears the ranking on Start over, focuses the first pool row and announces it', async () => {
    const h = renderRanking({ value: ['b', 'a'] });
    await press(h.root.querySelector(START_OVER));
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
  it('gives every row a Remove named after the choice, its rank and the label, and has no Start over', () => {
    const { root } = renderRanking({ min: 1, value: ['a', 'b'] });
    expect(root.querySelectorAll('[data-remove]')).toHaveLength(2);
    expect(rowButton(root, 'remove', 1)?.getAttribute('aria-label')).toBe(
      `${msg('components.ranking.removeOption', { option: 'B' })}, ${msg('components.ranking.rankPosition', { position: 2, count: 3 })}, ${LABEL}`
    );
    expect(root.querySelector(START_OVER)).toBeNull();
  });

  it('removes a row, focuses the Remove now at that index, else the previous one, else the first pool row', async () => {
    const h = renderRanking({ min: 1, value: ['a', 'b', 'c'] });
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
    const { root } = renderRanking({ options: choices(4), min: 2, max: 2 });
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
    expect(rowButton(root, 'up', 0)?.getAttribute('aria-label')).toContain(
      msg('components.ranking.rankPosition', { position: 1, count: 2 })
    );
    await press(rowButton(root, 'remove', 0));
    expect(root.querySelector(CAP)).toBeNull();
    expect(poolButtons(root)).toHaveLength(3);
  });
});

describe('RankingInput — a value ranking more choices than the most allowed', () => {
  it('counts ranks of the choices shown, shows no cap sentence and names the bounds while still over them', async () => {
    const { root } = renderRanking({ options: choices(5), min: 1, max: 2, value: ['a', 'b', 'c', 'd'] });
    expect(rankedLabels(root)).toEqual(['A', 'B', 'C', 'D']);
    expect(root.querySelector(CAP)).toBeNull();
    expect(root.querySelector('[data-ranked-item]')?.closest('li')?.firstElementChild?.textContent).toContain('4');
    expect(rowButton(root, 'up', 3)?.getAttribute('aria-label')).toContain(
      msg('components.ranking.rankPosition', { position: 4, count: 4 })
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
    [{ min: 3, max: 3 }, msg('components.ranking.rankTop', { count: 3 })],
    [{ min: 2 }, msg('components.ranking.rankAtLeast', { count: 2 })],
    [{ min: 2, max: 4 }, msg('components.ranking.rankRange', { min: 2, max: 4 })]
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
    const h = renderRanking({ options: choices(4), min: 2, max: 3, warnUnmetConstraint: true });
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
  it('shows a locked ranking as a static list with the unranked choices after it', () => {
    const { root } = renderRanking({ locked: true, value: ['b'] });
    expect(rankedLabels(root)).toEqual(['B']);
    const row = root.querySelector('[data-ranked-item]')?.closest('li');
    expect(row?.firstElementChild?.textContent?.trim().startsWith('1')).toBe(true);
    expect(root.querySelector('[data-testid="ranking-not-ranked"]')?.textContent?.trim()).toBe(
      msg('components.ranking.notRanked')
    );
    expect(
      [...root.querySelectorAll('[data-testid="ranking-unranked"] li')].map((li) => li.textContent?.trim())
    ).toEqual(['A', 'C']);
    expect(root.querySelector('button')).toBeNull();
    expect(root.querySelector('[data-pool-item]')).toBeNull();
    expect(root.querySelector(COUNT)).toBeNull();
    expect(root.querySelector(START_OVER)).toBeNull();
  });

  it('gives a locked row its rank in text for assistive technology, and every list the list role', () => {
    const { root } = renderRanking({ locked: true, value: ['b', 'c'], max: 2, min: 1 });
    const ranks = [...root.querySelectorAll('[data-ranked-item] [data-testid="ranked-rank"]')];
    expect(ranks.map((el) => el.textContent?.trim())).toEqual([
      `${msg('components.ranking.rankPosition', { position: 1, count: 2 })},`,
      `${msg('components.ranking.rankPosition', { position: 2, count: 2 })},`
    ]);
    for (const el of ranks) {
      expect(el.classList.contains('sr-only')).toBe(true);
      expect(el.closest('[aria-hidden="true"]')).toBeNull();
    }
    expect(root.querySelector('ol')?.getAttribute('role')).toBe('list');
    expect(root.querySelector('[data-testid="ranking-unranked"]')?.getAttribute('role')).toBe('list');
  });

  it('names the rank through the controls only when not locked, and gives the pool the list role', () => {
    const { root } = renderRanking({ value: ['b'] });
    expect(root.querySelector('[data-testid="ranked-rank"]')).toBeNull();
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

describe('getEffectiveRankingBounds — idempotent, so a caller may pass raw or effective bounds', () => {
  it('returns the same bounds for its own result', () => {
    for (const n of [1, 2, 5]) {
      const values = [undefined, ...Array.from({ length: n }, (_, i) => i + 1)];
      for (const min of values)
        for (const max of values) {
          if (min != null && max != null && min > max) continue;
          const e = getEffectiveRankingBounds(n, min, max);
          expect(getEffectiveRankingBounds(n, e.min, e.max)).toEqual(e);
        }
    }
  });
});

/**
 * `RankingInput` with every choice to rank: adding from the pool, the move buttons, their names, the announcements and where focus goes after each action.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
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

describe('RankingInput — ranking from the pool and reordering by button', () => {
  it('renders the pool as native buttons named by the rank they would take and the label, in a group with no heading', () => {
    const { root } = renderRanking({});
    const group = root.querySelector('[role="group"]');
    expect(group?.getAttribute('aria-label')).toBe(LABEL);
    expect(root.querySelector('h1, h2, h3, h4, h5, h6')).toBeNull();
    const pool = poolButtons(root);
    expect(pool.map((b) => b.textContent?.trim())).toEqual(['A', 'B', 'C']);
    for (const button of pool) expect(button.type).toBe('button');
    expect(pool[1].getAttribute('aria-label')).toBe(
      msg('components.ranking.rankOption', { option: 'B', rank: 1, question: LABEL })
    );
  });

  it('ranks a pool row on a click: onChange, the bound value, rank number 1 and the row gone from the pool', async () => {
    const h = renderRanking({});
    await press(poolButton(h.root, 'B'));
    expect(h.onChange).toHaveBeenLastCalledWith(['b']);
    expect(h.value).toEqual(['b']);
    expect(rankedLabels(h.root)).toEqual(['B']);
    const row = h.root.querySelector('[data-ranked-item]')?.closest('li');
    expect(row?.firstElementChild?.textContent?.trim().startsWith('1')).toBe(true);
    expect(poolButtons(h.root).map((b) => b.textContent?.trim())).toEqual(['A', 'C']);
    expect(poolButtons(h.root)[0].getAttribute('aria-label')).toBe(
      msg('components.ranking.rankOption', { option: 'A', rank: 2, question: LABEL })
    );
  });

  it('moves focus to the pool row now at the pressed index, else the previous one, and to Move up after the last add', async () => {
    const { root } = renderRanking({});
    await press(poolButton(root, 'B'));
    expect(document.activeElement).toBe(poolButton(root, 'C'));
    await press(poolButton(root, 'C'));
    expect(document.activeElement).toBe(poolButton(root, 'A'));
    await press(poolButton(root, 'A'));
    expect(root.querySelector(POOL)).toBeNull();
    expect(root.querySelector('[data-testid="ranking-pool"]')).toBeNull();
    expect(document.activeElement).toBe(rowButton(root, 'up', 2));
  });

  it('disables the move buttons at their ends and reorders through onChange', async () => {
    const h = renderRanking({ value: ['a', 'b', 'c'] });
    expect(rowButton(h.root, 'up', 0)?.disabled).toBe(true);
    expect(rowButton(h.root, 'down', 2)?.disabled).toBe(true);
    expect(rowButton(h.root, 'down', 0)?.disabled).toBe(false);
    await press(rowButton(h.root, 'down', 0));
    expect(h.onChange).toHaveBeenLastCalledWith(['b', 'a', 'c']);
    expect(rankedLabels(h.root)).toEqual(['B', 'A', 'C']);
  });

  it('keeps focus on the moved row’s button of the same direction, the same element, as rows are rendered by position', async () => {
    const { root } = renderRanking({ value: ['a', 'b', 'c'] });
    const target = rowButton(root, 'down', 1);
    await press(rowButton(root, 'down', 0));
    expect(document.activeElement).toBe(target);
    expect(rowButton(root, 'down', 1)).toBe(target);
  });

  it('moves focus to the moved row’s other button when the pressed direction is now disabled', async () => {
    const { root } = renderRanking({ value: ['a', 'b', 'c'] });
    await press(rowButton(root, 'up', 1));
    expect(rankedLabels(root)).toEqual(['B', 'A', 'C']);
    expect(document.activeElement).toBe(rowButton(root, 'down', 0));
  });

  it('names each move button after the action, the rank of the count and the label', () => {
    const { root } = renderRanking({ value: ['a', 'b'] });
    expect(rowButton(root, 'up', 1)?.getAttribute('aria-label')).toBe(
      msg('components.ranking.rowControl', {
        action: msg('components.ranking.moveOptionUp', { option: 'B' }),
        position: 2,
        count: 3,
        question: LABEL
      })
    );
    expect(rowButton(root, 'down', 0)?.getAttribute('aria-label')).toBe(
      msg('components.ranking.rowControl', {
        action: msg('components.ranking.moveOptionDown', { option: 'A' }),
        position: 1,
        count: 3,
        question: LABEL
      })
    );
  });

  it('announces an add with the ranks left, and complete once the last is ranked', async () => {
    const { root } = renderRanking({});
    const status = root.querySelector('[data-testid="ranking-status"]');
    expect(status?.getAttribute('aria-live')).toBe('assertive');
    expect(status?.getAttribute('aria-atomic')).toBe('true');
    await press(poolButton(root, 'A'));
    await expectAnnounced(
      root,
      `${msg('components.ranking.added', { option: 'A', rank: 1, count: 3 })} ${msg('components.ranking.left', { count: 2 })}`
    );
    await press(poolButton(root, 'B'));
    await press(poolButton(root, 'C'));
    await expectAnnounced(
      root,
      `${msg('components.ranking.added', { option: 'C', rank: 3, count: 3 })} ${msg('components.ranking.complete')}`
    );
    expect(root.querySelector('[data-testid="ranking-status"]')).toBe(status);
  });

  it('announces a move with the new rank of the count', async () => {
    const { root } = renderRanking({ value: ['a', 'b', 'c'] });
    await press(rowButton(root, 'down', 0));
    await expectAnnounced(root, msg('components.ranking.moved', { option: 'A', rank: 2, count: 3 }));
  });

  it('leaves focus on a control after every action', async () => {
    const { root } = renderRanking({
      options: [
        { id: 'a', label: 'A' },
        { id: 'b', label: 'B' }
      ]
    });
    await press(poolButton(root, 'B'));
    expectFocusOnControl();
    await press(poolButton(root, 'A'));
    expectFocusOnControl();
    await press(rowButton(root, 'up', 1));
    expectFocusOnControl();
    await press(rowButton(root, 'down', 0));
    expectFocusOnControl();
  });
});

/** A DOM without layout cannot show a label wrapping; the page-width check of the end-to-end suite does that. These cases hold that each row's label may break a word wider than the room beside the row's controls, which `wrap-anywhere` allows in a flex row and `break-words` does not. */
describe('RankingInput — a long word in a choice label', () => {
  it('lets the label of a ranked row and of a pool row break anywhere', () => {
    const { root } = renderRanking({ value: ['a'] });
    const ranked = root.querySelector('[data-ranked-item] [data-testid="ranked-label"]');
    expect(ranked?.textContent?.trim()).toBe('A');
    expect(ranked?.classList.contains('wrap-anywhere')).toBe(true);
    const poolLabel = poolButton(root, 'B').querySelector('.wrap-anywhere');
    expect(poolLabel?.textContent?.trim()).toBe('B');
  });
});

/**
 * The `ranking` kind of `Input`: `RankingInput` inside the input's label, info, error, required and lock chrome.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  displayLabels,
  poolButton,
  poolButtons,
  press,
  rankedLabels
} from '../ranking/__tests__/rankingTestHarness.svelte';
import type { InputProps } from './Input.type';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    locale: 'en',
    locales: ['en'],
    t: (key: string) => key,
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

const Input = (await import('./Input.svelte')).default;

const ID = 'subject';
const OPTIONS = [
  { id: 'a', label: 'A' },
  { id: 'b', label: 'B' },
  { id: 'c', label: 'C' }
];
/** The sr-only text of the `required` badge, as the mocked `t` renders it. */
const REQUIRED = 'common.required';
const LOCKED = 'common.locked';

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;

function mountRanking(props: Partial<InputProps> & Record<string, unknown> = {}): {
  focus: () => void;
} {
  target = document.createElement('div');
  document.body.appendChild(target);
  component = mount(Input, {
    target,
    props: { type: 'ranking', label: 'Priorities', id: ID, options: OPTIONS, ...props } as InputProps
  });
  flushSync();
  return component as unknown as { focus: () => void };
}

function describedBy(element: Element): Array<string> {
  return (element.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
}

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

describe('Input of the ranking kind', () => {
  it('puts the label above the input and names the group by it', () => {
    mountRanking();
    const label = target.querySelector(`#${ID}-label`);
    expect(label?.textContent).toBe('Priorities');
    const group = target.querySelector('[role="group"]');
    expect(group?.getAttribute('aria-labelledby')).toBe(`${ID}-label`);
    expect(group?.getAttribute('aria-label')).toBeNull();
    expect(poolButtons(target)).toHaveLength(3);
  });

  it('shows the required badge until every choice is ranked when the ranking must be complete', async () => {
    mountRanking({ required: true, value: [] });
    expect(target.textContent).toContain(REQUIRED);

    await press(poolButton(target, 'B'));
    expect(target.textContent).toContain(REQUIRED);
    await press(poolButton(target, 'A'));
    expect(target.textContent).toContain(REQUIRED);
    await press(poolButton(target, 'C'));

    expect(target.textContent).not.toContain(REQUIRED);
  });

  it('shows the required badge until the fewest choices to rank are ranked', async () => {
    mountRanking({ required: true, value: [], minItems: 2 });
    expect(target.textContent).toContain(REQUIRED);

    await press(poolButton(target, 'B'));
    expect(target.textContent).toContain(REQUIRED);
    await press(poolButton(target, 'A'));

    expect(target.textContent).not.toContain(REQUIRED);
  });

  it('ranks a choice the value repeats once, at its first place', () => {
    mountRanking({ value: ['b', 'a', 'b'] });
    expect(rankedLabels(target)).toEqual(['B', 'A']);
    expect(poolButtons(target).map((b) => b.textContent?.trim())).toEqual(['C']);
  });

  it('shows the lock and the locked rendering with no button when locked', () => {
    mountRanking({ locked: true, value: ['b'] });
    expect(target.textContent).toContain(LOCKED);
    expect(displayLabels(target)).toEqual(['B']);
    expect(target.querySelector('button')).toBeNull();
  });

  it('describes every pool row by the info line and the error, after the caller’s description', () => {
    mountRanking({ info: 'Help.', error: 'Wrong.', 'aria-describedby': 'note' });
    const rows = poolButtons(target);
    expect(rows).toHaveLength(3);
    for (const row of rows) expect(describedBy(row).slice(0, 3)).toEqual(['note', `${ID}-info`, `${ID}-error`]);
  });

  it('passes minItems and maxItems as the bounds: Remove buttons, and the cap after two', async () => {
    mountRanking({ minItems: 1, maxItems: 2 });

    await press(poolButton(target, 'A'));
    expect(target.querySelector('[data-remove][data-index="0"]')).not.toBeNull();
    expect(poolButtons(target)).toHaveLength(2);

    await press(poolButton(target, 'C'));
    expect(poolButtons(target)).toHaveLength(0);
    expect(target.querySelector('[data-testid="ranking-cap"]')).not.toBeNull();
  });

  it('offers Delete answer for a ranking that needs every choice, unless required', () => {
    mountRanking({ value: ['a'] });
    expect(target.querySelector('[data-testid="ranking-delete"]')).not.toBeNull();
    if (component) unmount(component);
    target.remove();
    mountRanking({ value: ['a'], required: true });
    expect(target.querySelector('[data-testid="ranking-delete"]')).toBeNull();
  });

  it('clears the error and calls onChange with the ids on an action', async () => {
    const onChange = vi.fn();
    mountRanking({ error: 'Wrong.', onChange });
    expect(target.querySelector('[data-testid="input-error"]')).not.toBeNull();

    await press(poolButton(target, 'C'));

    expect(onChange).toHaveBeenLastCalledWith(['c']);
    expect(target.querySelector('[data-testid="input-error"]')).toBeNull();
  });

  it.each([
    { onShadedBg: true, shown: 'bg-base-100', other: 'bg-base-200' },
    { onShadedBg: false, shown: 'bg-base-200', other: 'bg-base-100' }
  ])('draws every card in $shown when onShadedBg is $onShadedBg', ({ onShadedBg, shown, other }) => {
    mountRanking({ value: ['a'], onShadedBg });
    const cards = [...target.querySelectorAll('[data-ranked-item], [data-pool-item]')];
    expect(cards).toHaveLength(3);
    for (const card of cards) {
      expect(card.classList.contains(shown)).toBe(true);
      expect(card.classList.contains(other)).toBe(false);
    }
  });

  it('focuses the first pool row on focus()', () => {
    const input = mountRanking({ value: ['a'] });
    input.focus();
    expect(document.activeElement).toBe(poolButton(target, 'B'));
  });

  it('drops a value that is not one of the options, and reads a value that is not an array as none', () => {
    mountRanking({ value: ['c', 'x', 'a'] });
    expect(rankedLabels(target)).toEqual(['C', 'A']);
    unmount(component!);
    target.remove();

    mountRanking({ value: 'a' as unknown as Array<string> });
    expect(rankedLabels(target)).toEqual([]);
    expect(poolButtons(target)).toHaveLength(3);
  });
});

/**
 * Mounting and reading `RankingInput` in the jsdom component tests. A test file that uses it mocks `#lib/contexts/component/index.ts` with a `t` that answers a key followed by its parameters as JSON, so names and announcements can be read back.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { expect, vi } from 'vitest';
import { ANNOUNCEMENT_DELAY_MS } from '#lib/components/input/liveAnnouncer.svelte.ts';
import RankingInput from '../RankingInput.svelte';
import type { Id } from '@openvaa/core';
import type { RankingInputProps } from '../RankingInput.type';

export const LABEL = 'Priorities';

/** Choices `a`, `b`, … labelled `A`, `B`, …. */
export function choices(count: number): Array<{ id: string; label: string }> {
  return Array.from({ length: count }, (_, i) => {
    const letter = String.fromCharCode(97 + i);
    return { id: letter, label: letter.toUpperCase() };
  });
}

/** The answer of the mocked `t`. */
export function msg(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}:${JSON.stringify(params)}` : key;
}

export const POOL = 'button[data-pool-item]';
export const STATUS = '[data-testid="ranking-status"]';

export type Harness = {
  root: HTMLElement;
  /** The value as bound by the caller. */
  readonly value: Array<Id>;
  onChange: ReturnType<typeof vi.fn>;
  /** Change props of the mounted input. */
  set: (props: Partial<RankingInputProps>) => void;
  destroy: () => void;
};

let mounted: Array<() => void> = [];

/** The props a test may set after mounting, besides those it passed. */
const PROP_NAMES = [
  'label',
  'options',
  'value',
  'minSelections',
  'maxSelections',
  'disabled',
  'locked',
  'describedBy',
  'warnUnmetConstraint'
];

/** Mount the input with `value` bound, as a caller's `bind:value` does. */
export function renderRanking(props: Partial<RankingInputProps> & { options?: RankingInputProps['options'] }): Harness {
  const state = $state<Record<string, unknown>>({
    label: LABEL,
    options: choices(3),
    value: [],
    ...props
  });
  const onChange = vi.fn();
  const target = document.createElement('div');
  document.body.appendChild(target);
  // Accessors, as the compiled `bind:value` of a caller passes them: the input writes `value` through the setter.
  const bound = {} as RankingInputProps;
  for (const key of new Set([...PROP_NAMES, ...Object.keys(state)]))
    Object.defineProperty(bound, key, {
      enumerable: true,
      get: () => state[key],
      set: (next: unknown) => (state[key] = next)
    });
  Object.defineProperty(bound, 'onChange', { enumerable: true, value: onChange });
  const component = mount(RankingInput, { target, props: bound });
  flushSync();
  function destroy(): void {
    unmount(component);
    target.remove();
  }
  mounted.push(destroy);
  return {
    root: target,
    get value() {
      return state.value as Array<Id>;
    },
    onChange,
    set: (next) => {
      Object.assign(state, next);
      flushSync();
    },
    destroy
  };
}

/** Unmount everything `renderRanking` mounted. Call in `afterEach`. */
export function cleanup(): void {
  mounted.forEach((destroy) => destroy());
  mounted = [];
}

/** Let an action's awaited focus move run. */
export async function settle(): Promise<void> {
  flushSync();
  await tick();
  await Promise.resolve();
  await tick();
  flushSync();
}

/** Click `button` as a user would, with focus on it first, and let the action settle. */
export async function press(button: Element | null | undefined): Promise<void> {
  if (!(button instanceof HTMLElement)) throw new Error('No button to press');
  button.focus();
  button.click();
  await settle();
}

export function poolButtons(root: HTMLElement): Array<HTMLButtonElement> {
  return [...root.querySelectorAll<HTMLButtonElement>(POOL)];
}

export function poolButton(root: HTMLElement, label: string): HTMLButtonElement {
  const button = poolButtons(root).find((b) => b.textContent?.trim() === label);
  if (!button) throw new Error(`No pool row ${label}`);
  return button;
}

/** The labels of the ranked rows, in order. */
export function rankedLabels(root: HTMLElement): Array<string | undefined> {
  return [...root.querySelectorAll('[data-ranked-item] [data-testid="ranked-label"]')].map((el) =>
    el.textContent?.trim()
  );
}

/** The labels of the ranked choices of a read-only `RankingDisplay`, such as a locked input's, in order. */
export function displayLabels(root: HTMLElement): Array<string | undefined> {
  return [...root.querySelectorAll('[data-testid="ranking-display"] [data-testid="ranking-display-label"]')].map((el) =>
    el.textContent?.trim()
  );
}

/** A ranked row's control: `up`, `down` or `remove`. */
export function rowButton(root: HTMLElement, kind: 'up' | 'down' | 'remove', index: number): HTMLButtonElement | null {
  const selector = kind === 'remove' ? '[data-remove]' : `[data-move="${kind}"]`;
  return root.querySelector<HTMLButtonElement>(`${selector}[data-index="${index}"]`);
}

/** Wait for the live region to read `text`. */
export async function expectAnnounced(root: HTMLElement, text: string): Promise<void> {
  await vi.waitFor(() => expect(root.querySelector(STATUS)?.textContent?.trim()).toBe(text), {
    timeout: ANNOUNCEMENT_DELAY_MS + 1000
  });
}

/** Focus is on a control: neither on the page body nor on a heading. */
export function expectFocusOnControl(): void {
  const active = document.activeElement;
  expect(active).not.toBe(document.body);
  expect(active?.tagName).not.toMatch(/^H[1-6]$/);
  expect(['BUTTON', 'INPUT']).toContain(active?.tagName);
}

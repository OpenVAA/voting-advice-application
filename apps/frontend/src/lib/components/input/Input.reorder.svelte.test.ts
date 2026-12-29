/**
 * The move controls of an ordered `select-multiple` `Input`: which selected rows get a Move up and a Move down button, what a move hands `onChange`, where focus goes after a move and what the live region says.
 *
 * The mocked `t` answers a key followed by its parameters as JSON, so the buttons' names and the announcement can be read back.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ANNOUNCEMENT_DELAY_MS } from './liveAnnouncer.svelte';
import type { InputProps } from './Input.type';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    locale: 'en',
    locales: ['en'],
    t: (key: string, params?: Record<string, unknown>) => (params ? `${key}:${JSON.stringify(params)}` : key),
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

const Input = (await import('./Input.svelte')).default;

const LABEL = 'Languages';
const OPTIONS = [
  { id: 'a', label: 'A' },
  { id: 'b', label: 'B' },
  { id: 'c', label: 'C' }
];
const UP = '[data-testid="input-option-move-up"]';
const DOWN = '[data-testid="input-option-move-down"]';
const STATUS = '[data-testid="input-option-status"]';

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

function render(props: Partial<InputProps> & { onChange?: (value: unknown) => void }): HTMLElement {
  target = document.createElement('div');
  document.body.appendChild(target);
  component = mount(Input, {
    target,
    props: { type: 'select-multiple', ordered: true, label: LABEL, options: OPTIONS, ...props } as InputProps
  });
  flushSync();
  return target;
}

/** The labels of the selected rows, in order. */
function selectedLabels(): Array<string | undefined> {
  return [...target.querySelectorAll(UP)].map((button) =>
    button.closest('[data-ranked-item]')?.querySelector('[data-testid="input-option-selected"]')?.textContent?.trim()
  );
}

/** The move button of one selected option. */
function moveButton(direction: 'up' | 'down', option: string): HTMLButtonElement {
  const button = [...target.querySelectorAll<HTMLButtonElement>(direction === 'up' ? UP : DOWN)].find(
    (b) => b.getAttribute('aria-label') === nameOf(direction, option)
  );
  if (!button) throw new Error(`No Move ${direction} button of ${option}`);
  return button;
}

/** The name of a move button: the action on the option, its position of the count and the input's label. */
function nameOf(direction: 'up' | 'down', option: string): string {
  const key = direction === 'up' ? 'components.input.moveOptionUp' : 'components.input.moveOptionDown';
  return `${key}:${JSON.stringify({ option, position: positionName(option), field: LABEL })}`;
}

/** The name of an option's position, read from the selected rows as rendered now. */
function positionName(option: string): string {
  const labels = [...target.querySelectorAll('[data-testid="input-option-selected"]')].map((span) =>
    span.textContent?.trim()
  );
  return `components.input.itemPosition:${JSON.stringify({
    position: String(labels.indexOf(option) + 1),
    count: String(labels.length)
  })}`;
}

/** The selected rows' elements, in document order. A browser drops the focus of an element whose row is moved in the document, and a screen reader then announces the page. */
function selectedRows(): Array<Element | null> {
  return [...target.querySelectorAll('[data-testid="input-option-selected"]')].map((span) => span.parentElement);
}

/** Let the part's awaited focus move run. */
async function settle(): Promise<void> {
  flushSync();
  await tick();
  await Promise.resolve();
  flushSync();
}

describe('Input select-multiple — the move controls of an ordered choice', () => {
  it('gives each selected value a Move up and a Move down button named after it, its position and the label, disabled at the ends', () => {
    render({ value: ['a', 'b', 'c'] });
    expect(target.querySelectorAll(UP)).toHaveLength(3);
    expect(target.querySelectorAll(DOWN)).toHaveLength(3);
    expect(moveButton('up', 'A').disabled).toBe(true);
    expect(moveButton('down', 'A').disabled).toBe(false);
    expect(moveButton('up', 'C').disabled).toBe(false);
    expect(moveButton('down', 'C').disabled).toBe(true);
  });

  it('moves a value up on a click, hands the new order to onChange, keeps focus on its button and announces it', async () => {
    const onChange = vi.fn();
    render({ value: ['a', 'b', 'c'], onChange });
    const status = target.querySelector(STATUS);
    expect(status?.getAttribute('aria-live')).toBe('assertive');
    const button = moveButton('up', 'C');
    button.focus();
    const rows = selectedRows();
    button.click();
    await settle();
    expect(onChange).toHaveBeenLastCalledWith(['a', 'c', 'b']);
    expect(selectedLabels()).toEqual(['A', 'C', 'B']);
    expect(document.activeElement).toBe(moveButton('up', 'C'));
    expect(selectedRows()).toEqual(rows);
    // The region rendered from the start is written once focus has moved.
    expect(target.querySelector(STATUS)).toBe(status);
    expect(status?.textContent).toBe('');
    await vi.waitFor(
      () =>
        expect(status?.textContent).toBe(
          `components.input.optionMoved:${JSON.stringify({ option: 'C', position: '2', count: '3' })}`
        ),
      { timeout: ANNOUNCEMENT_DELAY_MS + 1000 }
    );
  });

  it('moves focus to the other button when the pressed one is disabled after the move', async () => {
    const onChange = vi.fn();
    render({ value: ['a', 'b', 'c'], onChange });
    moveButton('up', 'B').click();
    await settle();
    expect(onChange).toHaveBeenLastCalledWith(['b', 'a', 'c']);
    expect(moveButton('up', 'B').disabled).toBe(true);
    expect(document.activeElement).toBe(moveButton('down', 'B'));
  });

  it('moves a value down on a click and keeps focus on its Move down button', async () => {
    const onChange = vi.fn();
    render({ value: ['a', 'b', 'c'], onChange });
    const button = moveButton('down', 'A');
    button.focus();
    button.click();
    await settle();
    expect(onChange).toHaveBeenLastCalledWith(['b', 'a', 'c']);
    expect(document.activeElement).toBe(moveButton('down', 'A'));
  });

  it.each([
    ['an unordered choice', { ordered: false, value: ['a', 'b'] }],
    ['a locked input', { locked: true, value: ['a', 'b'] }],
    ['a single selected value', { value: ['a'] }]
  ])('shows no move button for %s', (_, props) => {
    render(props as Partial<InputProps>);
    expect(target.querySelector(UP)).toBeNull();
    expect(target.querySelector(DOWN)).toBeNull();
  });
});

/**
 * How a screen reader tells the rows of a multi-text `Input` apart, and where focus goes when a row is moved or removed.
 *
 * The rows are rendered by position, so after a move the button that was pressed belongs to whichever row now holds that position: pressing it again would move the other row back. Focus therefore follows the moved row.
 *
 * The mocked `t` answers a key followed by its parameters as JSON, so names and announcements can be read back.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ANNOUNCEMENT_DELAY_MS } from './liveAnnouncer.svelte';
import type { InputProps } from './Input.type';

const { i18n } = vi.hoisted(() => ({
  i18n: { locale: 'en', locales: ['en', 'fi'] as ReadonlyArray<string> }
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    get locale() {
      return i18n.locale;
    },
    get locales() {
      return i18n.locales;
    },
    t: (key: string, params?: Record<string, unknown>) => (params ? `${key}:${JSON.stringify(params)}` : key),
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

const Input = (await import('./Input.svelte')).default;

const ID = 'subject';
const LABEL = 'Links';
const ROW = '[data-testid="multiple-text-row"]';
const UP = '[data-testid="multiple-text-move-up"]';
const DOWN = '[data-testid="multiple-text-move-down"]';
const REMOVE = '[data-testid="multiple-text-remove"]';
const STATUS = '[data-testid="multiple-text-status"]';

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

function render(props: Partial<InputProps> & { onChange?: (value: unknown) => void }): void {
  target = document.createElement('div');
  document.body.appendChild(target);
  component = mount(Input, {
    target,
    props: { type: 'multiple-text', id: ID, label: LABEL, ...props } as InputProps
  });
  flushSync();
}

function rows(): Array<HTMLInputElement> {
  return [...target.querySelectorAll<HTMLInputElement>(ROW)];
}

function button(selector: string, index: number): HTMLButtonElement {
  return target.querySelectorAll<HTMLButtonElement>(selector)[index];
}

/** The name `aria-labelledby` gives `element`: the text of each element it names, joined by a space. */
function labelledName(element: Element): string {
  return (element.getAttribute('aria-labelledby') ?? '')
    .split(/\s+/)
    .map((id) => target.querySelector(`#${CSS.escape(id)}`)?.textContent?.trim())
    .join(' ');
}

function position(position: number, count: number): string {
  return `components.input.itemPosition:${JSON.stringify({ position: String(position), count: String(count) })}`;
}

async function settle(): Promise<void> {
  flushSync();
  await tick();
  await Promise.resolve();
  flushSync();
}

async function expectAnnounced(text: string): Promise<void> {
  await vi.waitFor(() => expect(target.querySelector(STATUS)?.textContent).toBe(text), {
    timeout: ANNOUNCEMENT_DELAY_MS + 1000
  });
}

describe('Input multiple-text — telling the rows apart', () => {
  it('names each field by the label and its position of the count', () => {
    render({ value: ['x', 'y', 'z'] });

    expect(rows().map(labelledName)).toEqual([
      `${LABEL} ${position(1, 3)}`,
      `${LABEL} ${position(2, 3)}`,
      `${LABEL} ${position(3, 3)}`
    ]);
  });

  it('names each field of a multilingual row by its language too', () => {
    render({ type: 'multiple-text-multilingual', value: [{ en: 'x' }, { en: 'y' }] } as Partial<InputProps>);

    expect(labelledName(rows()[1])).toBe(`${LABEL} lang.en ${position(2, 2)}`);
  });

  it('names each row’s buttons by their action and the row’s position', () => {
    render({ value: ['x', 'y'] });

    expect(button(UP, 1).getAttribute('aria-label')).toBe(
      `components.multipleTextInput.moveUp:${JSON.stringify({ position: position(2, 2) })}`
    );
    expect(button(DOWN, 0).getAttribute('aria-label')).toBe(
      `components.multipleTextInput.moveDown:${JSON.stringify({ position: position(1, 2) })}`
    );
    expect(button(REMOVE, 1).getAttribute('aria-label')).toBe(
      `components.multipleTextInput.remove:${JSON.stringify({ position: position(2, 2) })}`
    );
  });
});

describe('Input multiple-text — focus after a move', () => {
  it('follows the moved row to its button of the same direction, and announces the row by its text and its new position', async () => {
    const onChange = vi.fn();
    render({ value: ['x', 'y', 'z'], onChange });
    button(UP, 2).focus();

    button(UP, 2).click();
    await settle();

    expect(onChange).toHaveBeenLastCalledWith(['x', 'z', 'y']);
    expect(document.activeElement).toBe(button(UP, 1));
    await expectAnnounced(
      `components.multipleTextInput.namedItemMoved:${JSON.stringify({ text: 'z', position: '2', count: '3' })}`
    );

    // Pressed again, the same row moves on rather than back.
    (document.activeElement as HTMLButtonElement).click();
    await settle();

    expect(onChange).toHaveBeenLastCalledWith(['z', 'x', 'y']);
  });

  it('goes to the moved row’s other button when the pressed one is disabled at the end', async () => {
    render({ value: ['x', 'y', 'z'] });
    button(DOWN, 1).focus();

    button(DOWN, 1).click();
    await settle();

    expect(rows().map((row) => row.value)).toEqual(['x', 'z', 'y']);
    expect(button(DOWN, 2).disabled).toBe(true);
    expect(document.activeElement).toBe(button(UP, 2));
  });
});

describe('Input multiple-text — focus after a removal', () => {
  it('goes to the previous row’s Remove button and announces the removed row by its text', async () => {
    const onChange = vi.fn();
    render({ value: ['x', 'y', 'z'], onChange });
    button(REMOVE, 2).focus();

    button(REMOVE, 2).click();
    await settle();

    expect(onChange).toHaveBeenLastCalledWith(['x', 'y']);
    expect(document.activeElement).toBe(button(REMOVE, 1));
    await expectAnnounced(`components.multipleTextInput.namedItemRemoved:${JSON.stringify({ text: 'z' })}`);
  });

  it('announces a removed row with no text by its position', async () => {
    render({ value: ['x', 'y', ''] });

    button(REMOVE, 2).click();
    await settle();

    await expectAnnounced(`components.multipleTextInput.itemRemoved:${JSON.stringify({ position: '3' })}`);
  });

  it('goes to the previous row’s Remove button when a middle row is removed', async () => {
    render({ value: ['x', 'y', 'z'] });

    button(REMOVE, 1).click();
    await settle();

    expect(rows().map((row) => row.value)).toEqual(['x', 'z']);
    expect(document.activeElement).toBe(button(REMOVE, 0));
  });

  it('goes to the field of the row that remains when it cannot be removed', async () => {
    render({ value: ['x', 'y'] });

    button(REMOVE, 0).click();
    await settle();

    expect(rows().map((row) => row.value)).toEqual(['y']);
    expect(document.activeElement).toBe(rows()[0]);
  });
});

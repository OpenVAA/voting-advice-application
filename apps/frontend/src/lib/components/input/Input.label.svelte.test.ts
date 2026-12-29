/**
 * Where `Input` shows its label, its badges and its language labels: the label above the input by default and only as the placeholder with `hideLabel`, the badges after the label or inside the field, and the language labels inside the fields.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InputProps } from './Input.type';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    locale: 'en',
    locales: ['en', 'fi'],
    t: (key: string) => key,
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

const Input = (await import('./Input.svelte')).default;

const ID = 'field';
const LABEL = 'Name';

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;

function render(props: Partial<InputProps>): void {
  target = document.createElement('div');
  document.body.appendChild(target);
  component = mount(Input, { target, props: { type: 'text', id: ID, label: LABEL, ...props } as InputProps });
  flushSync();
}

/** The label's element, which holds the badges as well while the label is shown. */
function labelBox(): HTMLElement {
  return target.querySelector<HTMLElement>(`#${ID}-label`)!.parentElement!;
}

function control(): HTMLInputElement {
  return target.querySelector<HTMLInputElement>(`#${ID}`)!;
}

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target.remove();
});

describe('the label', () => {
  it('is above the input, names it and holds the badges', () => {
    render({ value: '', required: true, placeholder: 'Ada' });

    expect(control().labels?.[0].textContent).toBe(LABEL);
    expect(labelBox().classList.contains('sr-only')).toBe(false);
    expect(labelBox().compareDocumentPosition(control()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(labelBox().textContent).toContain('common.required');
    expect(control().placeholder).toBe('Ada');
  });

  it('takes the warning colour only while a required input is empty', () => {
    render({ value: '', required: true });
    expect(labelBox().classList.contains('text-warning')).toBe(true);
    unmount(component!);
    render({ value: 'Ada', required: true });
    expect(labelBox().classList.contains('text-warning')).toBe(false);
  });

  it('is only the placeholder with `hideLabel`, still names the input, and leaves the badges to the field', () => {
    render({ value: '', required: true, hideLabel: true, placeholder: 'Ada' });

    expect(labelBox().classList.contains('sr-only')).toBe(true);
    expect(control().labels?.[0].textContent).toBe(LABEL);
    expect(control().placeholder).toBe(LABEL);
    expect(labelBox().textContent).not.toContain('common.required');
    expect(control().parentElement?.textContent).toContain('common.required');
  });
});

describe('joined password fields', () => {
  it.each([
    ['below', 'rounded-b-none', 'rounded-t-none'],
    ['above', 'rounded-t-none', 'rounded-b-none']
  ] as const)('have square corners only %s', (joinedSide, square, round) => {
    render({ type: 'password', value: '', hideLabel: true, joinedSide });
    expect(control().classList.contains(square)).toBe(true);
    expect(control().classList.contains(round)).toBe(false);
  });
});

describe('the language label', () => {
  it('is shown inside each field of a short multilingual input once the translations are', () => {
    render({ type: 'text-multilingual', value: { en: 'x' } });
    function label(locale: string): Element | null {
      return target.querySelector(`#${ID}-label-${locale}`);
    }
    expect(label('en')?.classList.contains('sr-only')).toBe(true);
    expect(label('fi')).toBeNull();

    target.querySelector<HTMLElement>('[data-testid="multilingual-toggle"]')?.click();
    flushSync();

    for (const locale of ['en', 'fi']) expect(label(locale)?.classList.contains('absolute')).toBe(true);
  });
});

describe('the boolean kind', () => {
  it('says its state in words after the switch', () => {
    render({ type: 'boolean', value: false });
    expect(control().nextElementSibling?.textContent).toBe('common.answer.no');
    control().click();
    flushSync();
    expect(control().nextElementSibling?.textContent).toBe('common.answer.yes');
  });

  it('says neither yes nor no while it has no value', () => {
    render({ type: 'boolean', value: undefined });
    expect(control().nextElementSibling?.textContent).toBe('common.missingAnswer');
  });
});

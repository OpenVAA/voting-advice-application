/**
 * The language list: the languages are chosen from the pool and kept in its order, one of them is the default, and the default moves when its language is taken away.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';

const context = {
  locale: 'en',
  locales: ['en'],
  t: (key: string, payload?: Record<string, unknown>) => (payload?.language ? `${key}:${payload.language}` : key),
  translate: (value: unknown) => (typeof value === 'string' ? value : ''),
  darkMode: false
};
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => context }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));

const { LanguagesField } = await import('./index');

const POOL = [
  { code: 'en', name: 'English' },
  { code: 'fi', name: 'Finnish' },
  { code: 'sv', name: 'Swedish' }
];

let component: ReturnType<typeof mount> | undefined;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.replaceChildren();
});

function render(locales: Array<string>, defaultLocale: string) {
  const onChange = vi.fn();
  component = mount(LanguagesField, {
    target: document.body,
    props: { label: 'Languages', pool: POOL, locales, defaultLocale, onChange, testId: 'languages' }
  });
  flushSync();
  return onChange;
}

function radios(): Array<HTMLInputElement> {
  return [...document.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
}

describe('LanguagesField', () => {
  it('shows a Default radio on each chosen language, checked on the default, when there are several', async () => {
    render(['en', 'fi'], 'fi');
    expect(radios().map(({ value, checked }) => [value, checked])).toEqual([
      ['en', false],
      ['fi', true]
    ]);
    expect(new Set(radios().map(({ name }) => name)).size).toBe(1);
    await expectNoAxeViolations(document.body);
  });

  it('shows no radio for a single language', () => {
    render(['en'], 'en');
    expect(radios()).toEqual([]);
  });

  it('makes a language the default when its radio is chosen', () => {
    const onChange = render(['en', 'fi'], 'en');
    radios()[1].click();
    flushSync();
    expect(onChange).toHaveBeenLastCalledWith({ locales: ['en', 'fi'], defaultLocale: 'fi' });
    expect(radios().map(({ checked }) => checked)).toEqual([false, true]);
  });

  it('moves the default to the first language left when the default is taken away', () => {
    const onChange = render(['en', 'fi', 'sv'], 'en');
    const remove = document.querySelector<HTMLButtonElement>('[data-ranked-item] button')!;
    remove.click();
    flushSync();
    expect(onChange).toHaveBeenLastCalledWith({ locales: ['fi', 'sv'], defaultLocale: 'fi' });
  });
});

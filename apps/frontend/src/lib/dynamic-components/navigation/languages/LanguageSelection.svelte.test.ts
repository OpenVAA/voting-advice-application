/**
 * The language switcher, mounted for real against a fake app context, under a project whose default is Finnish.
 *
 * It offers exactly the context's locales, each item a link to the current page in that locale by the project's routing (the default served without a prefix), the current locale's item disabled, and it renders nothing when one locale is offered. Every item reloads the document, so the HTML root's routing is refreshed with the page.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setDefaultLocale, setProjectLocales } from '#lib/i18n/init.ts';
import { page } from '$app/state';

/** What the fake app context answers with. Each case sets it before it mounts the switcher. */
const context = vi.hoisted(() => ({ locales: ['fi', 'en'] as Array<string>, locale: 'fi' }));

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t: (key: string) => key,
    locales: context.locales,
    get locale() {
      return context.locale;
    }
  })
}));

vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({ navigation: { close: () => undefined } })
}));

const LanguageSelection = (await import('./LanguageSelection.svelte')).default;

let mounted: ReturnType<typeof mount> | undefined;

/**
 * Mount the switcher on `/results`.
 * @returns The element it is mounted in.
 */
function mountSwitcher(): HTMLElement {
  page.url = new URL('http://localhost/results');
  const target = document.createElement('div');
  document.body.appendChild(target);
  mounted = mount(LanguageSelection, { target });
  flushSync();
  return target;
}

/**
 * The switcher's item for a locale.
 * @param target - The element the switcher is mounted in.
 * @param locale - The locale.
 * @returns The item.
 */
function item(target: HTMLElement, locale: string): HTMLAnchorElement {
  const found = [...target.querySelectorAll('a')].find((a) => a.textContent?.includes(`lang.${locale}`));
  expect(found, `the item of ${locale}`).toBeDefined();
  return found!;
}

beforeEach(() => {
  setDefaultLocale('fi');
  setProjectLocales(['fi', 'sv', 'en']);
});

afterEach(() => {
  if (mounted) unmount(mounted);
  mounted = undefined;
  document.body.innerHTML = '';
  setDefaultLocale(undefined);
  setProjectLocales(undefined);
  context.locales = ['fi', 'en'];
  context.locale = 'fi';
});

describe('LanguageSelection', () => {
  it('offers exactly the context locales, the default without a prefix and the current one disabled', () => {
    const target = mountSwitcher();
    expect(target.querySelectorAll('a')).toHaveLength(2);
    expect(item(target, 'fi').getAttribute('aria-disabled')).toBe('true');
    expect(item(target, 'en').getAttribute('href')).toBe('/en/results');
    expect(item(target, 'en').getAttribute('aria-disabled')).toBeNull();
  });

  it('links the default locale to the unprefixed page', () => {
    context.locale = 'en';
    const target = mountSwitcher();
    expect(item(target, 'fi').getAttribute('href')).toBe('/results');
    expect(item(target, 'en').getAttribute('aria-disabled')).toBe('true');
  });

  it('reloads the document from every item', () => {
    const target = mountSwitcher();
    for (const locale of ['fi', 'en']) expect(item(target, locale).hasAttribute('data-sveltekit-reload')).toBe(true);
  });

  it('renders nothing when one locale is offered', () => {
    context.locales = ['fi'];
    const target = mountSwitcher();
    expect(target.querySelector('[data-testid="lang-selector"]')).toBeNull();
    expect(target.querySelectorAll('a')).toHaveLength(0);
  });
});

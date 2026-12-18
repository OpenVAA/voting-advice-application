/**
 * `AppLogo`, mounted against a fake app context, for which logo it shows: the backend's publisher logo, otherwise the static `staticSettings.publisherLogo`, otherwise the OpenVAA logo; for how the browser is left to pick the light or dark file by `prefers-color-scheme`; and for the `alt` text each tier gives.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as AppShared from '@openvaa/app-shared';

type Logo = { url?: string; urlDark?: string; byLocale?: Record<string, { url: string; urlDark?: string }> };

const { box, context } = vi.hoisted(() => {
  const box = {
    publisherLogo: undefined as Logo | undefined,
    publisherName: undefined as string | undefined,
    staticLogo: undefined as Logo | undefined,
    locale: 'en'
  };
  const context = {
    t: (key: string) => key,
    get locale() {
      return box.locale;
    },
    appCustomization: {
      get current() {
        return { publisherLogo: box.publisherLogo, publisherName: box.publisherName };
      }
    }
  };
  return { box, context };
});

vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('@openvaa/app-shared', async (importActual) => {
  const actual = await importActual<typeof AppShared>();
  return {
    ...actual,
    staticSettings: {
      ...actual.staticSettings,
      get publisherLogo() {
        return box.staticLogo;
      }
    }
  };
});

const AppLogo = (await import('./AppLogo.svelte')).default;

describe('AppLogo — the logo tier, its dark version and its alt text', () => {
  let target: HTMLElement;
  let component: ReturnType<typeof mount> | undefined;

  beforeEach(() => {
    target = document.createElement('div');
    document.body.appendChild(target);
    box.publisherLogo = undefined;
    box.publisherName = undefined;
    box.staticLogo = undefined;
    box.locale = 'en';
  });

  afterEach(() => {
    if (component) unmount(component);
    component = undefined;
    target.remove();
  });

  function render(props: Record<string, unknown> = {}): HTMLImageElement | null {
    component = mount(AppLogo, { target, props });
    flushSync();
    return target.querySelector('img');
  }

  it('shows the publisher logo over the static logo', () => {
    box.publisherLogo = { url: '/db.png' };
    box.staticLogo = { url: '/static.png' };
    expect(render()?.getAttribute('src')).toBe('/db.png');
  });

  it('offers a dark file through a source the browser picks in the dark scheme', () => {
    box.publisherLogo = { url: '/db.png', urlDark: '/db-dark.png' };
    const img = render();
    const source = target.querySelector('picture > source');
    expect(source?.getAttribute('media')).toBe('(prefers-color-scheme: dark)');
    expect(source?.getAttribute('srcset')).toBe('/db-dark.png');
    expect(img?.parentElement?.tagName).toBe('PICTURE');
    expect(img?.getAttribute('src')).toBe('/db.png');
  });

  it('swaps the schemes for an inverse logo: the dark file in the light scheme, the light file in the dark one', () => {
    box.publisherLogo = { url: '/db.png', urlDark: '/db-dark.png' };
    const img = render({ inverse: true });
    const source = target.querySelector('picture > source');
    expect(source?.getAttribute('media')).toBe('(prefers-color-scheme: light)');
    expect(source?.getAttribute('srcset')).toBe('/db-dark.png');
    expect(img?.getAttribute('src')).toBe('/db.png');
  });

  it('shows a logo with no dark file as a plain image in both schemes, without an invert filter', () => {
    box.publisherLogo = { url: '/db.png' };
    const img = render({ inverse: true });
    expect(target.querySelector('picture')).toBeNull();
    expect(target.querySelector('source')).toBeNull();
    expect(img?.getAttribute('src')).toBe('/db.png');
    expect(target.innerHTML).not.toContain('invert');
  });

  it('gives the static logo the same dark source', () => {
    box.staticLogo = { url: '/static.png', urlDark: '/static-dark.png' };
    const img = render();
    const source = target.querySelector('picture > source');
    expect(source?.getAttribute('media')).toBe('(prefers-color-scheme: dark)');
    expect(source?.getAttribute('srcset')).toBe('/static-dark.png');
    expect(img?.getAttribute('src')).toBe('/static.png');
  });

  it("shows the static logo's replacement for the current locale, with its own dark file only", () => {
    box.staticLogo = {
      url: '/static.png',
      urlDark: '/static-dark.png',
      byLocale: { sv: { url: '/static-sv.png' } }
    };
    box.locale = 'sv';
    const img = render();
    expect(target.querySelector('picture')).toBeNull();
    expect(img?.getAttribute('src')).toBe('/static-sv.png');
  });

  it('shows the default static logo for a locale with no replacement', () => {
    box.staticLogo = { url: '/static.png', byLocale: { sv: { url: '/static-sv.png' } } };
    box.locale = 'fi';
    expect(render()?.getAttribute('src')).toBe('/static.png');
  });

  it('shows a static logo with no dark file as a plain image', () => {
    box.staticLogo = { url: '/static.png' };
    const img = render();
    expect(target.querySelector('picture')).toBeNull();
    expect(img?.getAttribute('src')).toBe('/static.png');
  });

  it('falls through to the static logo when the publisher logo has no url', () => {
    box.publisherLogo = {};
    box.staticLogo = { url: '/static.png' };
    expect(render()?.getAttribute('src')).toBe('/static.png');
  });

  it('shows the OpenVAA logo when neither logo is set', async () => {
    expect(render()).toBeNull();
    await vi.waitFor(() => expect(target.querySelector('svg')).not.toBeNull());
  });

  it('names a static logo with the application name when nothing else names it', () => {
    box.staticLogo = { url: '/static.png' };
    expect(render()?.getAttribute('alt')).toBe('dynamic.appName');
  });

  it('names a static logo with the publisher name when there is one', () => {
    box.staticLogo = { url: '/static.png' };
    box.publisherName = 'Pub';
    expect(render()?.getAttribute('alt')).toBe('Pub');
  });

  it('names a static logo with the alt prop when it is given', () => {
    box.staticLogo = { url: '/static.png' };
    box.publisherName = 'Pub';
    expect(render({ alt: 'Given' })?.getAttribute('alt')).toBe('Given');
  });

  it('keeps the empty alt of a publisher logo with no publisher name', () => {
    box.publisherLogo = { url: '/db.png' };
    box.staticLogo = { url: '/static.png' };
    expect(render()?.getAttribute('alt')).toBe('');
  });
});

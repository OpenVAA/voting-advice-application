/**
 * `AppLogo`, mounted against a fake app context, for which logo it shows: the project's app-customization `publisherLogo`, otherwise the OpenVAA logo; for which file it shows of a logo with or without a dark version; and for the `alt` text each logo gives.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as AppShared from '@openvaa/app-shared';

type Logo = { url?: string; urlDark?: string; alt?: string };

const { box, context } = vi.hoisted(() => {
  const box = {
    publisherLogo: undefined as Logo | undefined,
    publisherName: undefined as string | undefined,
    dark: false
  };
  const context = {
    t: (key: string) => key,
    appCustomization: {
      get current() {
        return { publisherLogo: box.publisherLogo, publisherName: box.publisherName };
      }
    }
  };
  return { box, context };
});

vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
// The settings object carries a `publisherLogo` the component must not read.
vi.mock('@openvaa/app-shared', async (importActual) => {
  const actual = await importActual<typeof AppShared>();
  return {
    ...actual,
    staticSettings: { ...actual.staticSettings, publisherLogo: { url: '/static.png', urlDark: '/static-dark.png' } }
  };
});

const AppLogo = (await import('./AppLogo.svelte')).default;

describe('AppLogo — the project logo or the OpenVAA logo, its dark version and its alt text', () => {
  let target: HTMLElement;
  let component: ReturnType<typeof mount> | undefined;

  beforeEach(() => {
    target = document.createElement('div');
    document.body.appendChild(target);
    box.publisherLogo = undefined;
    box.publisherName = undefined;
    box.dark = false;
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

  async function openVAALogoTitle(): Promise<string | null | undefined> {
    await vi.waitFor(() => expect(target.querySelector('svg')).not.toBeNull());
    return target.querySelector('svg title')?.textContent;
  }

  it('shows the light file of a project logo in light mode', () => {
    box.publisherLogo = { url: '/db.png', urlDark: '/db-dark.png' };
    expect(render()?.getAttribute('src')).toBe('/db.png');
  });

  it('shows the dark file of a project logo in dark mode', () => {
    box.publisherLogo = { url: '/db.png', urlDark: '/db-dark.png' };
    box.dark = true;
    expect(render()?.getAttribute('src')).toBe('/db-dark.png');
  });

  it('shows the dark file of an inverse project logo in light mode', () => {
    box.publisherLogo = { url: '/db.png', urlDark: '/db-dark.png' };
    expect(render({ inverse: true })?.getAttribute('src')).toBe('/db-dark.png');
  });

  it('shows a logo with no dark version as it is in dark mode', () => {
    box.publisherLogo = { url: '/db.png' };
    const img = render();
    expect(target.querySelector('source')).toBeNull();
    expect(img?.getAttribute('src')).toBe('/db.png');
    expect(target.innerHTML).not.toContain('invert');
  });

  it('shows a logo with no dark version as it is with inverse', () => {
    box.publisherLogo = { url: '/db.png' };
    expect(render({ inverse: true })?.getAttribute('src')).toBe('/db.png');
    expect(target.firstElementChild?.getAttribute('class') ?? '').not.toMatch(/invert/);
  });

  it('shows the OpenVAA logo with its own title when there is no project logo', async () => {
    expect(render()).toBeNull();
    expect(await openVAALogoTitle()).toBe('common.openVAA');
  });

  it('shows the OpenVAA logo even when the app-shared settings object carries an extra publisherLogo', async () => {
    box.dark = true;
    expect(render()).toBeNull();
    expect(await openVAALogoTitle()).toBe('common.openVAA');
  });

  it('shows the OpenVAA logo when the project logo has no url', async () => {
    box.publisherLogo = {};
    expect(render()).toBeNull();
    expect(await openVAALogoTitle()).toBe('common.openVAA');
  });

  it('names a project logo with the publisher name', () => {
    box.publisherLogo = { url: '/db.png' };
    box.publisherName = 'Pub';
    expect(render()?.getAttribute('alt')).toBe('Pub');
  });

  it('names a project logo with the alt prop when it is given', () => {
    box.publisherLogo = { url: '/db.png' };
    box.publisherName = 'Pub';
    expect(render({ alt: 'Given' })?.getAttribute('alt')).toBe('Given');
  });

  it('keeps the empty alt of a project logo with no publisher name', () => {
    box.publisherLogo = { url: '/db.png' };
    expect(render()?.getAttribute('alt')).toBe('');
  });

  it('keeps the empty alt when the stored logo has an alt of its own', () => {
    box.publisherLogo = { url: '/db.png', alt: 'Stored alt' };
    expect(render()?.getAttribute('alt')).toBe('');
  });
});

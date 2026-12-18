/**
 * The Admin App login page, mounted for real against a fake admin context, for its hero: the project's admin poster pair with its alt, or the default poster, decorative, when the project has none.
 *
 * Messages are their keys, and a route is the JSON of what it was asked for.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppCustomization } from '#lib/contexts/app/appCustomization.type.ts';

/** The customization the fake context answers with. */
const customization: { current: AppCustomization } = { current: {} };

const context = {
  t: (key: string) => key,
  getRoute: { current: (options: unknown) => JSON.stringify(options) },
  appCustomization: customization,
  get appSettings() {
    return { projectClosed: false };
  }
};

vi.mock('#lib/contexts/admin/index.ts', () => ({ getAdminContext: () => context }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, locale: 'en', darkMode: false })
}));
vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({
    video: { hasContent: false },
    setRouteTitle: () => undefined,
    pageStyles: { use: () => undefined }
  })
}));

// jsdom ships no `window.matchMedia`, and `svelte/motion` reads it when the `#layouts/main` barrel loads the header. The stub answers "no preference".
if (typeof window.matchMedia !== 'function') {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false
    })
  });
}

const LoginPage = (await import('./+page.svelte')).default;

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  customization.current = {};
});

function render(): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(LoginPage, { target, props: { data: {}, form: null } as never });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

describe('the admin login hero', () => {
  it("shows the project's admin poster, its dark variant by colour scheme and its alt", () => {
    customization.current = {
      adminPoster: { url: 'https://x/a.png', urlDark: 'https://x/a-dark.png', alt: 'Admin poster' }
    };
    const target = render();
    const img = target.querySelector('picture img');
    expect(img?.getAttribute('src')).toBe('https://x/a.png');
    expect(img?.getAttribute('alt')).toBe('Admin poster');
    const source = target.querySelector('picture source');
    expect(source?.getAttribute('media')).toBe('(prefers-color-scheme: dark)');
    expect(source?.getAttribute('srcset')).toBe('https://x/a-dark.png');
  });

  it('shows the default admin poster, decorative and with no dark variant, when the project has none', () => {
    const target = render();
    const img = target.querySelector('picture img');
    expect(img?.getAttribute('src')).toBe('/images/hero-admin.png');
    expect(img?.getAttribute('alt')).toBe('');
    expect(target.querySelector('picture source')).toBeNull();
  });
});

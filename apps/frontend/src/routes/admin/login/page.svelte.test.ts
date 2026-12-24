/**
 * The Admin App login page's message, mounted for real: it is the kit's status banner, an alert mounted before any message, which the heading names by its sentence alone, that can be dismissed and that comes back on the next refusal even with the same sentence.
 *
 * It also holds the page's hero: the project's admin poster pair with its alt, or the default poster, decorative, when the project has none.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Component } from 'svelte';
import type { AppCustomization } from '#lib/contexts/app/appCustomization.type.ts';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

/** The customization the fake context answers with. */
const customization: { current: AppCustomization } = { current: {} };

const context = {
  t,
  appCustomization: customization,
  getRoute: { current: () => '/admin/login' },
  appSettings: { projectClosed: false },
  darkMode: false,
  get locale() {
    return 'en';
  }
};

const mocks = vi.hoisted(() => ({
  /** The enhance callback of the login form. */
  submit: undefined as undefined | ((input: unknown) => unknown)
}));

vi.mock('#lib/contexts/admin/index.ts', () => ({ getAdminContext: () => context }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    t,
    locale: 'en',
    locales: ['en'],
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));
vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({ pageStyles: { use: () => undefined }, topBarSettings: { use: () => undefined } })
}));
vi.mock('#layouts/main/index.ts', () => ({
  MainContent: (
    anchor: unknown,
    props: {
      hero?: (anchor: unknown) => void;
      heading?: (anchor: unknown) => void;
      children?: (anchor: unknown) => void;
    }
  ) => {
    props.hero?.(anchor);
    props.heading?.(anchor);
    props.children?.(anchor);
  }
}));
vi.mock('#lib/dynamic-components/footer/index.ts', () => ({ Footer: () => undefined }));
vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/admin/login') } }));
vi.mock('$app/forms', () => ({
  applyAction: vi.fn(),
  enhance: (_form: HTMLFormElement, submit: (input: unknown) => unknown) => {
    mocks.submit = submit;
    return { destroy: () => undefined };
  }
}));

const Page = (await import('./+page.svelte')).default;

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  mocks.submit = undefined;
  customization.current = {};
});

function render(signedOutReason?: string): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const mounted = mount(Page as Component<never>, {
    target,
    props: { data: { signedOutReason }, form: null } as never
  });
  flushSync();
  teardown.push(() => {
    unmount(mounted);
    target.remove();
  });
  return target;
}

function notice(target: HTMLElement): HTMLElement {
  return target.querySelector<HTMLElement>('[data-testid="admin-login-notice"]')!;
}

/** Post the form and answer it with a refusal of `status`. */
async function refuse(status: number): Promise<void> {
  const callback = (await mocks.submit!({})) as (input: unknown) => Promise<void>;
  await callback({ result: { type: 'failure', status }, update: async () => undefined });
  await tick();
  flushSync();
}

describe('the admin login page message', () => {
  it('is an alert mounted before any message', () => {
    const target = render();
    expect(notice(target).getAttribute('role')).toBe('alert');
    expect(notice(target).textContent?.trim()).toBe('');
  });

  it('shows why the page was opened, names it as the heading description by its sentence alone, and can be dismissed', () => {
    const target = render('loggedOutElsewhere');
    const heading = target.querySelector('h1')!;
    const describedBy = document.getElementById(heading.getAttribute('aria-describedby')!)!;
    expect(notice(target).contains(describedBy)).toBe(true);
    expect(describedBy.textContent?.trim()).not.toBe('');
    expect(describedBy.querySelector('button')).toBeNull();

    target.querySelector<HTMLButtonElement>('[data-testid="admin-login-notice-dismiss"]')!.click();
    flushSync();
    expect(notice(target).querySelector('[data-testid="admin-login-notice-dismiss"]')).toBeNull();
    expect(document.getElementById(heading.getAttribute('aria-describedby')!)?.textContent).toBe('');
  });

  it('shows the same refusal again after a dismissal', async () => {
    const target = render();
    await refuse(400);
    expect(notice(target).textContent).toContain('error.wrongEmailOrPassword');
    target.querySelector<HTMLButtonElement>('[data-testid="admin-login-notice-dismiss"]')!.click();
    flushSync();
    expect(notice(target).textContent).not.toContain('error.wrongEmailOrPassword');
    await refuse(400);
    expect(notice(target).textContent).toContain('error.wrongEmailOrPassword');
  });
});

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

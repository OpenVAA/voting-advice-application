/**
 * The Admin App login page's message, mounted for real: it is the kit's status banner, an alert mounted before any message, which the heading names by its sentence alone, that can be dismissed and that comes back on the next refusal even with the same sentence.
 *
 * It also holds the page's hero: the project's admin poster pair with its alt, or the default poster, decorative, when the project has none; and its partner logos.
 *
 * A sign-in on the central host, whose page has no project, leaves by a full load; on a project's host it is one client-side navigation.
 *
 * The page's support button opens the support form. On the central host the page has no project, so the real dialog, mounted beside the page as the root layout mounts it, offers only the email to the static address.
 */

import { staticSettings } from '@openvaa/app-shared';
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { BOT_CHECK_FIELD } from '#lib/botCheck/index.ts';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import type { Component } from 'svelte';
import type { AppCustomization } from '#lib/contexts/app/appCustomization.type.ts';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

/** The customization the fake context answers with. */
const customization: { current: AppCustomization } = { current: {} };

/** The opener of the support dialog, a writable handle as the app context holds it. */
const openSupportModal = {
  value: undefined as ((input?: unknown) => void) | undefined,
  get current() {
    return this.value;
  },
  set(value: ((input?: unknown) => void) | undefined) {
    this.value = value;
  }
};

const context = {
  t,
  appCustomization: customization,
  appType: { current: 'admin' },
  openSupportModal,
  getRoute: { current: () => '/admin/login' },
  appSettings: { projectClosed: false },
  darkMode: false,
  get locale() {
    return 'en';
  }
};

const mocks = vi.hoisted(() => ({
  /** The enhance callback of the login form. */
  submit: undefined as undefined | ((input: unknown) => unknown),
  applyAction: vi.fn(),
  takeBotCheckToken: vi.fn<() => Promise<string | undefined>>(async () => undefined),
  leaveByFullLoad: vi.fn(async () => undefined),
  /** The page's data, which names the project a case renders the page for. */
  pageData: { projectId: null as string | null }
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
vi.mock('#lib/components/preventNavigation/navigationGuards.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  leaveByFullLoad: mocks.leaveByFullLoad
}));
vi.mock('$app/state', () => ({
  page: {
    url: new URL('http://localhost/admin/login'),
    route: { id: '/admin/login' },
    params: {},
    data: mocks.pageData
  }
}));
vi.mock('#lib/botCheck/index.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  takeBotCheckToken: mocks.takeBotCheckToken
}));

vi.mock('$app/forms', () => ({
  applyAction: mocks.applyAction,
  enhance: (_form: HTMLFormElement, submit: (input: unknown) => unknown) => {
    mocks.submit = submit;
    return { destroy: () => undefined };
  }
}));

/** The project of a page on a project's host. */
const PROJECT = '00000000-0000-0000-0000-000000000001';

const Page = (await import('./+page.svelte')).default;
const { SupportModal } = await import('#lib/dynamic-components/support/index.ts');

beforeAll(() => polyfillDialogs());

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  mocks.submit = undefined;
  customization.current = {};
  mocks.applyAction.mockClear();
  mocks.leaveByFullLoad.mockClear();
  openSupportModal.value = undefined;
  delete document.body.dataset.projectId;
  sessionStorage.clear();
});

/** Mount a component into a new element of the body. */
function mountInto(component: Component<never>, props: Record<string, unknown>): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const mounted = mount(component, { target, props: props as never });
  flushSync();
  teardown.push(() => {
    unmount(mounted);
    target.remove();
  });
  return target;
}

/** Mount the page for a project, or for the central host, which has none, with `null`. */
function render(signedOutReason?: string, projectId: string | null = PROJECT): HTMLElement {
  mocks.pageData.projectId = projectId;
  const target = document.body.appendChild(document.createElement('div'));
  const mounted = mount(Page as Component<never>, {
    target,
    props: { data: { signedOutReason, projectId }, form: null } as never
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

describe('the admin login bot check', () => {
  it.each([422, 503])('says that the check failed for a refusal with %i', async (status) => {
    const target = render();
    await refuse(status);
    expect(notice(target).textContent).toContain('common.botCheck.failed');
  });

  it('posts the token of the check', async () => {
    mocks.takeBotCheckToken.mockResolvedValueOnce('token');
    render();
    const formData = new FormData();
    await mocks.submit!({ formData });
    expect(formData.get(BOT_CHECK_FIELD)).toBe('token');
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

describe('the admin login partner logos', () => {
  it("shows the project's partner logos when it has any, and no list when it has none", () => {
    customization.current = { partnerLogos: [{ id: 'eu', url: '/eu.png', alt: 'Co-funded by the European Union' }] };
    const target = render();
    expect(target.querySelectorAll('[data-testid="voter-home-partner-logo"]')).toHaveLength(1);
    expect(target.querySelector('[data-testid="voter-home-partner-logo"] img')?.getAttribute('alt')).toBe(
      'Co-funded by the European Union'
    );
    customization.current = {};
    expect(render().querySelector('[data-testid="voter-home-partner-logos"]')).toBeNull();
  });
});

describe('a sign-in that succeeded', () => {
  const RESULT = { type: 'redirect', status: 303, location: '/en/admin' };

  /** Post the form and answer it with the redirect of a sign-in. */
  async function signIn(): Promise<void> {
    const callback = (await mocks.submit!({})) as (input: unknown) => Promise<void>;
    await callback({ result: RESULT, update: async () => undefined });
  }

  it('leaves a page with no project by a full load of the address it leads to', async () => {
    render(undefined, null);
    await signIn();
    expect(mocks.leaveByFullLoad.mock.calls).toEqual([[RESULT.location]]);
    expect(mocks.applyAction).not.toHaveBeenCalled();
  });

  it('is followed by a client-side navigation on a page with a project', async () => {
    render();
    await signIn();
    expect(mocks.applyAction.mock.calls).toEqual([[RESULT]]);
    expect(mocks.leaveByFullLoad).not.toHaveBeenCalled();
  });
});

describe('the admin login page’s support', () => {
  it('offers a button below the form that opens the support form with the sign-in failure', () => {
    const open = vi.fn();
    openSupportModal.value = open;
    const target = render();

    const support = target.querySelector<HTMLElement>('[data-testid="contestant-contact-support"]')!;
    expect(support.tagName).toBe('BUTTON');
    expect(support.getAttribute('type')).toBe('button');
    expect(support.closest('form')).toBeNull();
    expect(target.querySelector('[href^="mailto:"]')).toBeNull();
    support.click();
    expect(open).toHaveBeenCalledOnce();
    expect(open).toHaveBeenCalledWith({ failure: 'sign-in' });
  });

  it('on the central host, with no project, opens a form that says it cannot file and offers only the email to the static address', () => {
    const dialog = mountInto(SupportModal as Component<never>, {});
    const target = render(undefined, null);

    target.querySelector<HTMLElement>('[data-testid="contestant-contact-support"]')!.click();
    flushSync();

    const form = dialog.querySelector<HTMLElement>('[data-testid="support-form"]');
    expect(form).not.toBeNull();
    expect(form!.querySelector('[data-testid="support-error"]')?.textContent).toContain('support.error.noProject');
    const mailtos = [...dialog.querySelectorAll<HTMLAnchorElement>('[href^="mailto:"]')];
    expect(mailtos).toHaveLength(1);
    expect(mailtos[0].getAttribute('href')!.startsWith(`mailto:${staticSettings.admin.email}?`)).toBe(true);
  });
});

describe('the Voter App button', () => {
  it.each([
    [PROJECT, true],
    [null, false]
  ])('is offered only on a host that serves a project (%s)', (projectId, offered) => {
    expect(render(undefined, projectId).textContent?.includes('contestantApp.common.voterApp')).toBe(offered);
  });
});

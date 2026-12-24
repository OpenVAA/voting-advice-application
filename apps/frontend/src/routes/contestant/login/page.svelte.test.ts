/**
 * The login screen, mounted for real against a fake contestant context.
 *
 * The fake context is the shared `fakeContestantContext`. Its `t` returns its key, its `getRoute` builds routes with the real `buildRoute` over the stubbed page's address, as the real one does, and its `appSettings` and `answersLocked` are reactive behind getters, as the real accessors are. Assertions are on the DOM rather than on component state.
 *
 * What this file holds:
 *
 * 1. **The frame** — the screen's marker and what it states about itself, a heading that can take focus and holds the app's name, and no field.
 * 2. **The entries** — "Sign in with email" always, "Register" exactly when a registration mode is listed, each a link that works with no script.
 * 2b. **Signing in with the identity provider** — offered while the provider's mode is served, locked answers included; a post of the sign-in intent to the authorize endpoint, and the departure it answers.
 * 3. **While answers are locked** — the sentence, and no "Register".
 * 4. **The notice** — a sentence for each reason a visitor is sent here with, from the address bar or from the page's load, and nothing for any other text in the address bar; the heading names it as its description while it is shown.
 * 5. **A deep link's target** — carried on by the first entry as it is, and by nothing else.
 * 6. **The links under the entries** — the help page, and the voter app where it is accessible.
 * 7. **Support** — reached through the help page: the screen has no support button of its own.
 */

import { log } from '@openvaa/app-shared';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeContestantContext } from '#lib/contexts/contestant/contestantContext.testUtils.svelte.ts';
import { buildRoute } from '#lib/routes/index.ts';
import { page } from '$app/state';
import type { AppCustomization } from '#lib/contexts/app/appCustomization.type.ts';
import type { RouteOptions } from '#lib/routes/index.ts';

const { goto, leaveByFullLoad, openSupportModal } = vi.hoisted(() => ({
  goto: vi.fn(),
  leaveByFullLoad: vi.fn(),
  openSupportModal: vi.fn()
}));

// The other members stay the resolvable stubs: components the page reaches import them too.
vi.mock('$app/navigation', async (importOriginal) => ({ ...(await importOriginal<object>()), goto }));

// The document's `location` cannot be replaced here, so the departure is observed at the module that performs it.
vi.mock('#lib/components/preventNavigation/navigationGuards.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  leaveByFullLoad
}));

type Modes = Array<'identity_provider' | 'email' | 'code'>;

/** The settings the fake context answers with, as the facts the cases vary. */
const DEFAULT_SETTINGS = {
  entityTypes: ['candidate', 'organization'] as Array<'candidate' | 'organization'>,
  candidate: ['email', 'code'] as Modes,
  organization: [] as Modes,
  answersLocked: false,
  projectClosed: true
};

/** The customization the fake context answers with. */
const customization: { current: AppCustomization } = { current: {} };

const { context, box } = fakeContestantContext(DEFAULT_SETTINGS, (held) => ({
  getRoute: { current: (options: RouteOptions) => buildRoute(options, { params: {}, url: page.url }) },
  appCustomization: customization,
  darkMode: false,
  get appSettings() {
    const settings = held.current;
    return {
      contestantApp: {
        servedEntityTypes: Object.fromEntries(
          settings.entityTypes.map((entityType) => [entityType, { registrationModes: settings[entityType] }])
        )
      },
      projectClosed: settings.projectClosed,
      access: { contestantEditing: settings.answersLocked ? 'locked' : 'open' }
    };
  }
}));

vi.mock('#lib/contexts/contestant/index.ts', () => ({ getContestantContext: () => context }));

// The app half the support block reads: the Contestant App, with the opener of the support dialog.
vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t: (key: string) => key,
    appCustomization: { current: {} },
    appType: { current: 'contestant' },
    getRoute: { current: (options: RouteOptions) => buildRoute(options, { params: {} }) },
    openSupportModal: { current: openSupportModal }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({
    video: { hasContent: false },
    setRouteTitle: () => undefined,
    pageStyles: { use: () => undefined }
  })
}));

// jsdom ships no `window.matchMedia`, and `svelte/motion` reads it when it is imported. The page reaches it through the `#layouts/main` barrel, so without this the file fails at import. The stub answers "no preference".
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

const FRAME = '[data-testid="contestant-login"]';
const SIGN_IN = '[data-testid="login-sign-in-link"]';
const REGISTER = '[data-testid="login-register-link"]';
const NOTICE = '[data-testid="login-notice"]';
const LOCKED_INFO = '[data-testid="login-answers-locked-info"]';
const HELP = '[data-testid="login-help-link"]';
const VOTER_APP = '[data-testid="login-voter-app-link"]';
const PROVIDER_SIGN_IN = '[data-testid="login-identity-provider-sign-in"]';

const AUTHORIZE_ENDPOINT = '/api/oidc/authorize';
const AUTHORIZE_URL = 'https://provider.example/authorize?request=signed';

const fetchMock = vi.fn();

/** A response of the authorize endpoint. */
function answer(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/** Let the press's promises settle and the DOM follow. */
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
  flushSync();
}

const LOGIN_ADDRESS = 'http://localhost/en/contestant/login';
const SIGN_IN_ROUTE = buildRoute({ route: 'ContestantAppLoginEmail' }, { params: {} });
const REGISTER_ROUTE = buildRoute({ route: 'ContestantAppRegister' }, { params: {} });

let teardown: Array<() => void> = [];

/** Set the address the stubbed `page` answers with. The application's type narrows the pathname to the route tree, which the stub's plain member does not. */
function setAddress(address: string): void {
  (page as unknown as { url: URL }).url = new URL(address);
}

beforeEach(() => {
  box.current = DEFAULT_SETTINGS;
  customization.current = {};
  setAddress(LOGIN_ADDRESS);
  goto.mockResolvedValue(undefined);
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockResolvedValue(answer(200, { authorizeUrl: AUTHORIZE_URL }));
  // Every message shown is also logged as an error: keep the log out of the test output.
  vi.spyOn(log, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  setAddress('http://localhost/');
  vi.restoreAllMocks();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

/** What the page's server load answers. */
type LoadData = { signedOutReason?: string };

/**
 * Mount the page without running its effects, as the server's markup is before the page's script has run.
 * @param data - What the page's server load answered.
 * @returns The element the page was mounted into.
 */
function renderUnmounted(data: LoadData = {}): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(LoginPage, { target, props: { data } as never });
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

/**
 * Mount the page and run its effects, as when its script has loaded.
 * @param data - What the page's server load answered.
 */
function render(data: LoadData = {}): HTMLElement {
  const target = renderUnmounted(data);
  flushSync();
  return target;
}

function one<TElement extends HTMLElement = HTMLElement>(target: ParentNode, selector: string): TElement {
  const found = target.querySelectorAll<TElement>(selector);
  expect(found.length, `exactly one ${selector} should be rendered`).toBe(1);
  return found[0];
}

/** The label of a button: its text, as a user reads it. */
function labelOf(button: HTMLElement): string | undefined {
  return one(button, '.uc-first').textContent?.trim();
}

/** The sentence of an inline message, without the emoji before it. */
function messageOf(message: HTMLElement): string | undefined {
  return message.textContent?.replace('dynamic.error.heroEmoji', '').trim();
}

/** The page's one assertive live region, which holds the notice and is rendered whether or not there is one. */
function noticeRegion(target: ParentNode): HTMLElement {
  const region = one(target, '[aria-live="assertive"]');
  expect(region.getAttribute('aria-atomic')).toBe('true');
  return region;
}

/** Whether `first` stands before `second` in the document. */
function precedes(first: Node, second: Node): boolean {
  return (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
}

describe('the frame', () => {
  it('carries the marker of the screen and says what it offers', () => {
    const target = render();
    const frame = one(target, FRAME);
    expect(frame.getAttribute('data-register-offered')).toBe('true');
    expect(frame.getAttribute('data-answers-locked')).toBe('false');
  });

  it("has one heading that can take focus and holds the app's name", () => {
    const target = render();
    const heading = one(target, 'h1');
    expect(heading.getAttribute('tabindex')).toBe('-1');
    expect(heading.textContent?.trim()).toBe('dynamic.contestantAppName.candidateAndOrganization');
    heading.focus();
    expect(document.activeElement).toBe(heading);
  });

  it('names the app after the entity types the project serves', () => {
    box.set({ entityTypes: ['organization'] });
    const target = render();
    expect(one(target, 'h1').textContent?.trim()).toBe('dynamic.contestantAppName.organization');
  });

  it('holds no form and no field', () => {
    const target = render();
    expect(target.querySelector('form')).toBeNull();
    expect(target.querySelector('input, textarea, select')).toBeNull();
  });

  it('shows the contestant poster in its own content', () => {
    const target = render();
    expect(target.querySelector('picture img')?.getAttribute('src')).toBe('/images/hero-contestant.png');
    expect(target.querySelector('header img')).toBeNull();
  });

  it('keeps the default poster decorative', () => {
    const target = render();
    expect(target.querySelector('picture img')?.getAttribute('alt')).toBe('');
  });

  it("describes the project's contestant poster with its alt", () => {
    customization.current = { contestantPoster: { url: '/branded.png', alt: 'The branded poster' } };
    const target = render();
    const img = target.querySelector('picture img');
    expect(img?.getAttribute('src')).toBe('/branded.png');
    expect(img?.getAttribute('alt')).toBe('The branded poster');
  });

  it("shows the project's dark contestant poster by colour scheme, and no dark variant by default", () => {
    customization.current = { contestantPoster: { url: '/branded.png', urlDark: '/branded-dark.png' } };
    const target = render();
    const source = target.querySelector('picture source');
    expect(source?.getAttribute('media')).toBe('(prefers-color-scheme: dark)');
    expect(source?.getAttribute('srcset')).toBe('/branded-dark.png');
    customization.current = {};
    const plain = render();
    expect(plain.querySelector('picture source')).toBeNull();
  });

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

describe('the entries', () => {
  it('offers both as links, sign-in first, with "Or" between them', () => {
    const target = render();
    const signIn = one<HTMLAnchorElement>(target, SIGN_IN);
    const register = one<HTMLAnchorElement>(target, REGISTER);
    expect(signIn.tagName).toBe('A');
    expect(signIn.getAttribute('href')).toBe(SIGN_IN_ROUTE);
    expect(labelOf(signIn)).toBe('contestantApp.login.signInWithEmail');
    expect(register.tagName).toBe('A');
    expect(register.getAttribute('href')).toBe(REGISTER_ROUTE);
    expect(labelOf(register)).toBe('contestantApp.register.register');

    const divider = one(target, '.divider');
    expect(divider.textContent?.trim()).toBe('common.or');
    expect(precedes(signIn, divider), '"Or" follows the sign-in entry').toBe(true);
    expect(precedes(divider, register), '"Or" comes before Register').toBe(true);
  });

  it('renders both entries as links before the script has run', () => {
    const target = renderUnmounted();
    expect(one(target, SIGN_IN).getAttribute('href')).toBe(SIGN_IN_ROUTE);
    expect(one(target, REGISTER).getAttribute('href')).toBe(REGISTER_ROUTE);
    expect(one(target, SIGN_IN).hasAttribute('disabled')).toBe(false);
    expect(one(target, REGISTER).hasAttribute('disabled')).toBe(false);
  });

  it.each<[string, Modes]>([
    ['the email mode alone', ['email']],
    ['the code mode alone', ['code']],
    ["the identity provider's mode alone", ['identity_provider']]
  ])('offers Register for %s', (_, modes) => {
    box.set({ candidate: modes });
    const target = render();
    expect(one(target, FRAME).getAttribute('data-register-offered')).toBe('true');
    expect(target.querySelectorAll(REGISTER)).toHaveLength(1);
  });

  it('offers sign-in alone where no mode is listed: no Register, no "Or" and nothing in their place', () => {
    box.set({ candidate: [] });
    const target = render();
    expect(one(target, FRAME).getAttribute('data-register-offered')).toBe('false');
    expect(one(target, SIGN_IN).getAttribute('href')).toBe(SIGN_IN_ROUTE);
    expect(target.querySelector(REGISTER)).toBeNull();
    expect(target.querySelector('.divider')).toBeNull();
    expect(target.querySelector('[disabled], [aria-disabled="true"], [hidden]')).toBeNull();
    expect(target.textContent).not.toContain('contestantApp.register.register');
    expect(target.textContent).not.toContain('common.or');
  });

  it("offers Register where the identity provider's mode is allowed for organizations alone", () => {
    box.set({ candidate: [], organization: ['identity_provider'] });
    const target = render();
    expect(one(target, FRAME).getAttribute('data-register-offered')).toBe('true');
    expect(one(target, REGISTER).getAttribute('href')).toBe(REGISTER_ROUTE);
  });

  it('follows the registration modes when they change', () => {
    box.set({ candidate: [] });
    const target = render();
    expect(target.querySelector(REGISTER)).toBeNull();
    box.set({ candidate: ['code'] });
    flushSync();
    expect(one(target, FRAME).getAttribute('data-register-offered')).toBe('true');
    expect(target.querySelectorAll(REGISTER)).toHaveLength(1);
    expect(target.querySelectorAll('.divider')).toHaveLength(1);
  });

  it('leads nowhere else: not to the forgot-password page', () => {
    box.set({ candidate: ['identity_provider', 'email', 'code'] });
    const target = render();
    const addresses = Array.from(target.querySelectorAll('a[href]')).map((link) => link.getAttribute('href'));
    expect(addresses).not.toContain(buildRoute({ route: 'ContestantAppForgotPassword' }, { params: {} }));
    expect(target.querySelector('[data-testid="login-show"]')).toBeNull();
    expect(target.querySelector('[data-testid="login-forgot-password-link"]')).toBeNull();
    expect(target.textContent).not.toContain('common.account.forgotPassword');
  });
});

describe('signing in with the identity provider', () => {
  it("is offered after the email entry while the provider's mode is served, as a button and not a link", () => {
    box.set({ candidate: ['identity_provider', 'email'] });
    const target = render();
    const button = one<HTMLButtonElement>(target, PROVIDER_SIGN_IN);
    expect(button.tagName).toBe('BUTTON');
    expect(button.getAttribute('type')).toBe('button');
    expect(labelOf(button)).toBe('contestantApp.login.signInWithIdentityProvider');
    expect(button.disabled).toBe(false);
    expect(precedes(one(target, SIGN_IN), button), 'it follows the email entry').toBe(true);
    expect(precedes(button, one(target, REGISTER)), 'it comes before Register').toBe(true);
  });

  it('is offered for the provider served to organizations alone', () => {
    box.set({ candidate: ['email'], organization: ['identity_provider'] });
    expect(render().querySelectorAll(PROVIDER_SIGN_IN)).toHaveLength(1);
  });

  it('is offered while answers are locked, when nothing offers registration', () => {
    box.set({ candidate: ['identity_provider'], answersLocked: true });
    const target = render();
    expect(target.querySelector(REGISTER)).toBeNull();
    expect(target.querySelectorAll(PROVIDER_SIGN_IN)).toHaveLength(1);
  });

  it("is not offered where the provider's mode is served for no type", () => {
    const target = render();
    expect(target.querySelector(PROVIDER_SIGN_IN)).toBeNull();
    expect(target.textContent).not.toContain('contestantApp.login.signInWithIdentityProvider');
  });

  it('is disabled until the page has mounted', () => {
    box.set({ candidate: ['identity_provider'] });
    expect(one<HTMLButtonElement>(renderUnmounted(), PROVIDER_SIGN_IN).disabled).toBe(true);
  });

  it('posts the sign-in intent, and no type, to the authorize endpoint and leaves for the address it answers', async () => {
    box.set({ candidate: ['identity_provider'] });
    const target = render();
    one(target, PROVIDER_SIGN_IN).click();
    await settle();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(AUTHORIZE_ENDPOINT);
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ intent: 'sign_in' });
    expect(leaveByFullLoad.mock.calls).toEqual([[AUTHORIZE_URL]]);
    expect(goto).not.toHaveBeenCalled();
    expect(one<HTMLButtonElement>(target, PROVIDER_SIGN_IN).disabled).toBe(true);
  });

  it('sends nothing more for a second press while the page is being left', async () => {
    box.set({ candidate: ['identity_provider'] });
    fetchMock.mockReturnValue(new Promise(() => undefined));
    const target = render();
    one(target, PROVIDER_SIGN_IN).click();
    await settle();
    one(target, PROVIDER_SIGN_IN).click();
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each<[string, () => void]>([
    ['a refusal', () => fetchMock.mockResolvedValue(answer(403, { error: 'mode_not_allowed' }))],
    ['a failed request', () => fetchMock.mockRejectedValue(new TypeError('offline'))],
    ['an answer with no address', () => fetchMock.mockResolvedValue(answer(200, {}))]
  ])('leads to the error screen with registration_failed on %s', async (_name, arrange) => {
    box.set({ candidate: ['identity_provider'] });
    arrange();
    const target = render();
    one(target, PROVIDER_SIGN_IN).click();
    await settle();

    expect(leaveByFullLoad).not.toHaveBeenCalled();
    expect(goto.mock.calls).toEqual([
      [buildRoute({ route: 'ContestantAppIdentityProviderError', error: 'registration_failed' }, { params: {} })]
    ]);
  });

  it('ends the loading form when the page is restored from the page cache', async () => {
    box.set({ candidate: ['identity_provider'] });
    fetchMock.mockReturnValue(new Promise(() => undefined));
    const target = render();
    one(target, PROVIDER_SIGN_IN).click();
    await settle();
    expect(one<HTMLButtonElement>(target, PROVIDER_SIGN_IN).disabled).toBe(true);

    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    flushSync();
    expect(one<HTMLButtonElement>(target, PROVIDER_SIGN_IN).disabled).toBe(false);
  });
});

describe('while answers are locked', () => {
  it('says so under the title, and offers sign-in alone', () => {
    box.set({ answersLocked: true });
    const target = render();
    const frame = one(target, FRAME);
    expect(frame.getAttribute('data-answers-locked')).toBe('true');
    expect(frame.getAttribute('data-register-offered')).toBe('false');
    const sentence = one(target, LOCKED_INFO);
    expect(sentence.textContent?.trim()).toBe('contestantApp.login.answersLockedInfo');
    expect(precedes(one(target, 'h1'), sentence), 'the sentence follows the title').toBe(true);
    expect(one(target, SIGN_IN).getAttribute('href')).toBe(SIGN_IN_ROUTE);
    expect(target.querySelector(REGISTER)).toBeNull();
    expect(target.querySelector('.divider')).toBeNull();
  });

  it('shows no such sentence otherwise', () => {
    const target = render();
    expect(target.querySelector(LOCKED_INFO)).toBeNull();
    expect(target.textContent).not.toContain('contestantApp.login.answersLockedInfo');
  });

  it('follows the answers lock when it changes', () => {
    const target = render();
    box.set({ answersLocked: true });
    flushSync();
    expect(one(target, FRAME).getAttribute('data-answers-locked')).toBe('true');
    expect(target.querySelectorAll(LOCKED_INFO)).toHaveLength(1);
    expect(target.querySelector(REGISTER)).toBeNull();
  });
});

describe('the notice', () => {
  it('shows none for a visitor who was sent here with no reason', () => {
    const target = render();
    expect(target.querySelector(NOTICE)).toBeNull();
    expect(target.querySelector('[role="alert"]')).toBeNull();
    expect(noticeRegion(target).textContent?.trim()).toBe('');
  });

  it.each([
    ['loginFailed', 'contestantApp.login.signedOut'],
    ['authError', 'contestantApp.login.linkFailed'],
    ['loggedOutAutomatically', 'common.loggedOutAutomatically'],
    ['loggedOutElsewhere', 'common.loggedOutElsewhere']
  ])('says why for the reason %s, in the assertive live region under the title', (reason, key) => {
    setAddress(`${LOGIN_ADDRESS}?errorMessage=${reason}`);
    const target = render();
    const notice = one(target, NOTICE);
    expect(notice.getAttribute('data-reason')).toBe(reason);
    expect(notice.parentElement).toBe(noticeRegion(target));
    expect(messageOf(notice)).toBe(key);
    expect(precedes(one(target, 'h1'), notice), 'the notice follows the title').toBe(true);
    expect(precedes(notice, one(target, SIGN_IN)), 'the notice comes before the entries').toBe(true);
  });

  it("says why for the reason the page's load answers, when the address bar holds none", () => {
    const target = render({ signedOutReason: 'loggedOutAutomatically' });
    const notice = one(target, NOTICE);
    expect(notice.getAttribute('data-reason')).toBe('loggedOutAutomatically');
    expect(notice.parentElement).toBe(noticeRegion(target));
    expect(messageOf(notice)).toBe('common.loggedOutAutomatically');
    expect(precedes(one(target, 'h1'), notice), 'the notice follows the title').toBe(true);
  });

  it("shows the address bar's reason over the load's", () => {
    setAddress(`${LOGIN_ADDRESS}?errorMessage=authError`);
    const target = render({ signedOutReason: 'loggedOutAutomatically' });
    const notice = one(target, NOTICE);
    expect(notice.getAttribute('data-reason')).toBe('authError');
    expect(messageOf(notice)).toBe('contestantApp.login.linkFailed');
  });

  it("shows the load's reason when the address bar holds text that is not one of the reasons", () => {
    setAddress(`${LOGIN_ADDRESS}?errorMessage=userNotAuthorized`);
    const target = render({ signedOutReason: 'loggedOutAutomatically' });
    expect(one(target, NOTICE).getAttribute('data-reason')).toBe('loggedOutAutomatically');
  });

  it('shows nothing for a reason of the load that is not one of the reasons', () => {
    const target = render({ signedOutReason: 'constructor' });
    expect(target.querySelector(NOTICE)).toBeNull();
    expect(target.querySelector('[role="alert"]')).toBeNull();
    expect(noticeRegion(target).textContent?.trim()).toBe('');
  });

  it.each<[string, string, LoadData]>([
    ['from the address bar', `${LOGIN_ADDRESS}?errorMessage=loginFailed`, {}],
    ["from the page's load", LOGIN_ADDRESS, { signedOutReason: 'loggedOutAutomatically' }]
  ])('is named by the heading as its description while it is shown (%s)', (_, address, data) => {
    setAddress(address);
    const target = render(data);
    const notice = one(target, NOTICE);
    expect(notice.id).not.toBe('');
    expect(one(target, 'h1').getAttribute('aria-describedby')).toBe(notice.id);
    expect(document.getElementById(notice.id)).toBe(notice);
  });

  it('leaves the heading with no description when there is no notice', () => {
    const target = render();
    expect(one(target, 'h1').hasAttribute('aria-describedby')).toBe(false);
  });

  it('does not show the message of a refused password for either reason', () => {
    setAddress(`${LOGIN_ADDRESS}?errorMessage=loginFailed`);
    const target = render();
    expect(target.textContent).not.toContain('error.loginFailed');
    expect(target.textContent).not.toContain('error.wrongEmailOrPassword');
  });

  it.each([
    'userNotAuthorized',
    'constructor',
    'toString',
    '__proto__',
    'contestantApp.login.signedOut',
    'Your account is locked. Sign in at example.test',
    '<img src=x onerror=alert(1)>',
    ''
  ])('shows nothing for other text in the address bar (%s)', (text) => {
    setAddress(`${LOGIN_ADDRESS}?${new URLSearchParams({ errorMessage: text })}`);
    const target = render();
    expect(target.querySelector(NOTICE)).toBeNull();
    expect(target.querySelector('[role="alert"]')).toBeNull();
    expect(noticeRegion(target).textContent?.trim()).toBe('');
    // The poster is the page's one image.
    expect([...target.querySelectorAll('img')].filter((img) => !img.closest('picture'))).toEqual([]);
    expect(target.textContent).not.toContain('example.test');
    expect(target.textContent).not.toContain('onerror');
  });

  it('keeps both entries beside a notice', () => {
    setAddress(`${LOGIN_ADDRESS}?errorMessage=authError`);
    const target = render();
    expect(one(target, SIGN_IN).getAttribute('href')).toBe(SIGN_IN_ROUTE);
    expect(one(target, REGISTER).getAttribute('href')).toBe(REGISTER_ROUTE);
  });
});

describe("a deep link's target", () => {
  const TARGET = 'contestant/candidate/00000000-0000-4000-8000-000000000001/profile';

  it('is carried on by "Sign in with email" as it is, and by nothing else', () => {
    setAddress(`${LOGIN_ADDRESS}?${new URLSearchParams({ redirectTo: TARGET })}`);
    const target = render();
    const signIn = new URL(one<HTMLAnchorElement>(target, SIGN_IN).getAttribute('href') ?? '', LOGIN_ADDRESS);
    expect(signIn.pathname).toBe(SIGN_IN_ROUTE);
    expect(Array.from(signIn.searchParams.entries())).toEqual([['redirectTo', TARGET]]);

    expect(one(target, REGISTER).getAttribute('href')).toBe(REGISTER_ROUTE);
    expect(one(target, HELP).getAttribute('href')).toBe(buildRoute({ route: 'ContestantAppHelp' }, { params: {} }));
  });

  it.each(['//example.test/x', 'https://example.test/x', '../admin', 'a b&c=d#e'])(
    'is passed on unread and percent-encoded, whatever it holds (%s)',
    (value) => {
      setAddress(`${LOGIN_ADDRESS}?${new URLSearchParams({ redirectTo: value })}`);
      const target = render();
      const signIn = new URL(one<HTMLAnchorElement>(target, SIGN_IN).getAttribute('href') ?? '', LOGIN_ADDRESS);
      expect(signIn.origin).toBe('http://localhost');
      expect(signIn.pathname).toBe(SIGN_IN_ROUTE);
      expect(signIn.searchParams.get('redirectTo')).toBe(value);
      expect(signIn.hash).toBe('');
      expect(one(target, REGISTER).getAttribute('href')).toBe(REGISTER_ROUTE);
    }
  );

  it('is not rendered and is navigated to by nothing', () => {
    setAddress(`${LOGIN_ADDRESS}?${new URLSearchParams({ redirectTo: TARGET })}`);
    const target = render();
    expect(target.textContent).not.toContain(TARGET);
    expect(goto).not.toHaveBeenCalled();
  });

  it('leaves the sign-in entry at its bare address where the address bar holds none', () => {
    const target = render();
    expect(one(target, SIGN_IN).getAttribute('href')).toBe(SIGN_IN_ROUTE);
    expect(one(target, SIGN_IN).getAttribute('href')).not.toContain('?');
  });

  it('carries no notice reason on to either entry', () => {
    setAddress(`${LOGIN_ADDRESS}?errorMessage=authError`);
    const target = render();
    expect(one(target, SIGN_IN).getAttribute('href')).toBe(SIGN_IN_ROUTE);
    expect(one(target, REGISTER).getAttribute('href')).toBe(REGISTER_ROUTE);
  });
});

describe('the links under the entries', () => {
  it('leads to the help page', () => {
    const target = render();
    const help = one(target, HELP);
    expect(help.getAttribute('href')).toBe(buildRoute({ route: 'ContestantAppHelp' }, { params: {} }));
    expect(precedes(one(target, SIGN_IN), help), 'the help link follows the entries').toBe(true);
  });

  it('leads to the voter app only while the project is open', () => {
    const target = render();
    expect(target.querySelector(VOTER_APP)).toBeNull();
    box.set({ projectClosed: false });
    flushSync();
    one(target, VOTER_APP).click();
    expect(goto).toHaveBeenCalledWith(buildRoute({ route: 'Home' }, { params: {} }), { refreshAll: true });
  });
});

describe('support', () => {
  it('leads to support through the help page and has no support button of its own', () => {
    const target = render();
    expect(one(target, HELP).getAttribute('href')).toBe(buildRoute({ route: 'ContestantAppHelp' }, { params: {} }));
    expect(target.querySelector('[data-testid="contestant-contact-support"]')).toBeNull();
    expect(target.querySelector('[href^="mailto:"]')).toBeNull();
    expect(openSupportModal).not.toHaveBeenCalled();
  });
});

/**
 * The sign-in screen, mounted for real with its real fields against a fake contestant context.
 *
 * The fake context is the shared `fakeContestantContext`. Its `t` returns its key, its `getRoute` builds routes with the real `buildRoute` from an empty set of route params, and its `appSettings` and `answersLocked` are reactive behind getters, as the real accessors are. Its `signIn` keeps what it was given until the test answers it. Assertions are on the DOM rather than on component state.
 *
 * What this file holds:
 *
 * 1. **The frame** — the screen's marker and state, a heading that can take focus, and the sentence above the form.
 * 2. **The form** — one form posted to the server, its two fields, its hidden redirect target, and a submit button outside it that is tied to it.
 * 3. **When the link for a user without a password is offered** — by the registration modes alone, whatever the answers lock says.
 * 4. **The links to the forgot-password page** — inside the form, carrying the typed address; neither asks for anything.
 * 5. **Signing in** — a press with something missing sends nothing; a refusal shows one sentence by its status.
 * 6. **A page rendered after a post** — shows the refusal the action answered with.
 */

import { log } from '@openvaa/app-shared';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeContestantContext } from '#lib/contexts/contestant/contestantContext.testUtils.svelte.ts';
import { buildRoute } from '#lib/routes/index.ts';
import { page } from '$app/state';
import type { RouteOptions } from '#lib/routes/index.ts';

/** A sign-in the page asked the context for: what it gave, and how a test answers it. */
type Attempt = {
  credentials: Record<string, unknown>;
  answer: (reply: { refused?: number }) => Promise<void>;
};

const { attempts, goto, sendEntryLink, signInWith } = vi.hoisted(() => ({
  attempts: new Array<unknown>(),
  goto: vi.fn(),
  sendEntryLink: vi.fn(),
  signInWith: vi.fn()
}));

/** The sign-ins asked for, oldest first. */
const asked = attempts as Array<Attempt>;

// The other members stay the resolvable stubs: components the page reaches import them too.
vi.mock('$app/navigation', async (importOriginal) => ({ ...(await importOriginal<object>()), goto }));

type Modes = Array<'identity_provider' | 'email' | 'code'>;

/** The settings the fake context answers with, as the facts the cases vary. */
const DEFAULT_SETTINGS = { candidate: ['email'] as Modes, organization: [] as Modes, answersLocked: false };

const { context, box } = fakeContestantContext(DEFAULT_SETTINGS, (held) => ({
  getRoute: { current: (options: RouteOptions) => buildRoute(options, { params: {} }) },
  sendEntryLink,
  signIn: signInWith,
  get appSettings() {
    const settings = held.current;
    return {
      contestantApp: {
        servedEntityTypes: {
          candidate: { registrationModes: settings.candidate },
          organization: { registrationModes: settings.organization }
        }
      },
      access: { contestantEditing: settings.answersLocked ? 'locked' : 'open' }
    };
  }
}));

vi.mock('#lib/contexts/contestant/index.ts', () => ({ getContestantContext: () => context }));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({
    video: { hasContent: false },
    setRouteTitle: () => undefined,
    pageStyles: { use: () => undefined },
    topBarSettings: { use: () => undefined }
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

const SignInPage = (await import('./+page.svelte')).default;

const FRAME = '[data-testid="contestant-sign-in"]';
const EMAIL = '[data-testid="login-email"]';
const EMAIL_ERROR = '[data-testid="login-email-error"]';
const PASSWORD = '[data-testid="password-field"]';
const PASSWORD_ERROR = '[data-testid="login-password-error"]';
const FAILURE = '[data-testid="login-errorMessage"]';
const SUBMIT = '[data-testid="login-submit"]';
const FORGOT_PASSWORD = '[data-testid="login-forgot-password-link"]';
const NO_PASSWORD_YET = '[data-testid="login-no-password-yet-link"]';
const RETURN = '[data-testid="login-return"]';
const LOCKED_INFO = '[data-testid="login-answers-locked-info"]';

const ADDRESS = 'someone@example.test';
const PASS_PHRASE = 'a pass phrase';

const LOGIN_ROUTE = buildRoute({ route: 'ContestantAppLogin' }, { params: {} });
const FORGOT_PASSWORD_ROUTE = buildRoute({ route: 'ContestantAppForgotPassword' }, { params: {} });

let teardown: Array<() => void> = [];

/** Set the address the stubbed `page` answers with. The application's type narrows the pathname to the route tree, which the stub's plain member does not. */
function setAddress(address: string): void {
  (page as unknown as { url: URL }).url = new URL(address);
}

beforeEach(() => {
  box.current = DEFAULT_SETTINGS;
  setAddress('http://localhost/en/contestant/login/email');
  sendEntryLink.mockResolvedValue(undefined);
  goto.mockResolvedValue(undefined);
  signInWith.mockImplementation((credentials: Record<string, unknown>) => {
    const answered = Promise.withResolvers<{ refused?: number }>();
    asked.push({
      credentials,
      answer: async (reply) => {
        answered.resolve(reply);
        await settle();
      }
    });
    return answered.promise;
  });
  // Every message shown is also logged as an error: keep the log out of the test output.
  vi.spyOn(log, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  asked.length = 0;
  setAddress('http://localhost/');
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

/**
 * Mount the page without running its effects, as the server's markup is before the page's script has run.
 * @param props - The page's props.
 * @returns The element the page was mounted into.
 */
function renderUnmounted(props: Record<string, unknown> = {}): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(SignInPage, { target, props: { form: null, ...props } as never });
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

/** Mount the page and run its effects, as when its script has loaded. */
function render(props: Record<string, unknown> = {}): HTMLElement {
  const target = renderUnmounted(props);
  flushSync();
  return target;
}

function one<TElement extends HTMLElement = HTMLElement>(target: ParentNode, selector: string): TElement {
  const found = target.querySelectorAll<TElement>(selector);
  expect(found.length, `exactly one ${selector} should be rendered`).toBe(1);
  return found[0];
}

/** Type a value into a control, as a user does. */
function type(target: HTMLElement, selector: string, value: string): void {
  const input = one<HTMLInputElement>(target, selector);
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}

function press(target: HTMLElement, selector: string): void {
  one(target, selector).click();
  flushSync();
}

/** Let awaited calls settle, then apply the state they wrote. */
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
  flushSync();
}

/** Fill both fields and press the main button. */
function signIn(target: HTMLElement): Attempt {
  type(target, EMAIL, ADDRESS);
  type(target, PASSWORD, PASS_PHRASE);
  press(target, SUBMIT);
  expect(asked.length, 'one sign-in should have been asked for').toBe(1);
  return asked[0];
}

/** The sentence of an inline message, without the emoji before it. */
function messageOf(message: HTMLElement): string | undefined {
  return message.textContent?.replace('dynamic.error.heroEmoji', '').trim();
}

/** The label of a button: the last text in it, after the spinner's own label while it is loading. */
function labelOf(button: HTMLElement): string | undefined {
  return one(button, '.uc-first').textContent?.trim();
}

function stateOf(target: HTMLElement): string | null {
  return one(target, FRAME).getAttribute('data-sign-in-state');
}

describe('the frame', () => {
  it('carries the marker of the screen and is idle', () => {
    const target = render();
    expect(stateOf(target)).toBe('idle');
  });

  it("has one heading that can take focus, under the app's name", () => {
    const target = render();
    const heading = one(target, 'h1');
    expect(heading.getAttribute('tabindex')).toBe('-1');
    expect(heading.textContent?.trim()).toBe('contestantApp.login.title');
    expect(target.textContent).toContain('dynamic.contestantAppName.');
    heading.focus();
    expect(document.activeElement).toBe(heading);
  });

  it('says what to enter', () => {
    const target = render();
    expect(target.textContent).toContain('contestantApp.login.enterEmailAndPassword');
    expect(target.querySelector(LOCKED_INFO)).toBeNull();
  });

  it('says that answers are locked while they are, in place of that sentence', () => {
    box.set({ answersLocked: true });
    const target = render();
    expect(one(target, LOCKED_INFO).textContent?.trim()).toBe('contestantApp.login.answersLockedInfo');
    expect(target.textContent).not.toContain('contestantApp.login.enterEmailAndPassword');
  });

  it('follows the answers lock when it changes', () => {
    const target = render();
    box.set({ answersLocked: true });
    flushSync();
    expect(target.querySelector(LOCKED_INFO)).not.toBeNull();
  });

  it('leads back to the login screen', () => {
    const target = render();
    expect(one(target, RETURN).getAttribute('href')).toBe(LOGIN_ROUTE);
  });
});

describe('the form', () => {
  it('is one form posted to the server, with validation left to the page', () => {
    const target = render();
    const form = one<HTMLFormElement>(target, 'form');
    expect(form.getAttribute('method')).toBe('POST');
    expect(form.noValidate).toBe(true);
    expect(form.getAttribute('action'), 'the form posts to its own address').toBeNull();
    expect(form.id).not.toBe('');
  });

  it('holds the email field, declared as the user name of a sign-in', () => {
    const target = render();
    const input = one<HTMLInputElement>(one(target, 'form'), EMAIL);
    expect(input.type).toBe('email');
    expect(input.name).toBe('email');
    expect(input.getAttribute('autocomplete')).toBe('username');
    expect(one(target, `label[for="${input.id}"]`).textContent?.trim()).toBe('common.email');
  });

  it('holds the password field, declared as the current password', () => {
    const target = render();
    const input = one<HTMLInputElement>(one(target, 'form'), PASSWORD);
    expect(input.name).toBe('password');
    expect(input.getAttribute('autocomplete')).toBe('current-password');
  });

  it('links to the forgot-password page from inside the form', () => {
    const target = render();
    const link = one(one(target, 'form'), '[data-testid="login-forgot-password-link"]');
    expect(link.getAttribute('href')).toBe(buildRoute({ route: 'ContestantAppForgotPassword' }, { params: {} }));
  });

  it("passes the address bar's redirect target on in a hidden field", () => {
    setAddress('http://localhost/en/contestant/login/email?redirectTo=contestant%2Fhelp');
    const target = render();
    const hidden = one<HTMLInputElement>(one(target, 'form'), 'input[name="redirectTo"]');
    expect(hidden.type).toBe('hidden');
    expect(hidden.value).toBe('contestant/help');
  });

  it('posts an empty redirect target when the address bar has none', () => {
    const target = render();
    expect(one<HTMLInputElement>(target, 'input[name="redirectTo"]').value).toBe('');
  });

  it.each([
    ['?redirectTo=contestant%2Fhelp', 'contestant/help'],
    ['', null]
  ])('passes the address bar’s redirectTo back to the login page by Return (%j)', (search, expected) => {
    setAddress(`http://localhost/en/contestant/login/email${search}`);
    const href = new URL(one<HTMLAnchorElement>(render(), RETURN).getAttribute('href')!, 'http://localhost');
    expect(href.searchParams.get('redirectTo')).toBe(expected);
  });

  it("has its submit button outside it, among the page's actions, tied to it by its id", () => {
    const target = render();
    const form = one<HTMLFormElement>(target, 'form');
    const submit = one<HTMLButtonElement>(target, SUBMIT);
    expect(submit.tagName).toBe('BUTTON');
    expect(submit.type).toBe('submit');
    expect(submit.getAttribute('form')).toBe(form.id);
    expect(form.contains(submit)).toBe(false);
    expect(submit.closest('section')?.getAttribute('aria-label')).toBe('common.primaryActions');
    expect(submit.textContent?.trim()).toBe('common.login');
    expect(submit.disabled).toBe(false);
  });

  it('is submitted by a press of that button', () => {
    const target = render();
    const attempt = signIn(target);
    expect(attempt.credentials).toEqual({ email: ADDRESS, password: PASS_PHRASE });
  });
});

describe('when the link for a user without a password is offered', () => {
  const CASES: Array<[string, { candidate: Modes; organization: Modes; answersLocked?: boolean }, boolean]> = [
    ['the email mode alone', { candidate: ['email'], organization: [] }, true],
    ['the identity provider alone', { candidate: ['identity_provider'], organization: [] }, true],
    ['the identity provider for organizations alone', { candidate: [], organization: ['identity_provider'] }, true],
    ['both modes', { candidate: ['identity_provider', 'email'], organization: ['email'] }, true],
    ['the code mode alone', { candidate: ['code'], organization: ['code'] }, false],
    ['no mode', { candidate: [], organization: [] }, false],
    ['the email mode while answers are locked', { candidate: ['email'], organization: [], answersLocked: true }, true]
  ];

  it.each(CASES)('with %s', (_name, { candidate, organization, answersLocked = false }, offered) => {
    box.set({ candidate, organization, answersLocked });
    const target = render();
    one(target, SUBMIT);
    expect(target.querySelectorAll(NO_PASSWORD_YET).length).toBe(offered ? 1 : 0);
    expect(target.querySelectorAll(FORGOT_PASSWORD).length).toBe(1);
  });

  it('follows the settings when they change', () => {
    box.set({ candidate: ['code'] });
    const target = render();
    expect(target.querySelector(NO_PASSWORD_YET)).toBeNull();
    box.set({ candidate: ['code', 'email'] });
    flushSync();
    expect(target.querySelector(NO_PASSWORD_YET)).not.toBeNull();
  });
});

describe('the links to the forgot-password page', () => {
  it('are both inside the form, as links that need no script', () => {
    const target = renderUnmounted();
    const form = one(target, 'form');
    for (const selector of [FORGOT_PASSWORD, NO_PASSWORD_YET]) {
      const link = one(form, selector);
      expect(link.tagName).toBe('A');
      expect(new URL(link.getAttribute('href')!, 'http://localhost').pathname).toBe(FORGOT_PASSWORD_ROUTE);
    }
    expect(one(target, NO_PASSWORD_YET).textContent?.trim()).toBe('common.account.noPasswordYet');
  });

  it('carry no address while none is typed', () => {
    const target = render();
    expect(one(target, FORGOT_PASSWORD).getAttribute('href')).toBe(FORGOT_PASSWORD_ROUTE);
    expect(one(target, NO_PASSWORD_YET).getAttribute('href')).toBe(FORGOT_PASSWORD_ROUTE);
  });

  it('carry the address as it is typed', () => {
    const target = render();
    type(target, EMAIL, ADDRESS);
    for (const selector of [FORGOT_PASSWORD, NO_PASSWORD_YET]) {
      const href = new URL(one(target, selector).getAttribute('href')!, 'http://localhost');
      expect(href.pathname).toBe(FORGOT_PASSWORD_ROUTE);
      expect(href.searchParams.get('email')).toBe(ADDRESS);
    }
  });

  it('ask for nothing, need no address and say nothing at the field', () => {
    const target = render();
    const actions = one(target, SUBMIT).closest('section');
    const buttons = [...(actions?.querySelectorAll('button') ?? [])].map((button) =>
      button.getAttribute('data-testid')
    );
    expect(buttons, "the page's actions hold no button that asks for a link").toEqual(['login-submit']);
    expect(target.querySelector('[data-testid="login-request-link"]')).toBeNull();
    expect(target.textContent).not.toContain('contestantApp.login.noPasswordYetInfo');
    expect(target.querySelector(EMAIL_ERROR)).toBeNull();
    expect(sendEntryLink).not.toHaveBeenCalled();
  });
});

describe('signing in', () => {
  it('sends nothing with both fields empty, says what to enter at each and focuses the first', () => {
    const target = render();
    press(target, SUBMIT);
    expect(asked.length).toBe(0);
    expect(messageOf(one(target, EMAIL_ERROR))).toBe('common.account.emailRequired');
    expect(messageOf(one(target, PASSWORD_ERROR))).toBe('contestantApp.login.passwordRequired');
    expect(document.activeElement).toBe(one(target, EMAIL));
    expect(stateOf(target)).toBe('idle');
    expect(one<HTMLButtonElement>(target, SUBMIT).textContent?.trim()).toBe('common.login');
  });

  it('sends nothing with the address missing, and focuses the address', () => {
    const target = render();
    type(target, PASSWORD, PASS_PHRASE);
    press(target, SUBMIT);
    expect(asked.length).toBe(0);
    expect(target.querySelector(EMAIL_ERROR)).not.toBeNull();
    expect(target.querySelector(PASSWORD_ERROR)).toBeNull();
    expect(document.activeElement).toBe(one(target, EMAIL));
  });

  it('sends nothing with the password missing, and focuses the password', () => {
    const target = render();
    type(target, EMAIL, ADDRESS);
    press(target, SUBMIT);
    expect(asked.length).toBe(0);
    expect(target.querySelector(EMAIL_ERROR)).toBeNull();
    const input = one<HTMLInputElement>(target, PASSWORD);
    const error = one(target, PASSWORD_ERROR);
    expect(messageOf(error)).toBe('contestantApp.login.passwordRequired');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')?.split(' ')).toContain(error.id);
    expect(document.activeElement).toBe(input);
  });

  it('sends a password of spaces alone', () => {
    const target = render();
    type(target, EMAIL, ADDRESS);
    type(target, PASSWORD, '   ');
    press(target, SUBMIT);
    expect(asked[0].credentials.password).toBe('   ');
  });

  it('reads "Loading…" and takes no second press while the sign-in runs', () => {
    const target = render();
    signIn(target);
    const submit = one<HTMLButtonElement>(target, SUBMIT);
    expect(stateOf(target)).toBe('submitting');
    expect(labelOf(submit)).toBe('common.loading');
    expect(submit.disabled).toBe(true);
    press(target, SUBMIT);
    expect(asked.length).toBe(1);
    expect(one<HTMLInputElement>(target, EMAIL).value).toBe(ADDRESS);
    expect(one<HTMLInputElement>(target, PASSWORD).value).toBe(PASS_PHRASE);
  });

  it.each([
    [400, 'error.wrongEmailOrPassword'],
    [403, 'contestantApp.login.noProfile'],
    [500, 'contestantApp.login.unknownError'],
    [422, 'common.botCheck.failed'],
    [503, 'common.botCheck.failed'],
    [429, 'common.account.tooManyAttempts']
  ])('shows one sentence for a refusal with %i', async (status, sentence) => {
    const target = render();
    const attempt = signIn(target);
    await attempt.answer({ refused: status });
    flushSync();
    const failure = one(target, FAILURE);
    expect(messageOf(failure)).toBe(sentence);
    expect(failure.parentElement?.getAttribute('aria-live')).toBe('assertive');
    expect(failure.getAttribute('data-status')).toBe(String(status));
    expect(stateOf(target)).toBe('failed');
  });

  it('keeps the address and enables the button again, after a refusal', async () => {
    const target = render();
    const attempt = signIn(target);
    await attempt.answer({ refused: 400 });
    flushSync();
    expect(one<HTMLInputElement>(target, EMAIL).value).toBe(ADDRESS);
    const submit = one<HTMLButtonElement>(target, SUBMIT);
    expect(submit.disabled).toBe(false);
    expect(submit.textContent?.trim()).toBe('common.login');
    expect(goto).not.toHaveBeenCalled();
    expect(target.querySelector(EMAIL_ERROR)).toBeNull();
    expect(target.querySelector(PASSWORD_ERROR)).toBeNull();
  });

  it('leaves focus on the button after a refusal, also when the browser dropped it while the button was unavailable', async () => {
    const target = render();
    type(target, EMAIL, ADDRESS);
    type(target, PASSWORD, PASS_PHRASE);
    const submit = one<HTMLButtonElement>(target, SUBMIT);
    submit.focus();
    press(target, SUBMIT);
    // jsdom keeps focus on a button that becomes disabled, where a browser may drop it: drop it by hand.
    const email = one(target, EMAIL);
    email.focus();
    email.blur();
    expect(document.activeElement).toBe(document.body);
    await asked[0].answer({ refused: 400 });
    await settle();
    expect(document.activeElement).toBe(submit);
  });

  it('hides the last refusal while the next sign-in runs', async () => {
    const target = render();
    const first = signIn(target);
    await first.answer({ refused: 400 });
    flushSync();
    press(target, SUBMIT);
    expect(asked.length).toBe(2);
    expect(stateOf(target)).toBe('submitting');
    expect(target.querySelector(FAILURE)).toBeNull();
  });

  it("passes the address bar's redirect target on", () => {
    setAddress('http://localhost/en/contestant/login/email?redirectTo=contestant%2Fhelp');
    expect(signIn(render()).credentials).toMatchObject({ redirectTo: 'contestant/help' });
  });

  it('shows no refusal once it has signed in', async () => {
    const target = render();
    await signIn(target).answer({});
    expect(target.querySelector(FAILURE)).toBeNull();
    expect(stateOf(target)).toBe('idle');
  });
});

describe('a page rendered after a post', () => {
  it.each([
    [400, 'error.wrongEmailOrPassword'],
    [403, 'contestantApp.login.noProfile'],
    [500, 'contestantApp.login.unknownError']
  ])("shows the sentence for the action's refusal with %i", (status, sentence) => {
    const target = render({ form: { status } });
    const failure = one(target, FAILURE);
    expect(messageOf(failure)).toBe(sentence);
    expect(failure.getAttribute('data-status')).toBe(String(status));
    expect(stateOf(target)).toBe('failed');
  });

  it('shows no refusal when nothing was posted', () => {
    const target = render({ form: null });
    expect(target.querySelector(FAILURE)).toBeNull();
    expect(stateOf(target)).toBe('idle');
  });
});

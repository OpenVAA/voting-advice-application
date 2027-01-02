/**
 * The screen that signs in the holder of a claimed registration code, mounted for real with its real password field against a fake contestant context.
 *
 * The fake context is the shared `fakeContestantContext`. Its `entryFlow` is reactive behind a getter and replaced whole on every write, as the real accessor is. Its `t` returns its key, and its `getRoute` builds routes with the real `buildRoute` from an empty set of route params. Its `signInWithCode` keeps what it was given until the test answers it. Assertions are on the DOM rather than on component state.
 *
 * What this file holds:
 *
 * 1. **Without a used code held** — no part of the screen is rendered, and the visitor is led to the registration page in place of this history entry.
 * 2. **The frame** — the screen's marker and state, a heading that can take focus, and the sentence above the form.
 * 3. **The form** — one form posted to the server, holding the held code in a hidden field and the password, and no address of any kind; a submit button outside it that is tied to it.
 * 4. **Signing in** — a press with no password sends nothing; a refusal shows one of three sentences by its status.
 * 5. **A page rendered after a post** — shows the refusal the action answered with.
 * 6. **The links to the forgot-password page** — both inside the form, carrying no address; the one for a user without a password offered by the registration modes; the screen asks for no link itself.
 */

import { log } from '@openvaa/app-shared';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeContestantContext } from '#lib/contexts/contestant/contestantContext.testUtils.svelte.ts';
import { buildRoute } from '#lib/routes/index.ts';
import type { EntryFlow, EntryHeldCode, EntryHeldRequest } from '#lib/auth/entryFlow/index.ts';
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

/** What the fake context holds: the registration modes the fake settings allow candidates, and the entry flow. Both are replaced whole on every write, never changed in place. */
const { context, box } = fakeContestantContext(
  { candidateModes: ['email', 'code'] as Modes, entryFlow: undefined as EntryFlow | undefined },
  (held) => ({
    getRoute: { current: (options: RouteOptions) => buildRoute(options, { params: {} }) },
    sendEntryLink,
    signInWithCode: signInWith,
    get appSettings() {
      return {
        contestantApp: { servedEntityTypes: { candidate: { registrationModes: held.current.candidateModes } } }
      };
    }
  })
);

vi.mock('#lib/contexts/contestant/index.ts', () => ({ getContestantContext: () => context }));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: context.t, darkMode: false })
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

const CodeSignInPage = (await import('./+page.svelte')).default;

const FRAME = '[data-testid="contestant-register-sign-in"]';
const PASSWORD = '[data-testid="password-field"]';
const PASSWORD_ERROR = '[data-testid="register-sign-in-password-error"]';
const FAILURE = '[data-testid="register-sign-in-error"]';
const FORGOT_PASSWORD = '[data-testid="register-sign-in-forgot-password-link"]';
const SUBMIT = '[data-testid="register-sign-in-submit"]';
const NO_PASSWORD_YET = '[data-testid="register-sign-in-no-password-yet-link"]';
const RETURN = '[data-testid="register-sign-in-return"]';

const HELD_CODE = 'a-held-code';
const PASS_PHRASE = 'a pass phrase';
const ADDRESS = 'someone@example.test';

const REGISTER_ROUTE = buildRoute({ route: 'ContestantAppRegister' }, { params: {} });
const FORGOT_PASSWORD_ROUTE = buildRoute({ route: 'ContestantAppForgotPassword' }, { params: {} });

/** A link request made on the sign-in screen, which carries no code. */
const HELD_REQUEST: EntryHeldRequest = {
  origin: 'signIn',
  email: ADDRESS,
  wording: 'signIn',
  settledAt: 0,
  askedAgain: false
};

/** A flow that holds a checked code and nothing else. */
function flowWith(status: EntryHeldCode['status']): EntryFlow {
  return { code: { code: HELD_CODE, status } };
}

let teardown: Array<() => void> = [];

beforeEach(() => {
  box.set({ entryFlow: undefined });
  box.set({ candidateModes: ['email', 'code'] });
  goto.mockResolvedValue(undefined);
  sendEntryLink.mockResolvedValue(undefined);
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
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

/**
 * Mount the page over a flow, without running its effects.
 * @param held - What the context holds.
 * @param props - The page's props.
 * @returns The element the page was mounted into.
 */
function renderUnmounted(held: EntryFlow | undefined, props: Record<string, unknown> = {}): HTMLElement {
  box.set({ entryFlow: held });
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(CodeSignInPage, { target, props: { form: null, ...props } as never });
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

/** Mount the page over a flow that holds a used code, and run its effects. */
function render(props: Record<string, unknown> = {}): HTMLElement {
  const target = renderUnmounted(flowWith('used'), props);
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

/** Submit the form as Enter in a field does, without a press of the button. */
function submit(target: HTMLElement): void {
  one(target, 'form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  flushSync();
}

/** Let awaited calls settle, then apply the state they wrote. */
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
  flushSync();
}

/** Type the password and press the main button. */
function signIn(target: HTMLElement): Attempt {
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

describe('without a used code held', () => {
  it.each([
    ['nothing', undefined],
    ['a valid code', flowWith('valid')]
  ])('renders no part of the screen over %s, before the page has mounted', (_name, held) => {
    const target = renderUnmounted(held);
    expect(target.querySelector(FRAME)).toBeNull();
    expect(target.querySelector('form')).toBeNull();
    expect(target.querySelector('h1')).toBeNull();
    expect(goto).not.toHaveBeenCalled();
  });

  it.each([
    ['nothing', undefined],
    ['a valid code', flowWith('valid')],
    ['a link request and no code', { request: HELD_REQUEST }]
  ])('renders nothing over %s', (_name, held) => {
    const target = renderUnmounted(held);
    flushSync();
    expect(target.querySelector(FRAME)).toBeNull();
    expect(target.textContent?.trim()).toBe('');
    expect(sendEntryLink).not.toHaveBeenCalled();
    expect(asked.length).toBe(0);
  });

  it('renders nothing of a refusal either, when the page is rendered after a post with nothing held', () => {
    const target = renderUnmounted(undefined, { form: { status: 400 } });
    flushSync();
    expect(target.textContent?.trim()).toBe('');
  });

  it('stays where it is over a used code', () => {
    const target = render();
    one(target, FRAME);
    expect(goto).not.toHaveBeenCalled();
  });

  it('renders nothing once the held code goes while it is shown', () => {
    const target = render();
    box.set({ entryFlow: undefined });
    flushSync();
    expect(target.querySelector(FRAME)).toBeNull();
  });
});

describe('the frame', () => {
  it('carries the marker of the screen and is idle', () => {
    const target = render();
    expect(stateOf(target)).toBe('idle');
  });

  it("has one heading that can take focus, with a title of its own, under the app's name", () => {
    const target = render();
    const heading = one(target, 'h1');
    expect(heading.getAttribute('tabindex')).toBe('-1');
    expect(heading.textContent?.trim()).toBe('contestantApp.register.signIn.title');
    expect(target.textContent).toContain('dynamic.contestantAppName.');
    heading.focus();
    expect(document.activeElement).toBe(heading);
  });

  it('says that the user has registered and what to enter', () => {
    const target = render();
    expect(target.textContent).toContain('contestantApp.register.signIn.ingress');
  });

  it('leads back to the registration page', () => {
    const target = render();
    const link = one(target, RETURN);
    expect(link.tagName).toBe('A');
    expect(link.getAttribute('href')).toBe(REGISTER_ROUTE);
    expect(link.textContent?.trim()).toBe('common.return');
  });

  it('has its actions in order: sign in, return', () => {
    const target = render();
    const actions = Array.from(
      one(target, 'section[aria-label="common.primaryActions"]').querySelectorAll('[data-testid]')
    ).map((element) => element.getAttribute('data-testid'));
    expect(actions).toEqual(['register-sign-in-submit', 'register-sign-in-return']);
  });
});

describe('the form', () => {
  it('is one form posted to the server, with validation left to the page', () => {
    const target = render();
    const form = one<HTMLFormElement>(target, 'form');
    expect(form.getAttribute('method')).toBe('POST');
    expect(form.noValidate).toBe(true);
    expect(form.getAttribute('action'), 'the form posts to its own address, which carries nothing').toBeNull();
    expect(form.id).not.toBe('');
  });

  it('holds the held code in a hidden field named code', () => {
    const target = render();
    const hidden = one<HTMLInputElement>(one(target, 'form'), 'input[name="code"]');
    expect(hidden.type).toBe('hidden');
    expect(hidden.value).toBe(HELD_CODE);
  });

  it('holds the code in that field and nowhere else in the document', () => {
    const target = render();
    expect(target.innerHTML.split(HELD_CODE).length - 1).toBe(1);
    expect(target.textContent).not.toContain(HELD_CODE);
  });

  it('holds the password field, declared as the current password and named by a label', () => {
    const target = render();
    const input = one<HTMLInputElement>(one(target, 'form'), PASSWORD);
    expect(input.name).toBe('password');
    expect(input.getAttribute('autocomplete')).toBe('current-password');
    expect(one(target, `label[for="${input.id}"]`).textContent?.trim()).toBe('common.password');
  });

  it('asks for no address and shows none', () => {
    const target = render();
    expect(target.querySelector('input[type="email"]')).toBeNull();
    expect(target.querySelector('input[name="email"]')).toBeNull();
    expect(target.querySelector('input[name="username"]')).toBeNull();
    const names = Array.from(target.querySelectorAll('input')).map((input) => input.name);
    expect(names.sort()).toEqual(['code', 'password']);
    expect(target.textContent).not.toContain('@');
  });

  it('links to the forgot-password page from inside the form', () => {
    const target = render();
    const link = one(one(target, 'form'), FORGOT_PASSWORD);
    expect(link.getAttribute('href')).toBe(buildRoute({ route: 'ContestantAppForgotPassword' }, { params: {} }));
  });

  it("has its submit button outside it, among the page's actions, tied to it by its id", () => {
    const target = render();
    const form = one<HTMLFormElement>(target, 'form');
    const button = one<HTMLButtonElement>(target, SUBMIT);
    expect(button.tagName).toBe('BUTTON');
    expect(button.type).toBe('submit');
    expect(button.getAttribute('form')).toBe(form.id);
    expect(form.contains(button)).toBe(false);
    expect(button.textContent?.trim()).toBe('common.login');
    expect(button.disabled).toBe(false);
  });

  it('is submitted by a press of that button, with the held code and the password', () => {
    const target = render();
    const attempt = signIn(target);
    expect(attempt.credentials).toEqual({ code: HELD_CODE, password: PASS_PHRASE });
  });
});

describe('signing in', () => {
  it('sends nothing with the password empty, says what to enter at the field and focuses it', () => {
    const target = render();
    press(target, SUBMIT);
    expect(asked.length).toBe(0);
    const input = one<HTMLInputElement>(target, PASSWORD);
    const error = one(target, PASSWORD_ERROR);
    expect(messageOf(error)).toBe('contestantApp.login.passwordRequired');
    expect(error.parentElement?.getAttribute('aria-live')).toBe('assertive');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')?.split(' ')).toContain(error.id);
    expect(document.activeElement).toBe(input);
    expect(stateOf(target)).toBe('idle');
    expect(labelOf(one(target, SUBMIT))).toBe('common.login');
  });

  it('clears that message when the password is edited', () => {
    const target = render();
    press(target, SUBMIT);
    expect(target.querySelector(PASSWORD_ERROR)).not.toBeNull();
    type(target, PASSWORD, 'a');
    expect(target.querySelector(PASSWORD_ERROR)).toBeNull();
  });

  it('sends a password of spaces alone', () => {
    const target = render();
    type(target, PASSWORD, '   ');
    press(target, SUBMIT);
    expect(asked[0].credentials.password).toBe('   ');
  });

  it('reads "Loading…" and sends nothing for a second submit while the sign-in runs', () => {
    const target = render();
    signIn(target);
    const button = one<HTMLButtonElement>(target, SUBMIT);
    expect(stateOf(target)).toBe('submitting');
    expect(labelOf(button)).toBe('common.loading');
    expect(button.disabled).toBe(true);
    press(target, SUBMIT);
    expect(asked.length, 'a press of the unavailable button submits nothing').toBe(1);
    submit(target);
    expect(asked.length, 'nor does a submit that reaches the page while one runs').toBe(1);
    expect(stateOf(target)).toBe('submitting');
    expect(one<HTMLInputElement>(target, PASSWORD).value).toBe(PASS_PHRASE);
  });

  it.each([
    [400, 'contestantApp.register.signIn.failed'],
    [403, 'contestantApp.login.noProfile'],
    [500, 'contestantApp.login.unknownError'],
    [429, 'contestantApp.login.unknownError']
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

  it('keeps the code and enables the button again, after a refusal', async () => {
    const target = render();
    const attempt = signIn(target);
    await attempt.answer({ refused: 400 });
    flushSync();
    expect(one<HTMLInputElement>(target, 'input[name="code"]').value).toBe(HELD_CODE);
    const button = one<HTMLButtonElement>(target, SUBMIT);
    expect(button.disabled).toBe(false);
    expect(button.textContent?.trim()).toBe('common.login');
    expect(goto).not.toHaveBeenCalled();
    expect(target.querySelector(PASSWORD_ERROR)).toBeNull();
  });

  it('leaves focus on the button after a refusal, also when the browser dropped it while the button was unavailable', async () => {
    const target = render();
    type(target, PASSWORD, PASS_PHRASE);
    const button = one<HTMLButtonElement>(target, SUBMIT);
    button.focus();
    press(target, SUBMIT);
    // jsdom keeps focus on a button that becomes disabled, where a browser may drop it: drop it by hand.
    const password = one(target, PASSWORD);
    password.focus();
    password.blur();
    expect(document.activeElement).toBe(document.body);
    await asked[0].answer({ refused: 400 });
    await settle();
    expect(document.activeElement).toBe(button);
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

  it('shows no refusal once it has signed in', async () => {
    const target = render();
    await signIn(target).answer({});
    expect(target.querySelector(FAILURE)).toBeNull();
    expect(stateOf(target)).toBe('idle');
  });
});

describe('a page rendered after a post', () => {
  it.each([
    [400, 'contestantApp.register.signIn.failed'],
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

describe('the links to the forgot-password page', () => {
  it('are both inside the form, as links that carry no address, since the screen holds none', () => {
    const target = render();
    const form = one(target, 'form');
    for (const selector of [FORGOT_PASSWORD, NO_PASSWORD_YET]) {
      const link = one(form, selector);
      expect(link.tagName).toBe('A');
      expect(link.getAttribute('href')).toBe(FORGOT_PASSWORD_ROUTE);
    }
    expect(one(target, NO_PASSWORD_YET).textContent?.trim()).toBe('common.account.noPasswordYet');
  });

  it.each<[string, Modes, boolean]>([
    ['the email mode', ['email', 'code'], true],
    ['the identity provider', ['identity_provider', 'code'], true],
    ['the code mode alone', ['code'], false]
  ])('offer the link for a user without a password with %s', (_name, candidate, offered) => {
    box.set({ candidateModes: candidate });
    const target = render();
    expect(target.querySelectorAll(NO_PASSWORD_YET).length).toBe(offered ? 1 : 0);
    expect(target.querySelectorAll(FORGOT_PASSWORD).length).toBe(1);
  });

  it('ask for nothing, and the screen says nothing of a link it would mail', async () => {
    const target = render();
    await settle();
    expect(target.querySelector('[data-testid="register-sign-in-request-link"]')).toBeNull();
    expect(target.textContent).not.toContain('contestantApp.register.signIn.noPasswordYetInfo');
    expect(sendEntryLink).not.toHaveBeenCalled();
    expect(goto).not.toHaveBeenCalled();
  });
});

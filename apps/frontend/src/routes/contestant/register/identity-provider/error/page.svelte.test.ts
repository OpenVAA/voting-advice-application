/**
 * The identity provider's error screen, mounted for real with its real support block against a fake contestant context.
 *
 * The page receives what its server load returns: the class and whether Try again is offered. The fake context is the shared `fakeContestantContext`. Its `t` returns its key, and its `getRoute` builds routes with the real `buildRoute` from an empty set of route params. Assertions are on the DOM rather than on component state.
 *
 * What this file holds:
 *
 * 1. **The frame** — the screen's marker with its class, and a heading per class that can take focus, under the app's name.
 * 2. **The sentence** — one per class.
 * 3. **The actions** — one way to support in every class but `noAccount`, each opening the support form with the identity-provider failure; in `cancelled` and `retry` a filled Try again and a sentence of the class whose own words are the support control, with no support button; in `noRetry` the filled support action, with no icon, and a text Try again; in `noAccount` a filled Register and no support; Return always.
 * 4. **Try again** — a link to the registration page with the provider's option named, rendered only while it is offered; in `noAccount` the same link, labelled Register.
 * 5. **Nothing echoed** — a crafted parameter on the page's address appears nowhere in the markup.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeContestantContext } from '#lib/contexts/contestant/contestantContext.testUtils.svelte.ts';
import { buildRoute } from '#lib/routes/index.ts';
import { page } from '$app/state';
import type { OidcErrorClass } from '#lib/contestant/utils/oidcError.ts';
import type { RouteOptions } from '#lib/routes/index.ts';

const { openSupportModal } = vi.hoisted(() => ({ openSupportModal: vi.fn() }));

const { context } = fakeContestantContext(
  {
    appSettings: {
      admin: { email: 'support@example.test' },
      contestantApp: { servedEntityTypes: { candidate: { registrationModes: [] } } }
    }
  },
  () => ({
    // A key translates to itself, followed by the values of its parameters, so a link given to a sentence is rendered with it.
    t: (key: string, params: Record<string, unknown> = {}) => [key, ...Object.values(params)].join(' '),
    getRoute: { current: (options: RouteOptions) => buildRoute(options, { params: {} }) },
    openSupportModal: { current: openSupportModal }
  })
);

vi.mock('#lib/contexts/contestant/index.ts', () => ({ getContestantContext: () => context }));

// `ContactSupport` reads the app context, which in the Contestant App is the contestant context's app half.
vi.mock('#lib/contexts/app/index.ts', async () => {
  const { getContestantContext } = await import('#lib/contexts/contestant/index.ts');
  const { asContestantAppContext } = await import('#lib/contexts/app/contestantAppContext.testUtils.ts');
  return { getAppContext: () => asContestantAppContext(getContestantContext()) };
});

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

const ErrorPage = (await import('./+page.svelte')).default;

const FRAME = '[data-testid="contestant-identity-provider-error"]';
const MESSAGE = '[data-testid="identity-provider-error-message"]';
const TRY_AGAIN = '[data-testid="identity-provider-error-try-again"]';
const RETURN = '[data-testid="identity-provider-error-return"]';
const SUPPORT = '[data-testid="contestant-contact-support"]';
const SUPPORT_SENTENCE = '[data-testid="contestant-identity-provider-error-support"]';

const LOGIN_ROUTE = buildRoute({ route: 'ContestantAppLogin' }, { params: {} });
const REGISTER_WITH_PROVIDER = buildRoute(
  { route: 'ContestantAppRegister', mode: 'identity_provider' } as RouteOptions,
  { params: {} }
);

const CLASSES: Array<OidcErrorClass> = ['cancelled', 'retry', 'noRetry', 'noAccount'];
/** The classes whose link to the registration page is labelled Try again. */
const TRY_AGAIN_CLASSES: Array<OidcErrorClass> = ['cancelled', 'retry', 'noRetry'];

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  openSupportModal.mockReset();
  page.url = new URL('http://localhost/') as typeof page.url;
});

/** Mount the page with what its load returns, and run its effects. */
function render(errorClass: OidcErrorClass, providerOffered = true): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(ErrorPage, { target, props: { data: { errorClass, providerOffered } } as never });
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  flushSync();
  return target;
}

function one<TElement extends HTMLElement = HTMLElement>(target: ParentNode, selector: string): TElement {
  const found = target.querySelectorAll<TElement>(selector);
  expect(found.length, `exactly one ${selector} should be rendered`).toBe(1);
  return found[0];
}

/** Whether a button is the filled one: every other variant is a ghost button. */
function isFilled(element: HTMLElement): boolean {
  return !element.classList.contains('btn-ghost');
}

describe('the frame', () => {
  it.each(CLASSES)('states the class %s', (errorClass) => {
    expect(one(render(errorClass), FRAME).getAttribute('data-error-class')).toBe(errorClass);
  });

  it.each(CLASSES)("has one heading for %s that can take focus, under the app's name", (errorClass) => {
    const target = render(errorClass);
    const heading = one(target, 'h1');
    expect(heading.getAttribute('tabindex')).toBe('-1');
    expect(heading.textContent?.trim()).toBe(`contestantApp.identityProvider.error.${errorClass}.title`);
  });

  it('gives each class its own heading', () => {
    const headings = CLASSES.map((errorClass) => one(render(errorClass), 'h1').textContent?.trim());
    expect(new Set(headings).size).toBe(CLASSES.length);
  });

  it('adds no dialog and names no element for a view transition', () => {
    const target = render('retry');
    expect(target.querySelector('dialog')).toBeNull();
    expect(Array.from(target.querySelectorAll(`${FRAME} [style*="view-transition-name"]`))).toEqual([]);
  });
});

describe('the sentence', () => {
  it.each(CLASSES)('is the sentence of %s', (errorClass) => {
    expect(one(render(errorClass), MESSAGE).textContent?.trim()).toBe(
      `contestantApp.identityProvider.error.${errorClass}.content`
    );
  });
});

describe('the actions', () => {
  it('render one support block in noRetry, a button that opens the support form with the identity-provider failure', () => {
    const support = one(render('noRetry'), SUPPORT);
    expect(support.tagName).toBe('BUTTON');
    expect(support.hasAttribute('href')).toBe(false);
    support.click();
    expect(openSupportModal).toHaveBeenCalledOnce();
    expect(openSupportModal).toHaveBeenCalledWith({ failure: 'identity-provider' });
  });

  it.each<OidcErrorClass>(['cancelled', 'retry'])(
    'in %s give support as a control inside its sentence that opens the support form, and no support button',
    (errorClass) => {
      const target = render(errorClass);
      const sentence = one(target, SUPPORT_SENTENCE);
      expect(sentence.textContent).toContain(`contestantApp.identityProvider.error.${errorClass}.support`);
      expect(sentence.querySelectorAll('a')).toHaveLength(0);
      const controls = sentence.querySelectorAll<HTMLButtonElement>('button');
      expect(controls).toHaveLength(1);
      expect(controls[0].textContent).toBe('contestantApp.common.contactSupportLink');
      expect(target.querySelectorAll(SUPPORT)).toHaveLength(0);
      controls[0].click();
      expect(openSupportModal).toHaveBeenCalledOnce();
      expect(openSupportModal).toHaveBeenCalledWith({ failure: 'identity-provider' });
    }
  );

  it.each<OidcErrorClass>(['cancelled', 'retry'])(
    'in %s fill Try again, after which the support sentence follows',
    (errorClass) => {
      const target = render(errorClass);
      const tryAgain = one(target, TRY_AGAIN);
      expect(isFilled(tryAgain)).toBe(true);
      expect(
        tryAgain.compareDocumentPosition(one(target, SUPPORT_SENTENCE)) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    }
  );

  it.each(CLASSES)('lead back to the login screen in %s', (errorClass) => {
    const back = one(render(errorClass), RETURN);
    expect(back.tagName).toBe('A');
    expect(back.getAttribute('href')).toBe(LOGIN_ROUTE);
  });

  it('in noRetry fill the support action and leave Try again a text button', () => {
    const target = render('noRetry');
    expect(isFilled(one(target, SUPPORT))).toBe(true);
    expect(one(target, SUPPORT).querySelectorAll('svg')).toHaveLength(0);
    expect(isFilled(one(target, TRY_AGAIN))).toBe(false);
    expect(target.textContent).not.toContain('contestantApp.identityProvider.error.retry.support');
    expect(target.textContent).not.toContain('contestantApp.identityProvider.error.cancelled.support');
    expect(target.querySelectorAll(SUPPORT_SENTENCE)).toHaveLength(0);
  });

  it('in noAccount fill Register, and offer no support', () => {
    const target = render('noAccount');
    const register = one(target, TRY_AGAIN);
    expect(isFilled(register)).toBe(true);
    expect(register.textContent).toContain('contestantApp.register.register');
    expect(target.querySelectorAll(SUPPORT)).toHaveLength(0);
    expect(target.querySelectorAll(SUPPORT_SENTENCE)).toHaveLength(0);
  });

  it.each(CLASSES)('fill one action at most in %s', (errorClass) => {
    const target = render(errorClass);
    const filled = Array.from(target.querySelectorAll<HTMLElement>('.btn')).filter(isFilled);
    expect(filled).toHaveLength(1);
  });
});

describe('Try again', () => {
  it.each(CLASSES)("in %s is a link to the registration page with the provider's option named", (errorClass) => {
    const link = one(render(errorClass), TRY_AGAIN);
    expect(link.tagName).toBe('A');
    expect(link.getAttribute('href')).toBe(REGISTER_WITH_PROVIDER);
    expect(link.getAttribute('href')).toContain('mode=identity_provider');
  });

  it.each(TRY_AGAIN_CLASSES)('in %s is labelled Try again', (errorClass) => {
    expect(one(render(errorClass), TRY_AGAIN).textContent).toContain('contestantApp.identityProvider.error.tryAgain');
  });

  it.each(TRY_AGAIN_CLASSES)('in %s is not rendered while it is not offered, and Return still is', (errorClass) => {
    const target = render(errorClass, false);
    expect(target.querySelectorAll(TRY_AGAIN)).toHaveLength(0);
    one(target, RETURN);
    one(target, errorClass === 'noRetry' ? SUPPORT : SUPPORT_SENTENCE);
  });

  it('in noAccount is not rendered while it is not offered, and Return still is', () => {
    const target = render('noAccount', false);
    expect(target.querySelectorAll(TRY_AGAIN)).toHaveLength(0);
    one(target, RETURN);
  });
});

describe('nothing echoed', () => {
  it('renders no part of a crafted parameter on its address', () => {
    page.url = new URL(
      'http://localhost/contestant/register/identity-provider/error?error=xss-marker-1234'
    ) as typeof page.url;
    for (const errorClass of CLASSES) {
      const target = render(errorClass);
      expect(target.innerHTML).not.toContain('xss-marker-1234');
    }
  });
});

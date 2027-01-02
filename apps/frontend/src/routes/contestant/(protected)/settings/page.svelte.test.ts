/**
 * The settings page of the Contestant App, mounted for real against a fake contestant context, a fake component context and a stubbed endpoint.
 *
 * Messages render as their keys, a message with a payload as its key followed by the payload, so a case reads which sentence is shown and not its words.
 *
 * What this file holds:
 *
 * 1. **A proved address** — the account's address in the locked field with its description, nothing of a pending address, and the address given to the change-password form as its user name.
 * 2. **An address awaiting its link** — the pending address in the locked field with the sentence that it has not been confirmed, Send again with its count and status, and no user name for the change-password form.
 * 3. **Another address** — "Use another email address" shows the address fields and the save button; an incomplete pair sends nothing; a valid pair is saved and the loads rerun; an address another account holds is told at the address field; any other failure is told under the fields; the count of Send again runs on while the fields are shown and after a new address is saved.
 * 4. **No address** — no address anywhere.
 * 5. **The way back** — Return leads to the app's root, which names no entity: the page is the user's own and is reached from every state, with no entity, one or several.
 * 6. **A password change** — its failure is put into an assertive live region, and its success into a status region, each rendered before the press, so that the message is announced; a press with a new password the form does not accept saves nothing and leads to the field.
 * 7. **The second factor before a password change** — while the page's data says it is needed, the code is asked for in place of the password fields; a right code reruns the loads, shows the fields and moves focus to the first.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RESEND_WAIT_SECONDS } from '#lib/auth/entryFlow/index.ts';
import { fakeContestantContext } from '#lib/contexts/contestant/contestantContext.testUtils.svelte.ts';
import type { BasicUserData, DataWriter } from '#lib/api/base/dataWriter.type.ts';
import type { PageData } from './$types';

const { deleteAccount, refreshAll, register, setPassword, verifySecondFactor } = vi.hoisted(() => ({
  setPassword: vi.fn(),
  deleteAccount: vi.fn(),
  verifySecondFactor: vi.fn(),
  refreshAll: vi.fn(),
  register: vi.fn<DataWriter['registerIdentityProviderAccount']>()
}));

/** A message with a payload renders as its key followed by the payload. */
function t(key: string, payload?: Record<string, unknown>): string {
  return payload ? `${key} ${JSON.stringify(payload)}` : key;
}

// The box's `user` is the user-level data the fake context answers with, reactive as the real accessor is.
const { context, box } = fakeContestantContext({ user: undefined as BasicUserData | undefined }, () => ({
  t,
  track: vi.fn(),
  logout: vi.fn(async () => undefined),
  registerIdentityProviderAccount: register
}));

vi.mock('#lib/contexts/contestant/index.ts', () => ({ getContestantContext: () => context }));

vi.mock('#lib/contexts/app/index.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getAppContext: () => ({ track: () => undefined })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    t: context.t,
    locale: 'en',
    locales: ['en'],
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

vi.mock('#lib/contexts/auth/index.ts', () => ({
  getAuthContext: () => ({ enrollSecondFactor: vi.fn(), verifySecondFactor, setPassword, deleteAccount })
}));

vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({
    video: { hasContent: false },
    setRouteTitle: () => undefined,
    pageStyles: { use: () => undefined }
  })
}));

// The other members stay the resolvable stubs: components the page reaches import them too.
vi.mock('$app/navigation', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  refreshAll
}));

// jsdom has no `window.matchMedia`, and `svelte/motion` reads it when the `#layouts/main` barrel loads the header. The stub answers "no preference".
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

const Page = (await import('./+page.svelte')).default;

const PENDING = 'waiting@example.org';
const PROVED = 'proved@example.org';
const TYPED = 'typed@example.org';

const SEL = {
  email: '[data-testid="settings-email"]',
  resend: '[data-testid="settings-email-pending-resend"]',
  countdown: '[data-testid="settings-email-pending-countdown"]',
  status: '[data-testid="settings-email-pending-status"]',
  change: '[data-testid="settings-email-pending-change"]',
  save: '[data-testid="settings-email-save"]',
  error: '[data-testid="settings-email-error"]',
  mailLanguage: '[data-testid="settings-mail-language"]',
  entryEmail: '[data-testid="email-entry-email"]',
  entryConfirmation: '[data-testid="email-entry-confirmation"]',
  entryEmailError: '[data-testid="email-entry-email-error"]',
  username: 'input[autocomplete="username"]',
  return: '[data-testid="settings-return"]'
};

const KEY = {
  emailDescription: 'contestantApp.settings.emailDescription',
  emailPendingInfo: 'contestantApp.settings.emailPendingInfo',
  mailLanguage: 'contestantApp.settings.mailLanguage',
  saveEmail: 'contestantApp.settings.saveEmail',
  changeAddress: 'common.account.emailSent.changeAddress',
  resend: 'common.account.emailSent.resend',
  resendRequested: 'common.account.emailSent.resendRequested',
  resendReady: 'common.account.emailSent.resendReady',
  emailInUse: 'contestantApp.identityProvider.emailInUse',
  emailInvited: 'contestantApp.identityProvider.emailInvited',
  saveFailed: 'contestantApp.identityProvider.saveFailed'
};

/** User-level data, changed by `overrides`. */
function userWith(overrides: Partial<Omit<BasicUserData, 'settings'>> = {}): BasicUserData {
  return {
    id: 'user-1',
    settings: {},
    email: '',
    username: '',
    termsOfUseAccepted: '2026-01-01T00:00:00Z',
    passwordSet: false,
    address: { state: 'none', pendingTaken: false },
    ownOrganizationId: null,
    ownOrganizationUnnamed: false,
    ...overrides
  };
}

const PENDING_USER = userWith({ address: { state: 'pending', email: PENDING } });
const PROVED_USER = userWith({ address: { state: 'proved' }, email: PROVED, username: PROVED, passwordSet: true });

let teardown: Array<() => void> = [];

beforeEach(() => {
  refreshAll.mockResolvedValue(undefined);
  register.mockResolvedValue('saved');
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  pageData.secondFactorNeeded = false;
  vi.useRealTimers();
  vi.resetAllMocks();
});

/** The page's data, changed by a rerun load. */
const pageData = $state({ secondFactorNeeded: false });

/** Mount the page for a user. */
function render(user: BasicUserData | undefined): HTMLElement {
  box.set({ user });
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(Page, {
    target,
    props: {
      get data() {
        return pageData as PageData;
      }
    }
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

function one<TElement extends Element = HTMLElement>(target: ParentNode, selector: string): TElement {
  const found = target.querySelectorAll<TElement>(selector);
  expect(found, `exactly one ${selector}`).toHaveLength(1);
  return found[0];
}

/** The locked address control, which carries the test id itself. */
function addressControl(target: HTMLElement): HTMLInputElement {
  return one<HTMLInputElement>(target, SEL.email);
}

/** The section of the address: the locked control with its label and info line, and what goes with it. */
function addressSection(target: HTMLElement): HTMLElement {
  return addressControl(target).closest('section')!;
}

/** The assertive live regions under `root` that hold no message yet: an error announced into one of them was put into a region that existed before it. */
function emptyAssertiveRegions(root: HTMLElement): Array<Element> {
  return [...root.querySelectorAll('[aria-live="assertive"]')].filter((region) => region.childElementCount === 0);
}

/** Let the awaited calls of a handler settle, then apply the state they wrote. */
async function settle(): Promise<void> {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
  flushSync();
}

async function press(target: HTMLElement, selector: string): Promise<void> {
  const element = one(target, selector);
  element.focus();
  element.click();
  await settle();
}

/** Type into a control the way a browser reports it. */
function type(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
}

/** The intents the page posted, in order. */
function requests(): Array<Parameters<DataWriter['registerIdentityProviderAccount']>[0]> {
  return register.mock.calls.map(([opts]) => opts);
}

describe('the settings page — a proved address', () => {
  it('shows the account’s address with its description, and nothing of a pending address', () => {
    const target = render(PROVED_USER);

    expect(addressControl(target).value).toBe(PROVED);
    expect(addressSection(target).textContent).toContain(KEY.emailDescription);
    expect(target.textContent).not.toContain(KEY.emailPendingInfo);
    for (const selector of [SEL.resend, SEL.status, SEL.change, SEL.save, SEL.entryEmail])
      expect(target.querySelector(selector), selector).toBeNull();
  });

  it('says which language mail to the user is sent in, under the address', () => {
    const target = render(PROVED_USER);

    expect(addressSection(target).querySelector(SEL.mailLanguage)?.textContent?.trim()).toBe(KEY.mailLanguage);
  });

  it('gives the change-password form the account’s address as its user name', () => {
    const target = render(PROVED_USER);

    expect(one<HTMLInputElement>(target, SEL.username).value).toBe(PROVED);
  });
});

describe('the settings page — an address awaiting its link', () => {
  it('shows the pending address in the locked field, saying it has not been confirmed, with Send again and Use another email address', () => {
    const target = render(PENDING_USER);

    const control = addressControl(target);
    expect(control.value).toBe(PENDING);
    expect(addressSection(target).textContent).toContain(KEY.emailPendingInfo);
    expect(addressSection(target).textContent).not.toContain(KEY.emailDescription);
    expect(control.labels?.[0]?.textContent).toContain('common.email');
    const resend = one(target, SEL.resend);
    expect(resend.textContent).toContain(KEY.resend);
    expect(resend.hasAttribute('aria-disabled')).toBe(false);
    expect(one(target, SEL.change).textContent).toContain(KEY.changeAddress);
    const status = one(target, SEL.status);
    expect(status.getAttribute('role')).toBe('status');
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(status.textContent?.trim()).toBe('');
    expect(target.querySelector(SEL.entryEmail)).toBeNull();
    expect(target.querySelector(SEL.save)).toBeNull();
  });

  it('gives the change-password form no user name', () => {
    const target = render(PENDING_USER);

    expect(target.querySelector(SEL.username)).toBeNull();
    expect(target.innerHTML).not.toContain('autocomplete="username"');
  });

  it('asks for the link again, announces it, and is unavailable but focused, with its count in its name, until the count ends', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    register.mockResolvedValue('sent');
    const target = render(PENDING_USER);

    await press(target, SEL.resend);

    expect(requests()).toEqual([{ intent: 'resend' }]);
    const resend = one(target, SEL.resend);
    expect(document.activeElement).toBe(resend);
    expect(resend.getAttribute('aria-disabled')).toBe('true');
    const countdown = one(target, SEL.countdown);
    expect(resend.hasAttribute('aria-describedby'), 'the count is in the name alone').toBe(false);
    expect(resend.contains(countdown), 'the count is inside Send again').toBe(true);
    expect(countdown.textContent).toContain('common.account.emailSent.resendIn');
    expect(countdown.textContent).toContain(`"seconds":${RESEND_WAIT_SECONDS}`);
    expect(one(target, SEL.status).textContent?.trim()).toBe(KEY.resendRequested);

    await press(target, SEL.resend);
    expect(register).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(RESEND_WAIT_SECONDS * 1000);
    flushSync();
    expect(one(target, SEL.resend).hasAttribute('aria-disabled')).toBe(false);
    expect(target.querySelector(SEL.countdown)).toBeNull();
    expect(one(target, SEL.status).textContent?.trim()).toBe(KEY.resendReady);
  });
});

describe('the settings page — another address', () => {
  it('shows the address fields and the save button in place, with focus on the first field, and keeps the pending address until a new one is saved', async () => {
    const target = render(PENDING_USER);

    await press(target, SEL.change);

    expect(document.activeElement).toBe(one(target, SEL.entryEmail));
    expect(one(target, SEL.save).textContent).toContain(KEY.saveEmail);
    expect(one<HTMLButtonElement>(target, SEL.save).getAttribute('type')).toBe('submit');
    expect(target.querySelector(SEL.change)).toBeNull();
    expect(addressControl(target).value).toBe(PENDING);
    expect(register).not.toHaveBeenCalled();
  });

  it('sends nothing for a pair of fields in error', async () => {
    const target = render(PENDING_USER);
    await press(target, SEL.change);

    type(one<HTMLInputElement>(target, SEL.entryEmail), TYPED);
    type(one<HTMLInputElement>(target, SEL.entryConfirmation), 'other@example.org');
    await press(target, SEL.save);

    expect(register).not.toHaveBeenCalled();
    expect(refreshAll).not.toHaveBeenCalled();
  });

  it('saves a valid address, reruns the loads and shows the address the loads read as pending', async () => {
    const target = render(PENDING_USER);
    await press(target, SEL.change);

    type(one<HTMLInputElement>(target, SEL.entryEmail), TYPED);
    type(one<HTMLInputElement>(target, SEL.entryConfirmation), TYPED);
    await press(target, SEL.save);

    expect(requests()).toEqual([{ intent: 'save', email: TYPED }]);
    expect(refreshAll).toHaveBeenCalledTimes(1);

    box.set({ user: userWith({ address: { state: 'pending', email: TYPED } }) });
    flushSync();
    expect(addressControl(target).value).toBe(TYPED);
    expect(target.querySelector(SEL.entryEmail)).toBeNull();
    one(target, SEL.change);
  });

  it('keeps the count of Send again running while the address fields are shown and after a new address is saved', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    register.mockResolvedValue('sent');
    const target = render(PENDING_USER);
    await press(target, SEL.resend);

    vi.advanceTimersByTime(1000);
    flushSync();
    await press(target, SEL.change);

    expect(one(target, SEL.resend).getAttribute('aria-disabled')).toBe('true');
    expect(one(target, SEL.countdown).textContent).toContain(`"seconds":${RESEND_WAIT_SECONDS - 1}`);
    expect(one(target, SEL.status).textContent?.trim()).toBe(KEY.resendRequested);

    register.mockResolvedValue('saved');
    type(one<HTMLInputElement>(target, SEL.entryEmail), TYPED);
    type(one<HTMLInputElement>(target, SEL.entryConfirmation), TYPED);
    await press(target, SEL.save);
    box.set({ user: userWith({ address: { state: 'pending', email: TYPED } }) });
    flushSync();

    expect(target.querySelector(SEL.entryEmail)).toBeNull();
    expect(one(target, SEL.resend).getAttribute('aria-disabled')).toBe('true');
    expect(one(target, SEL.status).textContent?.trim()).toBe(KEY.resendRequested);

    vi.advanceTimersByTime((RESEND_WAIT_SECONDS - 1) * 1000);
    flushSync();
    expect(one(target, SEL.resend).hasAttribute('aria-disabled')).toBe(false);
    expect(one(target, SEL.status).textContent?.trim()).toBe(KEY.resendReady);
  });

  it('tells an address another account holds at the address field, with focus there, and reruns nothing', async () => {
    register.mockResolvedValue('in-use');
    const target = render(PENDING_USER);
    await press(target, SEL.change);

    type(one<HTMLInputElement>(target, SEL.entryEmail), TYPED);
    type(one<HTMLInputElement>(target, SEL.entryConfirmation), TYPED);
    await press(target, SEL.save);
    await settle();

    const error = one(target, SEL.entryEmailError);
    expect(error.getAttribute('data-reason')).toBe('in-use');
    expect(error.textContent).toContain(KEY.emailInUse);
    expect(document.activeElement).toBe(one(target, SEL.entryEmail));
    expect(refreshAll).not.toHaveBeenCalled();
    expect(target.querySelector(SEL.error)).toBeNull();
  });

  it('tells an address an open invitation is addressed to at the address field, with focus there, and reruns nothing', async () => {
    register.mockResolvedValue('invited');
    const target = render(PENDING_USER);
    await press(target, SEL.change);

    type(one<HTMLInputElement>(target, SEL.entryEmail), TYPED);
    type(one<HTMLInputElement>(target, SEL.entryConfirmation), TYPED);
    await press(target, SEL.save);
    await settle();

    const error = one(target, SEL.entryEmailError);
    expect(error.textContent).toContain(KEY.emailInvited);
    expect(error.getAttribute('data-reason')).toBe('invited');
    expect(document.activeElement).toBe(one(target, SEL.entryEmail));
    expect(refreshAll).not.toHaveBeenCalled();
    expect(target.querySelector(SEL.error)).toBeNull();
  });

  it('tells any other failure under the fields, keeps what was typed and reruns nothing', async () => {
    register.mockResolvedValue('failed');
    const target = render(PENDING_USER);
    await press(target, SEL.change);

    type(one<HTMLInputElement>(target, SEL.entryEmail), TYPED);
    type(one<HTMLInputElement>(target, SEL.entryConfirmation), TYPED);
    const regions = emptyAssertiveRegions(addressSection(target));
    await press(target, SEL.save);

    const error = one(target, SEL.error);
    expect(regions).toContain(error.parentElement);
    expect(error.textContent).toContain(KEY.saveFailed);
    expect(one<HTMLInputElement>(target, SEL.entryEmail).value).toBe(TYPED);
    expect(refreshAll).not.toHaveBeenCalled();
  });
});

describe('the settings page — no address', () => {
  it('shows no address, nothing of a pending address and no user name', () => {
    const target = render(userWith({ address: { state: 'none', pendingTaken: false } }));

    expect(addressControl(target).value).toBe('');
    for (const selector of [SEL.resend, SEL.status, SEL.change, SEL.username])
      expect(target.querySelector(selector), selector).toBeNull();
  });
});

describe('the settings page — the way back', () => {
  it.each([
    ['a proved address', PROVED_USER],
    ['an address awaiting its link', PENDING_USER],
    ['no address', userWith({ address: { state: 'none', pendingTaken: false } })]
  ] as const)('leads Return to the app root, for %s', (_, user) => {
    const target = render(user);

    expect(one<HTMLAnchorElement>(target, SEL.return).getAttribute('href')).toBe('/route/ContestantAppHome');
  });
});

describe('the settings page — a password change', () => {
  /** A password that satisfies every enforced rule. */
  const NEW_PASSWORD = 'Abcdef1!';
  /** The password rule list validates on a 200 ms debounce. */
  const DEBOUNCE_MS = 200;
  const PASSWORD = {
    field: '[data-testid="password-setter-password"] input',
    confirmation: '[data-testid="password-setter-confirmation"] input',
    fieldError: '[data-testid="password-setter-password-error"]',
    submit: '[data-testid="settings-update-password"]',
    error: '[data-testid="settings-password-error"]',
    updated: '[data-testid="settings-password-updated"]'
  };
  const CHANGE_FAILED = 'common.account.setPassword.error';
  const UPDATED = 'common.account.settings.password.updated';

  /** Type a valid new password into both fields and let the rule list judge it. */
  function typeNewPassword(target: HTMLElement): void {
    for (const selector of [PASSWORD.field, PASSWORD.confirmation]) {
      const input = one<HTMLInputElement>(target, selector);
      input.value = NEW_PASSWORD;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      flushSync();
    }
    vi.advanceTimersByTime(DEBOUNCE_MS);
    flushSync();
  }

  /** The regions of the form, which are rendered and empty before any press: the assertive ones, and the status region. */
  function regionsOf(target: HTMLElement): { assertive: Array<Element>; updated: HTMLElement } {
    const updated = one(target, PASSWORD.updated);
    expect(target.querySelector(PASSWORD.error)).toBeNull();
    expect(updated.getAttribute('role')).toBe('status');
    expect(updated.textContent?.trim()).toBe('');
    return { assertive: emptyAssertiveRegions(target), updated };
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });

  it('puts a failed change into an assertive region rendered before the press', async () => {
    setPassword.mockResolvedValue({ type: 'failure' });
    const target = render(PROVED_USER);
    const { assertive, updated } = regionsOf(target);
    typeNewPassword(target);

    await press(target, PASSWORD.submit);

    expect(setPassword).toHaveBeenCalledWith({ password: NEW_PASSWORD, currentPassword: undefined });
    const error = one(target, PASSWORD.error);
    expect(assertive).toContain(error.parentElement);
    expect(error.textContent).toContain(CHANGE_FAILED);
    expect(updated.textContent?.trim()).toBe('');
  });

  it('puts a stored change into the status region rendered before the press', async () => {
    setPassword.mockResolvedValue({ type: 'success' });
    const target = render(PROVED_USER);
    const { updated } = regionsOf(target);
    typeNewPassword(target);

    await press(target, PASSWORD.submit);

    expect(one(target, PASSWORD.updated)).toBe(updated);
    expect(updated.textContent).toContain(UPDATED);
    expect(target.querySelector(PASSWORD.error)).toBeNull();
  });

  it('keeps the button pressable with no new password, saves nothing and says why at the field, with focus there', async () => {
    const target = render(PROVED_USER);
    expect(one<HTMLButtonElement>(target, PASSWORD.submit).disabled).toBe(false);

    await press(target, PASSWORD.submit);

    expect(setPassword).not.toHaveBeenCalled();
    expect(one(target, PASSWORD.fieldError).textContent).toContain('common.account.setPassword.passwordNotValid');
    expect(document.activeElement).toBe(one(target, PASSWORD.field));
  });

  it.each([
    ['current-password-required', 'common.account.settings.password.currentRequired'],
    ['current-password-wrong', 'common.account.settings.password.currentWrong']
  ] as const)('sends the current password, and says %s on its field, with focus there', async (reason, message) => {
    setPassword.mockResolvedValue({ type: 'refused', reason });
    const target = render(PROVED_USER);
    regionsOf(target);
    const current = one<HTMLInputElement>(target, 'input[autocomplete="current-password"]');
    type(current, 'old-password');
    typeNewPassword(target);

    await press(target, PASSWORD.submit);

    expect(setPassword).toHaveBeenCalledWith({ password: NEW_PASSWORD, currentPassword: 'old-password' });
    expect(one(target, '[data-testid="settings-current-password-error"]').textContent).toContain(message);
    expect(document.activeElement).toBe(current);
    expect(target.querySelector(PASSWORD.error)).toBeNull();
  });
});

describe('the settings page — the second factor before a password change', () => {
  const CODE = 'input[autocomplete="one-time-code"]';
  const FIELDS = '[data-testid="settings-new-password"]';
  const SUBMIT = '[data-testid="second-factor-submit"]';

  it('asks for the code in place of the password fields, and shows them with focus on the first once it is given', async () => {
    pageData.secondFactorNeeded = true;
    verifySecondFactor.mockResolvedValue({ type: 'success' });
    refreshAll.mockImplementation(async () => {
      pageData.secondFactorNeeded = false;
    });
    const target = render(PROVED_USER);
    expect(target.querySelector(FIELDS)).toBeNull();

    type(one<HTMLInputElement>(target, CODE), '123456');
    await press(target, SUBMIT);

    expect(verifySecondFactor).toHaveBeenCalledWith({ code: '123456', factorId: undefined });
    expect(target.querySelector(CODE)).toBeNull();
    one(target, FIELDS);
    expect(document.activeElement).toBe(one(target, 'input[autocomplete="current-password"]'));
  });

  it('keeps asking, and reruns nothing, after a wrong code', async () => {
    pageData.secondFactorNeeded = true;
    verifySecondFactor.mockResolvedValue({ type: 'failure', reason: 'wrong' });
    const target = render(PROVED_USER);

    type(one<HTMLInputElement>(target, CODE), '123456');
    await press(target, SUBMIT);

    expect(refreshAll).not.toHaveBeenCalled();
    expect(target.textContent).toContain('adminApp.secondFactor.form.wrongCode');
    expect(target.querySelector(FIELDS)).toBeNull();
  });
});

describe('deleting the account', () => {
  const START = '[data-testid="settings-delete-account"]';
  const CONFIRM = '[data-testid="settings-delete-account-confirm"]';
  const CANCEL = '[data-testid="settings-delete-account-cancel"]';
  const ERROR = '[data-testid="settings-delete-account-error"]';

  it('asks to confirm with focus on the confirming button, and Cancel deletes nothing and returns focus', async () => {
    const target = render(PROVED_USER);
    await press(target, START);
    expect(document.activeElement).toBe(one(target, CONFIRM));

    await press(target, CANCEL);

    expect(deleteAccount).not.toHaveBeenCalled();
    expect(target.querySelector(CONFIRM)).toBeNull();
    expect(document.activeElement).toBe(one(target, START));
  });

  it('deletes the account once confirmed and then signs the user out', async () => {
    deleteAccount.mockResolvedValue({ type: 'success' });
    const target = render(PROVED_USER);
    await press(target, START);
    await press(target, CONFIRM);

    expect(deleteAccount).toHaveBeenCalledTimes(1);
    expect(context.track).toHaveBeenCalledWith('contestantAccount_deleted');
    expect(context.logout).toHaveBeenCalledTimes(1);
  });

  it('says a refusal as an alert in its own words, returns to Delete my account with focus and does not sign out', async () => {
    deleteAccount.mockResolvedValue({ type: 'failure' });
    const target = render(PROVED_USER);
    await press(target, START);
    await press(target, CONFIRM);

    expect(one(target, ERROR).textContent).toContain('contestantApp.settings.deleteAccount.refused');
    expect(target.querySelector(CONFIRM)).toBeNull();
    expect(document.activeElement).toBe(one(target, START));
    expect(context.track).not.toHaveBeenCalled();
    expect(context.logout).not.toHaveBeenCalled();
  });

  it('says a deletion that threw as a failure, and does not sign out', async () => {
    deleteAccount.mockRejectedValue(new Error('network'));
    const target = render(PROVED_USER);
    await press(target, START);
    await press(target, CONFIRM);

    expect(one(target, ERROR).textContent).toContain('common.account.settings.deleteAccount.error');
    expect(context.logout).not.toHaveBeenCalled();
  });
});

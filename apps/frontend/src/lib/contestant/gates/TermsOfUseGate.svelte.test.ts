/**
 * `TermsOfUseGate`, mounted for real against a fake contestant context, for the usage-data choice offered with the terms.
 *
 * What this file holds:
 *
 * 1. **The opt-in is offered only when a consent can be asked.** With tracking on in gated mode and the notice facts present, the unticked box is rendered under the terms; with `trackEvents` off, in consent-free mode, under Global Privacy Control, without the notice facts or with no provider configured it is not.
 * 2. **Accepting the terms never writes a consent.** Accepting with the box unticked writes nothing; ticking the box writes `granted` once, from the box, and accepting adds nothing. With no box nothing is written either, and a failed acceptance writes nothing.
 * 3. **Nothing in the gate says that accepting the terms allows usage data.** In every state no `privacy.usageData.` text is rendered and nothing reads "by accepting the terms". When no choice is offered but a provider is configured, the gate points to the Contestant privacy page instead.
 * 4. **A rerun that fails after a recorded acceptance is not a failed save.** It is logged as the rerun's failure and the save-failed message is not shown.
 * 5. **A failed acceptance gives the focus back to Continue** when the browser dropped it to the page body while Continue was disabled.
 */

import { log } from '@openvaa/app-shared';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnalyticsProjection } from '$lib/analytics/modes';
import type { SendPolicyInput } from '$lib/contexts/app/tracking/sendPolicy';
import type { UserPreferences } from '$lib/contexts/app/userPreferences.type';

const { acceptTermsOfUse, box, context, invalidateAll, setDataConsent } = vi.hoisted(() => {
  const box = {
    policy: undefined as unknown as SendPolicyInput,
    preferences: {} as Partial<UserPreferences>
  };
  const acceptTermsOfUse = vi.fn();
  const invalidateAll = vi.fn();
  const setDataConsent = vi.fn();
  /** One object for the contestant context the gate reads and the app context the terms read. */
  const context = {
    t: (key: string, params?: Record<string, unknown>) => (params ? `${key} ${Object.values(params).join(' ')}` : key),
    getRoute: { current: (route: string) => (route === 'ContestantAppPrivacy' ? '/contestant/privacy' : `/${route}`) },
    logout: vi.fn(async () => undefined),
    acceptTermsOfUse,
    setDataConsent,
    get appSettings() {
      return { analytics: { trackEvents: box.policy.trackEvents }, survey: undefined };
    },
    userPreferences: {
      get current() {
        return box.preferences;
      }
    },
    analyticsPolicy: {
      get current() {
        return box.policy;
      }
    }
  };
  return { acceptTermsOfUse, box, context, invalidateAll, setDataConsent };
});

vi.mock('$lib/contexts/contestant/contestantContext.svelte', () => ({ getContestantContext: () => context }));
vi.mock('$lib/contexts/app', () => ({ getAppContext: () => context }));

vi.mock('$lib/contexts/component', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

vi.mock('$lib/contexts/layout', () => ({
  getLayoutContext: () => ({ video: { hasContent: false }, setRouteTitle: () => undefined })
}));

// The other members stay the resolvable stubs: components the gate reaches import them too.
vi.mock('$app/navigation', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  invalidateAll
}));

// jsdom has no `window.matchMedia`, and `svelte/motion` reads it when the gate's layout components are imported. The stub answers "no preference".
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

const TermsOfUseGate = (await import('./TermsOfUseGate.svelte')).default;

const OPT_IN = '[data-testid="terms-usage-data-opt-in"]';
const PRIVACY_LINK = 'a[href="/contestant/privacy"]';

/** A send-policy input with tracking on in gated mode, a provider configured with its notice facts, no Global Privacy Control and no stored choice, changed by `overrides`. */
function policyInput(
  overrides: Partial<Omit<SendPolicyInput, 'projection'>> & { projection?: Partial<AnalyticsProjection> } = {}
): SendPolicyInput {
  const { projection, ...rest } = overrides;
  return {
    projection: {
      active: true,
      consentMode: 'gated',
      visitIdMode: 'memory',
      notice: {
        retentionDays: 37,
        controller: { name: 'Example Research Org', contact: 'privacy@example.org' },
        processor: 'posthog-eu'
      },
      ...projection
    },
    globalPrivacyControl: false,
    trackEvents: true,
    app: 'contestant',
    appOpen: true,
    consent: undefined,
    ...rest
  };
}

let teardown: Array<() => void> = [];

beforeEach(() => {
  box.policy = policyInput();
  box.preferences = {};
  acceptTermsOfUse.mockResolvedValue({ type: 'success' });
  invalidateAll.mockResolvedValue(undefined);
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

function render(): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(TermsOfUseGate, { target, props: {} });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

function optInOf(target: HTMLElement): HTMLInputElement | null {
  return target.querySelector<HTMLInputElement>(OPT_IN);
}

/** Tick or untick a checkbox as a user does. */
function setChecked(checkbox: HTMLInputElement, checked: boolean): void {
  checkbox.checked = checked;
  checkbox.dispatchEvent(new Event('change', { bubbles: true }));
  checkbox.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}

/** Let the submit handler's awaited calls settle, then apply the state they wrote. */
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
  flushSync();
}

/** Tick the acceptance checkbox and press Continue. */
async function acceptAndSubmit(target: HTMLElement): Promise<void> {
  const terms = target.querySelector<HTMLInputElement>('[data-testid="terms-checkbox"]');
  expect(terms, 'the terms checkbox should be rendered').not.toBeNull();
  setChecked(terms!, true);
  const submit = target.querySelector<HTMLButtonElement>('[data-testid="terms-of-use-submit"]');
  expect(submit, 'the Continue button should be rendered').not.toBeNull();
  submit!.click();
  await settle();
}

const NOT_OFFERED = [
  { name: 'trackEvents is off', input: () => policyInput({ trackEvents: false }), pointer: true },
  {
    name: 'the consent mode is free',
    input: () => policyInput({ projection: { consentMode: 'free' } }),
    pointer: true
  },
  { name: 'Global Privacy Control is set', input: () => policyInput({ globalPrivacyControl: true }), pointer: true },
  {
    name: 'the notice facts are missing',
    input: () => policyInput({ projection: { notice: undefined } }),
    pointer: true
  },
  {
    name: 'no provider is configured',
    input: () => policyInput({ projection: { active: false, notice: undefined } }),
    pointer: false
  }
];

describe('TermsOfUseGate — the usage-data opt-in', () => {
  it('accept with box unticked writes no consent', async () => {
    const target = render();

    const optIn = optInOf(target);
    expect(optIn, 'the opt-in should be rendered').not.toBeNull();
    expect(optIn!.checked).toBe(false);

    await acceptAndSubmit(target);

    expect(acceptTermsOfUse).toHaveBeenCalledTimes(1);
    expect(invalidateAll).toHaveBeenCalledTimes(1);
    expect(setDataConsent).not.toHaveBeenCalled();
  });

  it('writes granted once from the box when it is ticked, and nothing more on acceptance', async () => {
    const target = render();

    optInOf(target)!.click();
    flushSync();
    expect(setDataConsent).toHaveBeenCalledTimes(1);
    expect(setDataConsent).toHaveBeenCalledWith('granted');

    await acceptAndSubmit(target);

    expect(acceptTermsOfUse).toHaveBeenCalledTimes(1);
    expect(setDataConsent).toHaveBeenCalledTimes(1);
  });

  it('writes nothing on acceptance when this browser already holds a refusal, and the box stays unticked', async () => {
    box.policy = policyInput({ consent: 'denied' });
    box.preferences = { contestantConsent: { consent: 'denied', date: '2026-11-01T00:00:00.000Z' } };
    const target = render();

    expect(optInOf(target)?.checked).toBe(false);

    await acceptAndSubmit(target);

    expect(setDataConsent).not.toHaveBeenCalled();
  });

  it('starts ticked when this browser holds a Contestant App grant', () => {
    box.policy = policyInput({ consent: 'granted' });
    box.preferences = { contestantConsent: { consent: 'granted', date: '2026-11-01T00:00:00.000Z' } };

    expect(optInOf(render())?.checked).toBe(true);
  });

  it.each(NOT_OFFERED)('shows no box and writes nothing on acceptance when $name', async ({ input }) => {
    box.policy = input();
    const target = render();

    expect(optInOf(target)).toBeNull();

    await acceptAndSubmit(target);

    expect(acceptTermsOfUse).toHaveBeenCalledTimes(1);
    expect(invalidateAll).toHaveBeenCalledTimes(1);
    expect(setDataConsent).not.toHaveBeenCalled();
  });

  it('writes nothing when the acceptance is not recorded', async () => {
    acceptTermsOfUse.mockResolvedValue({ type: 'failure' });
    const target = render();

    await acceptAndSubmit(target);

    expect(acceptTermsOfUse).toHaveBeenCalledTimes(1);
    expect(target.querySelector('[data-testid="tou-save-error"]')).not.toBeNull();
    expect(setDataConsent).not.toHaveBeenCalled();
    expect(invalidateAll).not.toHaveBeenCalled();
  });
});

describe('TermsOfUseGate — no text says that accepting the terms allows usage data', () => {
  it.each([
    { name: 'the choice is offered', input: () => policyInput(), pointer: false },
    ...NOT_OFFERED.map(({ name, input, pointer }) => ({ name: `no choice is offered: ${name}`, input, pointer }))
  ])('$name', ({ input, pointer }) => {
    box.policy = input();
    const target = render();
    const text = target.textContent ?? '';

    expect(text).not.toContain('privacy.usageData.');
    expect(text).not.toMatch(/by accepting the terms/i);
    expect(target.querySelector(PRIVACY_LINK) !== null, 'the pointer to the privacy page').toBe(pointer);
    if (pointer) expect(target.querySelector(PRIVACY_LINK)!.textContent).toContain('privacy.notice.page.link');
  });
});

describe('TermsOfUseGate — a rerun that fails after the acceptance is recorded', () => {
  it('does not report the save as failed, and logs the rerun as the cause', async () => {
    const logError = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    invalidateAll.mockRejectedValueOnce(new Error('load failed'));
    const target = render();

    await acceptAndSubmit(target);

    expect(acceptTermsOfUse).toHaveBeenCalledTimes(1);
    expect(target.querySelector('[data-testid="tou-save-error"]'), 'the acceptance was saved').toBeNull();
    expect(logError).toHaveBeenCalledTimes(1);
    expect(logError.mock.calls[0][0]).toMatch(/rerun/);
    const submit = target.querySelector<HTMLButtonElement>('[data-testid="terms-of-use-submit"]');
    expect(submit?.textContent, 'Continue leaves its loading state').not.toContain('common.loading');
  });
});

describe('TermsOfUseGate — the focus after a failed acceptance', () => {
  it('moves the focus back to Continue when it fell to the page body', async () => {
    vi.spyOn(log, 'error').mockImplementation(() => undefined);
    // jsdom keeps the focus on a button that becomes disabled; a browser may not, so the drop is made here by hand.
    acceptTermsOfUse.mockImplementation(async () => {
      (document.activeElement as HTMLElement | null)?.blur();
      throw new Error('save failed');
    });
    const target = render();
    const terms = target.querySelector<HTMLInputElement>('[data-testid="terms-checkbox"]');
    setChecked(terms!, true);
    const submit = target.querySelector<HTMLButtonElement>('[data-testid="terms-of-use-submit"]');
    expect(submit, 'the Continue button should be rendered').not.toBeNull();

    submit!.focus();
    submit!.click();
    await settle();

    expect(target.querySelector('[data-testid="tou-save-error"]'), 'the failure is reported').not.toBeNull();
    expect(document.activeElement).toBe(submit);
  });
});

describe('TermsOfUseGate — Log Out', () => {
  /** The view's two buttons, Continue and Log Out. */
  function buttons(target: HTMLElement): Array<HTMLButtonElement> {
    return [...target.querySelectorAll<HTMLButtonElement>('button')];
  }

  it('logs a failed Log Out and takes both buttons out of their loading state', async () => {
    const logError = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    context.logout.mockRejectedValueOnce(new Error('navigation failed'));
    const target = render();
    const logoutButton = buttons(target).find((button) => button.textContent?.includes('common.logout'));
    expect(logoutButton, 'the Log Out button should be rendered').toBeDefined();

    logoutButton!.click();
    await settle();

    expect(context.logout).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalledTimes(1);
    const logoutAfter = buttons(target).find((button) => button.textContent?.includes('common.logout'));
    expect(logoutAfter?.disabled, 'Log Out is available again').toBe(false);
    expect(
      buttons(target).some((button) => button.textContent?.includes('common.loading')),
      'neither button shows the loading state'
    ).toBe(false);
  });
});

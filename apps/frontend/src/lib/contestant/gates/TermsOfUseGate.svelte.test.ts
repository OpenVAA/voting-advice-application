/**
 * `TermsOfUseGate`, mounted for real against a fake contestant context, for what accepting the terms writes to the visitor's consent choice.
 *
 * What this file holds:
 *
 * 1. **The opt-out is offered only when events could be sent in gated mode.** With tracking on in gated mode the box is rendered; with `trackEvents` off, in consent-free mode, under Global Privacy Control or with no provider configured it is not.
 * 2. **Accepting writes the choice only when the box was shown.** Unticked writes `granted`, ticked writes `denied`; with no box nothing is written. A failed acceptance writes nothing.
 * 3. **A stored refusal is kept.** When this browser already holds `denied`, the box starts ticked, so accepting writes `denied` again.
 * 4. **The choice is written before the load is rerun.**
 * 5. **A rerun that fails after a recorded acceptance is not a failed save.** It is logged as the rerun's failure and the save-failed message is not shown.
 * 6. **A failed acceptance gives the focus back to Continue** when the browser dropped it to the page body while Continue was disabled.
 */

import { log } from '@openvaa/app-shared';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnalyticsProjection } from '#lib/analytics/modes.ts';
import type { SendPolicyInput } from '#lib/contexts/app/tracking/sendPolicy.ts';
import type { ConsentStatus } from '#lib/contexts/app/userPreferences.type.ts';

const { acceptTermsOfUse, box, context, refreshAll, setDataConsent } = vi.hoisted(() => {
  const box = { policy: undefined as unknown as SendPolicyInput };
  const acceptTermsOfUse = vi.fn();
  const refreshAll = vi.fn();
  const setDataConsent = vi.fn();
  /** One object for the contestant context the gate reads and the app context the terms read. */
  const context = {
    t: (key: string) => key,
    logout: vi.fn(async () => undefined),
    acceptTermsOfUse,
    setDataConsent,
    get appSettings() {
      return { analytics: { trackEvents: box.policy.trackEvents } };
    },
    analyticsPolicy: {
      get current() {
        return box.policy;
      }
    }
  };
  return { acceptTermsOfUse, box, context, refreshAll, setDataConsent };
});

vi.mock('#lib/contexts/contestant/contestantContext.svelte.ts', () => ({ getContestantContext: () => context }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({ video: { hasContent: false }, setRouteTitle: () => undefined })
}));

// The other members stay the resolvable stubs: components the gate reaches import them too.
vi.mock('$app/navigation', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  refreshAll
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

const OPT_OUT = '[data-testid="terms-tracking-opt-out"]';

/** A send-policy input with tracking on in gated mode, a provider configured, no Global Privacy Control and no stored choice, changed by `overrides`. */
function policyInput(
  overrides: Partial<Omit<SendPolicyInput, 'projection'>> & { projection?: Partial<AnalyticsProjection> } = {}
): SendPolicyInput {
  const { projection, ...rest } = overrides;
  return {
    projection: {
      active: true,
      consentMode: 'gated',
      visitIdMode: 'memory',
      researchPriorConsent: false,
      ...projection
    },
    globalPrivacyControl: false,
    trackEvents: true,
    consent: undefined,
    ...rest
  };
}

let teardown: Array<() => void> = [];

beforeEach(() => {
  box.policy = policyInput();
  acceptTermsOfUse.mockResolvedValue({ type: 'success' });
  refreshAll.mockResolvedValue(undefined);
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

function optOutOf(target: HTMLElement): HTMLInputElement | null {
  return target.querySelector<HTMLInputElement>(OPT_OUT);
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

describe('TermsOfUseGate — the tracking opt-out', () => {
  it('offers the box unticked and writes granted on acceptance when no choice is stored', async () => {
    const target = render();

    const optOut = optOutOf(target);
    expect(optOut, 'the opt-out should be rendered').not.toBeNull();
    expect(optOut!.checked).toBe(false);

    await acceptAndSubmit(target);

    expect(acceptTermsOfUse).toHaveBeenCalledTimes(1);
    expect(setDataConsent).toHaveBeenCalledTimes(1);
    expect(setDataConsent).toHaveBeenCalledWith('granted');
  });

  it('writes denied on acceptance when the box is ticked', async () => {
    const target = render();

    setChecked(optOutOf(target)!, true);
    await acceptAndSubmit(target);

    expect(setDataConsent).toHaveBeenCalledTimes(1);
    expect(setDataConsent).toHaveBeenCalledWith('denied');
  });

  it.each<ConsentStatus>(['granted', 'indetermined'])(
    'offers the box unticked when the stored choice is %s',
    (consent) => {
      box.policy = policyInput({ consent });

      expect(optOutOf(render())?.checked).toBe(false);
    }
  );

  it('offers the box ticked when this browser holds denied, so accepting writes denied again', async () => {
    box.policy = policyInput({ consent: 'denied' });
    const target = render();

    expect(optOutOf(target)?.checked).toBe(true);

    await acceptAndSubmit(target);

    expect(setDataConsent).toHaveBeenCalledTimes(1);
    expect(setDataConsent).toHaveBeenCalledWith('denied');
  });

  it.each([
    { name: 'trackEvents is off', input: () => policyInput({ trackEvents: false }) },
    { name: 'the consent mode is free', input: () => policyInput({ projection: { consentMode: 'free' } }) },
    { name: 'Global Privacy Control is set', input: () => policyInput({ globalPrivacyControl: true }) },
    { name: 'no provider is configured', input: () => policyInput({ projection: { active: false } }) }
  ])('shows no box and writes nothing on acceptance when $name', async ({ input }) => {
    box.policy = input();
    const target = render();

    expect(optOutOf(target)).toBeNull();

    await acceptAndSubmit(target);

    expect(acceptTermsOfUse).toHaveBeenCalledTimes(1);
    expect(refreshAll).toHaveBeenCalledTimes(1);
    expect(setDataConsent).not.toHaveBeenCalled();
  });

  it('writes nothing when the acceptance is not recorded', async () => {
    acceptTermsOfUse.mockResolvedValue({ type: 'failure' });
    const target = render();

    await acceptAndSubmit(target);

    expect(acceptTermsOfUse).toHaveBeenCalledTimes(1);
    expect(target.querySelector('[data-testid="tou-save-error"]')).not.toBeNull();
    expect(setDataConsent).not.toHaveBeenCalled();
    expect(refreshAll).not.toHaveBeenCalled();
  });

  it('writes the choice after the acceptance and before the load is rerun', async () => {
    const target = render();

    await acceptAndSubmit(target);

    expect(setDataConsent).toHaveBeenCalledTimes(1);
    expect(refreshAll).toHaveBeenCalledTimes(1);
    expect(acceptTermsOfUse.mock.invocationCallOrder[0]).toBeLessThan(setDataConsent.mock.invocationCallOrder[0]);
    expect(setDataConsent.mock.invocationCallOrder[0]).toBeLessThan(refreshAll.mock.invocationCallOrder[0]);
  });
});

describe('TermsOfUseGate — a rerun that fails after the acceptance is recorded', () => {
  it('does not report the save as failed, and logs the rerun as the cause', async () => {
    const logError = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    refreshAll.mockRejectedValueOnce(new Error('load failed'));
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

describe('TermsOfUseGate — Continue before the terms are accepted', () => {
  it('stays in the Tab order, is described by the sentence that says why, and moves focus to the box when pressed', async () => {
    const target = render();

    const submit = target.querySelector<HTMLButtonElement>('[data-testid="terms-of-use-submit"]');
    const reason = target.querySelector<HTMLElement>('[data-testid="terms-of-use-continue-reason"]');
    expect(reason?.textContent?.trim()).toBe('contestantApp.privacy.acceptTermsFirst');
    expect(submit?.disabled).toBe(false);
    expect(submit?.getAttribute('aria-disabled')).toBe('true');
    expect(submit?.getAttribute('aria-describedby')).toBe(reason?.id);

    submit!.click();
    await settle();

    expect(acceptTermsOfUse).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(target.querySelector('[data-testid="terms-checkbox"]'));
  });

  it('says nothing and is enabled once the terms are accepted', () => {
    const target = render();

    setChecked(target.querySelector<HTMLInputElement>('[data-testid="terms-checkbox"]')!, true);

    expect(target.querySelector('[data-testid="terms-of-use-continue-reason"]')).toBeNull();
    const submit = target.querySelector<HTMLButtonElement>('[data-testid="terms-of-use-submit"]');
    expect(submit?.hasAttribute('aria-disabled')).toBe(false);
    expect(submit?.hasAttribute('aria-describedby')).toBe(false);
  });
});

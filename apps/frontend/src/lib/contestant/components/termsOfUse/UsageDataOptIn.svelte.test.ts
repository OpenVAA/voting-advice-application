/**
 * `UsageDataOptIn`, mounted for real against a fake app context whose `t` returns the key followed by the values of its parameters.
 *
 * What this file holds:
 *
 * 1. **The box is a labelled native checkbox described by the Contestant App's notice.** The label is `privacy.notice.optIn.label`; the notice, built from the live configuration, names the controller and the retention period and is linked to the box by `aria-describedby`.
 * 2. **It is unticked unless this browser holds a Contestant App grant.** A refusal, an undecided choice, no choice and a voter-app grant all leave it unticked.
 * 3. **Only a change writes.** Ticking writes `granted` once, unticking writes `denied` once, and mounting writes nothing.
 * 4. **No notice, no box.** Without the notice facts the component renders nothing, so consent is never asked without the notice.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnalyticsProjection } from '$lib/analytics/modes';
import type { SendPolicyInput } from '$lib/contexts/app/tracking/sendPolicy';
import type { UserPreferences } from '$lib/contexts/app/userPreferences.type';

const { box, context, setDataConsent } = vi.hoisted(() => {
  const box = {
    policy: undefined as unknown as SendPolicyInput,
    preferences: {} as Partial<UserPreferences>
  };
  const setDataConsent = vi.fn();
  const context = {
    t: (key: string, params?: Record<string, unknown>) => (params ? `${key} ${Object.values(params).join(' ')}` : key),
    setDataConsent,
    appSettings: { survey: undefined },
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
  return { box, context, setDataConsent };
});

vi.mock('$lib/contexts/app', () => ({ getAppContext: () => context }));
vi.mock('$lib/contexts/component', () => ({
  getComponentContext: () => ({ t: context.t, darkMode: false })
}));

const { UsageDataOptIn } = await import('.');

const BOX = 'input[data-testid="terms-usage-data-opt-in"]';
const CONTROLLER = 'Example Research Org';
const RETENTION_DAYS = 37;

/** A gated Contestant App policy with a provider and its notice facts, changed by `overrides`. */
function policyInput(projection: Partial<AnalyticsProjection> = {}): SendPolicyInput {
  return {
    projection: {
      active: true,
      consentMode: 'gated',
      visitIdMode: 'memory',
      notice: {
        retentionDays: RETENTION_DAYS,
        controller: { name: CONTROLLER, contact: 'privacy@example.org' },
        processor: 'posthog-eu'
      },
      ...projection
    },
    globalPrivacyControl: false,
    trackEvents: true,
    app: 'contestant',
    appOpen: true,
    consent: undefined
  };
}

let teardown: Array<() => void> = [];

beforeEach(() => {
  box.policy = policyInput();
  box.preferences = {};
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  vi.clearAllMocks();
});

function render(): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(UsageDataOptIn, { target, props: {} });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

function boxIn(target: HTMLElement): HTMLInputElement {
  const boxes = target.querySelectorAll<HTMLInputElement>(BOX);
  expect(boxes).toHaveLength(1);
  return boxes[0];
}

/** Tick or untick a checkbox as a user does. */
function click(checkbox: HTMLInputElement): void {
  checkbox.click();
  flushSync();
}

describe('UsageDataOptIn — the box and its notice', () => {
  it('renders one native checkbox inside a label with the opt-in text', () => {
    const input = boxIn(render());

    expect(input.type).toBe('checkbox');
    expect(input.closest('label')?.textContent).toContain('privacy.notice.optIn.label');
    expect(input.disabled).toBe(false);
    expect(input.hasAttribute('tabindex')).toBe(false);
  });

  it('is described by the Contestant App notice of the live configuration', () => {
    const target = render();
    const input = boxIn(target);

    const describedBy = input.getAttribute('aria-describedby');
    expect(describedBy, 'the box names its description').toBeTruthy();
    const description = target.querySelector(`[id="${describedBy}"]`);
    expect(description, 'the description is in the component').not.toBeNull();
    const text = description!.textContent ?? '';
    expect(text).toContain('privacy.notice.prompt.contestant.usageData');
    expect(text).toContain('privacy.notice.purpose.improvement');
    expect(text).toContain(CONTROLLER);
    expect(text).toContain(`privacy.notice.retention ${RETENTION_DAYS}`);
    expect(text).toContain('privacy.notice.withdrawal');
    expect(text).toContain('privacy.notice.scope.perBrowser');
    expect(target.textContent).toContain('privacy.notice.prompt.contestant.title');
    expect(target.textContent).not.toContain('privacy.notice.prompt.voter');
  });

  it('renders nothing without the notice facts', () => {
    box.policy = policyInput({ notice: undefined });

    const target = render();

    expect(target.querySelector(BOX)).toBeNull();
    expect(target.textContent?.trim()).toBe('');
  });
});

describe('UsageDataOptIn — the initial state', () => {
  it('is unticked when no choice is stored', () => {
    expect(boxIn(render()).checked).toBe(false);
  });

  it.each(['denied', 'indetermined'] as const)('is unticked when the Contestant App choice is %s', (consent) => {
    box.preferences = { contestantConsent: { consent, date: '2026-11-01T00:00:00.000Z' } };

    expect(boxIn(render()).checked).toBe(false);
  });

  it("is unticked when only the voter app's choice is a grant", () => {
    box.preferences = {
      dataCollection: { consent: 'granted', date: '2026-11-01T00:00:00.000Z' },
      adminConsent: { consent: 'granted', date: '2026-11-01T00:00:00.000Z' }
    };

    expect(boxIn(render()).checked).toBe(false);
  });

  it('is ticked when this browser holds a Contestant App grant', () => {
    box.preferences = { contestantConsent: { consent: 'granted', date: '2026-11-01T00:00:00.000Z' } };

    expect(boxIn(render()).checked).toBe(true);
  });
});

describe('UsageDataOptIn — what a change writes', () => {
  it('writes nothing on mount', () => {
    render();

    expect(setDataConsent).not.toHaveBeenCalled();
  });

  it('writes granted once when ticked and denied once when unticked', () => {
    const input = boxIn(render());

    click(input);
    expect(setDataConsent).toHaveBeenCalledTimes(1);
    expect(setDataConsent).toHaveBeenLastCalledWith('granted');

    click(input);
    expect(setDataConsent).toHaveBeenCalledTimes(2);
    expect(setDataConsent).toHaveBeenLastCalledWith('denied');
  });
});

/**
 * `TermsOfUse`, mounted for real against a fake app context.
 *
 * What this file holds: the terms show the registry statement and the other terms of use, and in no analytics configuration — a provider configured or not, consent mode gated or free, `trackEvents` on or off — do they say anything about usage data. Usage data is never part of the terms: the Contestant App's notice and choice are the separate opt-in.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { INACTIVE_PROJECTION } from '$lib/analytics/modes';
import type { AnalyticsProjection } from '$lib/analytics/modes';
import type { SendPolicyInput } from '$lib/contexts/app/tracking/sendPolicy';

const { box } = vi.hoisted(() => ({
  box: { policy: undefined as unknown as SendPolicyInput }
}));

vi.mock('$lib/contexts/app', () => ({
  getAppContext: () => ({
    t: (key: string) => key,
    get appSettings() {
      return { analytics: { trackEvents: box.policy.trackEvents } };
    },
    analyticsPolicy: {
      get current() {
        return box.policy;
      }
    }
  })
}));

vi.mock('$lib/contexts/component', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: { current: false } })
}));

const { TermsOfUse } = await import('.');

/** A send-policy input for the Contestant App. */
function policyInput({
  active,
  consentMode,
  trackEvents
}: {
  active: boolean;
  consentMode: AnalyticsProjection['consentMode'];
  trackEvents: boolean;
}): SendPolicyInput {
  return {
    projection: { ...INACTIVE_PROJECTION, active, consentMode },
    globalPrivacyControl: false,
    trackEvents,
    app: 'contestant',
    appOpen: true,
    consent: undefined
  };
}

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

/** Mount the terms and return their container. */
function render(): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(TermsOfUse, { target, props: {} });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

const CONFIGURATIONS = [true, false].flatMap((active) =>
  (['gated', 'free'] as const).flatMap((consentMode) =>
    [true, false].map((trackEvents) => ({ active, consentMode, trackEvents }))
  )
);

describe('TermsOfUse', () => {
  it.each(CONFIGURATIONS)(
    'provider configured $active, consent mode $consentMode, trackEvents $trackEvents: the terms and no usage-data text',
    (configuration) => {
      box.policy = policyInput(configuration);

      const target = render();
      const text = target.textContent ?? '';

      expect(text).toContain('dynamic.contestantAppPrivacy.registryStatement.title');
      expect(text).toContain('dynamic.contestantAppPrivacy.otherTermsOfUse.title');
      expect(text).not.toContain('privacy.usageData.');
      expect(text).not.toContain('privacy.notice.');
      expect(target.querySelectorAll('h2')).toHaveLength(2);
    }
  );
});

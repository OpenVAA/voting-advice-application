/**
 * `TermsOfUse`, mounted for real against a fake app context.
 *
 * What this file holds:
 *
 * 1. **Whether the section is shown** — the usage-data section is rendered when `trackEvents` is on and analytics is active, and not when either is off. The visitor's own Global Privacy Control signal does not hide it, because the terms are the same statement to every user. The four cases are each other's controls.
 * 2. **Which text it shows** — the consent-gated text, which names the opt-out box, in mode `gated`, and the consent-free text, which names none, in mode `free`. The two cases are each other's controls.
 * 3. **The artificial intelligence section** — shown exactly when the publisher's `privacy.aiProcessing` is on.
 * 4. **The language of a text** — a dynamic text written in another language than the page carries that language, and one in the page's own carries none.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { INACTIVE_PROJECTION } from '#lib/analytics/modes.ts';
import { clearOverrides, setOverrides } from '#lib/i18n/overrides.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import type { AnalyticsProjection } from '#lib/analytics/modes.ts';
import type { SendPolicyInput } from '#lib/contexts/app/tracking/sendPolicy.ts';

const { box } = vi.hoisted(() => ({
  box: { trackEvents: true, aiProcessing: false, policy: undefined as unknown as SendPolicyInput }
}));

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t: (key: string) => key,
    get appSettings() {
      return { analytics: { trackEvents: box.trackEvents }, privacy: { aiProcessing: box.aiProcessing } };
    },
    analyticsPolicy: {
      get current() {
        return box.policy;
      }
    }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

const { TermsOfUse } = await import('.');

const TITLE = 'privacy.usageData.title';
const GATED_CONTENT = 'privacy.usageData.content.gated';
const FREE_CONTENT = 'privacy.usageData.content.free';

/** A send-policy input with a provider configured or not, the Global Privacy Control signal on or off, and a consent mode (`gated` unless given). */
function policyInput({
  active,
  globalPrivacyControl,
  consentMode = 'gated'
}: {
  active: boolean;
  globalPrivacyControl: boolean;
  consentMode?: AnalyticsProjection['consentMode'];
}): SendPolicyInput {
  return {
    projection: { ...INACTIVE_PROJECTION, active, consentMode },
    globalPrivacyControl,
    trackEvents: box.trackEvents,
    consent: undefined
  };
}

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

/** Mount the terms and return their text. */
function renderText(): string {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(TermsOfUse, { target, props: {} });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target.textContent ?? '';
}

describe('TermsOfUse — the usage-data section', () => {
  it.each([
    { trackEvents: true, active: true, globalPrivacyControl: false, shown: true },
    { trackEvents: false, active: true, globalPrivacyControl: false, shown: false },
    { trackEvents: true, active: false, globalPrivacyControl: false, shown: false },
    { trackEvents: true, active: true, globalPrivacyControl: true, shown: true }
  ])(
    'trackEvents $trackEvents, provider configured $active, Global Privacy Control $globalPrivacyControl: shown $shown',
    ({ trackEvents, active, globalPrivacyControl, shown }) => {
      box.trackEvents = trackEvents;
      box.policy = policyInput({ active, globalPrivacyControl });

      const text = renderText();

      expect(text.includes(TITLE), TITLE).toBe(shown);
      expect(text.includes(GATED_CONTENT), GATED_CONTENT).toBe(shown);
    }
  );

  it('keeps the two dynamic sections whether or not it shows the usage-data section', () => {
    box.trackEvents = false;
    box.policy = policyInput({ active: true, globalPrivacyControl: false });

    const text = renderText();

    expect(text).toContain('dynamic.contestantAppPrivacy.registryStatement.title');
    expect(text).toContain('dynamic.contestantAppPrivacy.otherTermsOfUse.title');
  });
});

describe('TermsOfUse — the usage-data text', () => {
  it.each([
    { consentMode: 'gated' as const, shownKey: GATED_CONTENT, hiddenKey: FREE_CONTENT },
    { consentMode: 'free' as const, shownKey: FREE_CONTENT, hiddenKey: GATED_CONTENT }
  ])('consent mode $consentMode shows $shownKey and not $hiddenKey', ({ consentMode, shownKey, hiddenKey }) => {
    box.trackEvents = true;
    box.policy = policyInput({ active: true, globalPrivacyControl: false, consentMode });

    const text = renderText();

    expect(text.includes(shownKey), shownKey).toBe(true);
    expect(text.includes(hiddenKey), hiddenKey).toBe(false);
  });
});

describe('TermsOfUse — the artificial intelligence section', () => {
  it.each([true, false])("the publisher's setting %s: shown the same", (aiProcessing) => {
    box.aiProcessing = aiProcessing;
    box.policy = policyInput({ active: false, globalPrivacyControl: false });
    teardown.push(() => (box.aiProcessing = false));

    const text = renderText();

    expect(text.includes('privacy.aiProcessing.title')).toBe(aiProcessing);
    expect(text.includes('privacy.aiProcessing.content')).toBe(aiProcessing);
  });
});

describe('the language of a text', () => {
  it('is on the element of a text written in another language than the page', () => {
    const key = 'dynamic.contestantAppPrivacy.registryStatement.title';
    setOverrides(getLocale(), { [key]: 'Rekisteriseloste' }, { [key]: 'fi' });
    teardown.push(clearOverrides);
    box.policy = policyInput({ active: false, globalPrivacyControl: false });
    renderText();
    const languages = [...document.querySelectorAll('h2')].map((heading) => heading.getAttribute('lang'));
    expect(languages).toEqual(['fi', null]);
  });
});

/**
 * When the voter app's layout queues the consent prompt: the real layout, mounted against a fake voter context whose popup queue records what is pushed, with every component it renders around its page replaced by a stand-in that renders nothing.
 *
 * The prompt is queued once, on mount, only when the send policy says the voter has a choice to make (`shouldShowVoterPrompt`) and the live configuration gives a prompt (`buildConsentPrompt`). Each case below changes one input of that decision from the case that queues it.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SendPolicyInput } from '$lib/contexts/app/tracking/sendPolicy';

const { holder } = vi.hoisted(() => ({ holder: { context: undefined as unknown } }));

vi.mock('$lib/contexts/voter', () => ({ initVoterContext: () => holder.context }));
vi.mock('$lib/contexts/layout', () => ({
  getLayoutContext: () => ({ navigation: {}, useTopBar: () => undefined })
}));
vi.mock('$layouts/main', () => ({ Layout: () => undefined, MaintenancePage: () => undefined }));
vi.mock('$lib/components/modal/drawerHost', () => ({ DrawerHost: () => undefined }));
vi.mock('$lib/components/notification', () => ({ Notification: () => undefined }));
vi.mock('$lib/dynamic-components/navigation/voter/', () => ({ VoterNav: () => undefined }));
vi.mock('$lib/dynamic-components/dataConsent/popup', () => ({ DataConsentPopup: 'DataConsentPopup' }));

const VoterLayout = (await import('./+layout.svelte')).default;

const FACTS = {
  retentionDays: 30,
  controller: { name: 'Example Research Org', contact: 'privacy@example.org' },
  processor: 'posthog-eu'
} as const;

/** A policy under which the voter has a choice to make and the configuration gives a prompt. */
const ASKING: SendPolicyInput = {
  projection: { active: true, consentMode: 'gated', visitIdMode: 'memory', notice: FACTS },
  globalPrivacyControl: false,
  trackEvents: true,
  app: 'voter',
  appOpen: true,
  consent: undefined
};

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

/** Mount the layout with a policy and the voter app's access setting, and return what it pushed to the popup queue. */
function queued(policy: SendPolicyInput, voterApp = true): Array<unknown> {
  const pushed: Array<{ component: unknown }> = [];
  holder.context = {
    appType: { set: () => undefined },
    popupQueue: { push: (item: { component: unknown }) => pushed.push(item) },
    t: (key: string) => key,
    appSettings: {
      access: { voterApp },
      header: { showFeedback: false, showHelp: false },
      notifications: {},
      survey: undefined
    },
    analyticsPolicy: { current: policy }
  };
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(VoterLayout, { target, props: { children: (() => undefined) as never } });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return pushed.map((item) => item.component);
}

describe('the voter consent prompt', () => {
  it('is queued once when the voter has a choice to make and the configuration gives a prompt', () => {
    expect(queued(ASKING)).toEqual(['DataConsentPopup']);
  });

  it.each([
    { name: 'access.voterApp is off', policy: ASKING, voterApp: false },
    { name: 'the voter app is closed', policy: { ...ASKING, appOpen: false }, voterApp: true },
    { name: 'trackEvents is off', policy: { ...ASKING, trackEvents: false }, voterApp: true },
    {
      name: 'the mode is free',
      policy: { ...ASKING, projection: { ...ASKING.projection, consentMode: 'free' as const } },
      voterApp: true
    },
    {
      name: 'analytics is inactive',
      policy: {
        ...ASKING,
        projection: { active: false, consentMode: 'gated' as const, visitIdMode: 'memory' as const }
      },
      voterApp: true
    },
    {
      name: 'the notice facts are missing',
      policy: {
        ...ASKING,
        projection: { active: true, consentMode: 'gated' as const, visitIdMode: 'memory' as const }
      },
      voterApp: true
    },
    { name: 'Global Privacy Control is sent', policy: { ...ASKING, globalPrivacyControl: true }, voterApp: true },
    { name: 'a choice is stored', policy: { ...ASKING, consent: 'denied' as const }, voterApp: true }
  ])('is not queued when $name', ({ policy, voterApp }) => {
    expect(queued(policy, voterApp)).toEqual([]);
  });
});

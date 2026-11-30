/**
 * When the Admin App's protected layout queues the Admin App's own consent prompt: the real layout, mounted against a fake admin context whose popup queue records what is pushed, with every component it renders around its page replaced by a stand-in that renders nothing.
 *
 * The prompt is queued once, on mount, only when the send policy says the administrator has a choice to make (`shouldShowAdminPrompt`) and the live configuration gives the Admin App's prompt (`buildConsentPrompt`). It is queued with `app: 'admin'`, so it asks and records the Admin App's own choice. Each case below changes one input of that decision from the case that queues it.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SendPolicyInput } from '$lib/contexts/app/tracking/sendPolicy';

const { holder } = vi.hoisted(() => ({ holder: { context: undefined as unknown } }));

vi.mock('$lib/contexts/admin', () => ({ getAdminContext: () => holder.context }));
vi.mock('$lib/admin/gates/adminGateViews', () => ({ ADMIN_GATE_VIEWS: {} }));
vi.mock('$lib/components/errorMessage', () => ({ ErrorMessage: () => undefined }));
vi.mock('$lib/components/loading', () => ({ Loading: () => undefined }));
vi.mock('$lib/dynamic-components/gates', () => ({ GateOutlet: () => undefined }));
vi.mock('$lib/dynamic-components/dataConsent/popup', () => ({ DataConsentPopup: 'DataConsentPopup' }));

const AdminProtectedLayout = (await import('./+layout.svelte')).default;

const FACTS = {
  retentionDays: 30,
  controller: { name: 'Example Research Org', contact: 'privacy@example.org' },
  processor: 'posthog-eu'
} as const;

/** A policy under which the administrator has a choice to make and the configuration gives a prompt. */
const ASKING: SendPolicyInput = {
  projection: { active: true, consentMode: 'gated', visitIdMode: 'memory', notice: FACTS },
  globalPrivacyControl: false,
  trackEvents: true,
  app: 'admin',
  appOpen: true,
  consent: undefined
};

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

/** Mount the layout with a policy and return what it pushed to the popup queue. */
function queued(policy: SendPolicyInput): Array<{ component: unknown; props?: Record<string, unknown> }> {
  const pushed: Array<{ component: unknown; props?: Record<string, unknown> }> = [];
  holder.context = {
    popupQueue: { push: (item: { component: unknown; props?: Record<string, unknown> }) => pushed.push(item) },
    t: (key: string) => key,
    appSettings: { survey: undefined },
    analyticsPolicy: { current: policy },
    userData: undefined
  };
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(AdminProtectedLayout, {
    target,
    props: { data: { userData: { id: 'admin' }, gate: undefined } as never, children: (() => undefined) as never }
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return pushed;
}

describe("the Admin App's consent prompt", () => {
  it("is queued once, as the Admin App's prompt, when the administrator has a choice to make and the configuration gives a prompt", () => {
    expect(queued(ASKING)).toEqual([{ component: 'DataConsentPopup', props: { app: 'admin' } }]);
  });

  it.each([
    { name: 'trackEvents is off', policy: { ...ASKING, trackEvents: false } },
    {
      name: 'the mode is free',
      policy: { ...ASKING, projection: { ...ASKING.projection, consentMode: 'free' as const } }
    },
    {
      name: 'analytics is inactive',
      policy: {
        ...ASKING,
        projection: { active: false, consentMode: 'gated' as const, visitIdMode: 'memory' as const }
      }
    },
    {
      name: 'the notice facts are missing',
      policy: {
        ...ASKING,
        projection: { active: true, consentMode: 'gated' as const, visitIdMode: 'memory' as const }
      }
    },
    { name: 'Global Privacy Control is sent', policy: { ...ASKING, globalPrivacyControl: true } },
    { name: 'an Admin App choice is stored, a decline', policy: { ...ASKING, consent: 'denied' as const } },
    { name: 'an Admin App choice is stored, a grant', policy: { ...ASKING, consent: 'granted' as const } }
  ])('is not queued when $name', ({ policy }) => {
    expect(queued(policy)).toEqual([]);
  });
});

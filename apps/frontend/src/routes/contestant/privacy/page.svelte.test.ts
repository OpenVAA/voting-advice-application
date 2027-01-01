/**
 * The Contestant App's privacy page, mounted for real against a fake contestant context, for its two research lines, shown below the terms of use: the test-condition line while the tab holds one, whether or not a provider is configured, and the research-identifier line while the tab holds one and the identifier can be sent from the Contestant App. The terms of use, the consent control and the page's frame are stand-ins.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { INACTIVE_PROJECTION } from '#lib/analytics/modes.ts';
import { fakeContestantContext } from '#lib/contexts/contestant/contestantContext.testUtils.svelte.ts';
import { stubMatchMedia } from '#lib/testing/matchMedia.ts';
import type { AnalyticsProjection } from '#lib/analytics/modes.ts';
import type { FakeBox } from '#lib/contexts/contestant/contestantContext.testUtils.svelte.ts';
import type { ContestantContext } from '#lib/contexts/contestant/index.ts';

/** The fake context's state, with what the page reads of the research session. */
type Box = Partial<FakeBox> & { research: ContestantContext['research']; projection: AnalyticsProjection };

/** A deployment with a provider, in the mode where the contestant has a choice. */
const GATED: AnalyticsProjection = { ...INACTIVE_PROJECTION, active: true, consentMode: 'gated' };

const NO_RESEARCH: Box = { research: { testCondition: undefined, holdsTrackingId: false }, projection: GATED };

const { context, box } = fakeContestantContext(NO_RESEARCH, (held) => ({
  analyticsPolicy: {
    get current() {
      return {
        projection: held.current.projection,
        trackEvents: true,
        globalPrivacyControl: false,
        consent: undefined
      };
    }
  },
  appSettings: {},
  get research() {
    return held.current.research;
  }
}));

vi.mock('#lib/contexts/contestant/index.ts', () => ({ getContestantContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, translate: () => '', darkMode: false })
}));
vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({
    video: { hasContent: false },
    setRouteTitle: () => undefined,
    pageStyles: { use: () => undefined },
    topBarSettings: { use: () => undefined }
  })
}));
vi.mock('#contestant/components/termsOfUse/index.ts', () => ({
  TermsOfUse: (anchor: Node) => {
    const element = document.createElement('section');
    element.setAttribute('data-testid', 'terms-of-use-stand-in');
    anchor.parentNode?.insertBefore(element, anchor);
  }
}));
vi.mock('#lib/dynamic-components/dataConsent/index.ts', () => ({ DataConsent: () => undefined }));

stubMatchMedia();

const Page = (await import('./+page.svelte')).default;

const TERMS = '[data-testid="terms-of-use-stand-in"]';
const TEST_CONDITION = '[data-testid="contestant-privacy-test-condition"]';
const TRACKING_ID = '[data-testid="contestant-privacy-tracking-id"]';

let teardown: (() => void) | undefined;

afterEach(() => {
  teardown?.();
  teardown = undefined;
  box.current = NO_RESEARCH;
});

/** Mount the page for a state of the research session, on a deployment with the given projection. */
function render(research: Box['research'], projection: AnalyticsProjection = GATED): HTMLElement {
  box.current = { research, projection };
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(Page, { target });
  flushSync();
  teardown = () => {
    unmount(component);
    target.remove();
  };
  return target;
}

describe('the contestant privacy page — the research lines', () => {
  it('shows neither while the tab holds nothing for research', () => {
    const target = render({ testCondition: undefined, holdsTrackingId: false });
    expect(target.querySelector(TERMS)).not.toBeNull();
    expect(target.querySelector(TEST_CONDITION)).toBeNull();
    expect(target.querySelector(TRACKING_ID)).toBeNull();
  });

  it('says below the terms that the tab is part of a study while a test condition is active', () => {
    const target = render({ testCondition: 'group-a', holdsTrackingId: false });
    const line = target.querySelector(TEST_CONDITION);
    expect(line?.textContent).toBe('contestantApp.privacy.testCondition');
    expect(target.querySelector(TERMS)?.nextElementSibling).toBe(line);
    expect(target.querySelector(TRACKING_ID)).toBeNull();
  });

  it('says below the terms that the tab holds a research identifier while it holds one', () => {
    const target = render({ testCondition: undefined, holdsTrackingId: true });
    const line = target.querySelector(TRACKING_ID);
    expect(line?.textContent).toBe('contestantApp.privacy.trackingId');
    expect(target.querySelector(TERMS)?.nextElementSibling).toBe(line);
    expect(target.querySelector(TEST_CONDITION)).toBeNull();
  });

  it('leaves the research identifier out where it is never sent from the Contestant App', () => {
    const held = { testCondition: undefined, holdsTrackingId: true };
    expect(render(held, { ...GATED, consentMode: 'free' }).querySelector(TRACKING_ID)).toBeNull();
    teardown?.();
    expect(render(held, INACTIVE_PROJECTION).querySelector(TRACKING_ID)).toBeNull();
  });

  it('shows a line when the tab comes to hold what it tells of', () => {
    const target = render({ testCondition: undefined, holdsTrackingId: false });
    box.set({ research: { testCondition: undefined, holdsTrackingId: true }, projection: GATED });
    flushSync();
    expect(target.querySelector(TRACKING_ID)).not.toBeNull();
  });
});

/**
 * The voter app's privacy page, mounted for real against a fake app context.
 *
 * The fake context's `t` returns its key. Its analytics send-policy input has an active relay, and the visitor sends Global Privacy Control, so the page renders its analytics text and no consent control. Each test can change `trackEvents`, whether the provider is active, the visit-id mode, the survey link template and the tab's research state before mounting; `afterEach` restores them. Assertions are on the DOM rather than on component state.
 *
 * What this file holds:
 *
 * 1. **The heading** — the page's one heading can take focus, and the root layout's post-navigation focus reset lands on it.
 * 2. **The analytics section** — the description of the usage events is shown only with `trackEvents` on, while the page-view count and the Global Privacy Control rule are shown either way. The survey notice is shown only when the survey link template holds the `{sessionId}` placeholder, the visit-id mode is `memory` and `trackEvents` is on. Each case has its control.
 * 3. **Support messages** — what a support message holds, who reads it and when its personal fields are erased, under its own heading, whether or not usage data is collected.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { stubMatchMedia } from '#lib/testing/matchMedia.ts';
import { focusNavigationTarget } from '#lib/utils/focusNavigationTarget.ts';
import type { ResolvedPageHero } from '#lib/contexts/app/appCustomization.type.ts';

const DEFAULT_LINK_TEMPLATE = 'https://survey.example/?visit={sessionId}';

const box = {
  trackEvents: true,
  active: true,
  testCondition: undefined as string | undefined,
  holdsTrackingId: false,
  visitIdMode: 'memory' as 'memory' | 'none',
  linkTemplate: DEFAULT_LINK_TEMPLATE as string | undefined,
  hero: undefined as ResolvedPageHero | undefined,
  texts: {} as Record<string, string>
};

const VIDEO = {
  title: { en: 'Privacy' },
  sources: ['/media/privacy.webm'],
  poster: '/media/privacy.jpg',
  captions: { en: '/media/privacy.en.vtt' }
};

const videoLoad = vi.fn(async () => true);

const context = {
  t: (key: string) => box.texts[key] ?? key,
  getRoute: { current: () => '/' },
  get appSettings() {
    return { survey: box.linkTemplate === undefined ? undefined : { linkTemplate: box.linkTemplate } };
  },
  appCustomization: {
    get current() {
      return { pages: box.hero ? { privacy: { hero: box.hero } } : undefined };
    }
  },
  research: {
    get testCondition() {
      return box.testCondition;
    },
    get holdsTrackingId() {
      return box.holdsTrackingId;
    }
  },
  analyticsPolicy: {
    get current() {
      return {
        projection: { active: box.active, consentMode: 'gated', visitIdMode: box.visitIdMode },
        globalPrivacyControl: true,
        trackEvents: box.trackEvents,
        consent: undefined
      };
    }
  }
};

vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: context.t, darkMode: false })
}));

vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({
    video: { hasContent: false, load: videoLoad },
    setRouteTitle: () => undefined,
    pageStyles: { use: () => undefined },
    topBarSettings: { use: () => undefined }
  })
}));

stubMatchMedia();

const PrivacyPage = (await import('./+page.svelte')).default;

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  box.trackEvents = true;
  box.active = true;
  box.testCondition = undefined;
  box.holdsTrackingId = false;
  box.visitIdMode = 'memory';
  box.linkTemplate = DEFAULT_LINK_TEMPLATE;
  box.hero = undefined;
  box.texts = {};
  videoLoad.mockClear();
});

/** Mount the page and run its effects. */
function render(): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(PrivacyPage, { target, props: {} as never });
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  flushSync();
  return target;
}

describe('the heading', () => {
  it('is the one heading of the page, can take focus and reads the page title', () => {
    const target = render();
    const headings = target.querySelectorAll<HTMLElement>('h1');
    expect(headings.length, 'exactly one h1 should be rendered').toBe(1);
    const heading = headings[0];
    expect(heading.textContent?.trim()).toBe('privacy.title');
    expect(heading.getAttribute('tabindex')).toBe('-1');
    heading.focus();
    expect(document.activeElement).toBe(heading);
  });

  it("receives the root layout's post-navigation focus reset", () => {
    const target = render();
    const cancel = focusNavigationTarget({ schedule: (callback) => callback() });
    teardown.push(cancel);
    expect(document.activeElement).toBe(target.querySelector('h1'));
  });
});

describe('the analytics section', () => {
  it.each([
    { trackEvents: true, described: true },
    { trackEvents: false, described: false }
  ])(
    'trackEvents $trackEvents: usage events described $described, page views and Global Privacy Control always',
    ({ trackEvents, described }) => {
      box.trackEvents = trackEvents;

      const text = render().textContent ?? '';

      expect(text.includes('privacy.analytics.content.gated'), 'privacy.analytics.content.gated').toBe(described);
      expect(text).not.toContain('privacy.analytics.content.free');
      expect(text).toContain('privacy.analytics.pageviews');
      expect(text).toContain('privacy.analytics.gpc');
    }
  );

  it.each([
    { linkTemplate: DEFAULT_LINK_TEMPLATE, visitIdMode: 'memory' as const, shown: true },
    { linkTemplate: DEFAULT_LINK_TEMPLATE, visitIdMode: 'memory' as const, trackEvents: false, shown: false },
    { linkTemplate: 'https://survey.example/?visit={ sessionId }', visitIdMode: 'memory' as const, shown: true },
    { linkTemplate: 'https://survey.example/', visitIdMode: 'memory' as const, shown: false },
    { linkTemplate: undefined, visitIdMode: 'memory' as const, shown: false },
    { linkTemplate: DEFAULT_LINK_TEMPLATE, visitIdMode: 'none' as const, shown: false }
  ])(
    'survey link template $linkTemplate, visit-id mode $visitIdMode, trackEvents $trackEvents: survey notice shown $shown',
    ({ linkTemplate, visitIdMode, trackEvents = true, shown }) => {
      box.linkTemplate = linkTemplate;
      box.visitIdMode = visitIdMode;
      box.trackEvents = trackEvents;

      const text = render().textContent ?? '';

      expect(text.includes('privacy.analytics.survey'), 'privacy.analytics.survey').toBe(shown);
    }
  );
});

describe('the support messages section', () => {
  it.each([true, false])(
    'states what a support message holds under its own heading (trackEvents %s)',
    (trackEvents) => {
      box.trackEvents = trackEvents;
      const content = render().querySelector<HTMLElement>('[data-testid="voter-privacy-content"]')!;

      const paragraph = [...content.querySelectorAll('p')].find(
        (p) => p.textContent?.trim() === 'privacy.supportTickets'
      );
      expect(paragraph).toBeDefined();
      const heading = [...content.querySelectorAll('h2')].find((h) => h.textContent?.trim() === 'support.title');
      expect(heading).toBeDefined();
      expect(heading!.compareDocumentPosition(paragraph!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  );
});

/**
 * The voter app's privacy page, mounted for real against a fake app context.
 *
 * The fake context's `t` returns its key. Its analytics send-policy input has an active relay, and the visitor sends Global Privacy Control, so the page renders its analytics text and no consent control. Each test can change `trackEvents`, whether the provider is active, the visit-id mode, the survey link template and the tab's research state before mounting; `afterEach` restores them. Assertions are on the DOM rather than on component state.
 *
 * What this file holds:
 *
 * 1. **The heading** — the page's one heading can take focus, and the root layout's post-navigation focus reset lands on it.
 * 2. **The analytics section** — the description of the usage events is shown only with `trackEvents` on, while the page-view count and the Global Privacy Control rule are shown either way. The survey notice is shown only when the survey link template holds the `{sessionId}` placeholder, the visit-id mode is `memory` and `trackEvents` is on. The test-condition line follows `research.testCondition` and the tracking-id line `research.holdsTrackingId`, whether or not the provider is active, and the Analytics heading shows when either does. Each case has its control.
 * 3. **The project's content** — the hero follows `customization.pages.privacy.hero` (the emoji by default, nothing for `none`, the image with its alt, a video loaded into the layout player), and the project's text renders as Markdown through the content allow-list, while the cookie text still goes through `sanitizeHtml`.
 * 4. **Support messages** — what a support message holds, who reads it and when its personal fields are erased, under its own heading, whether or not usage data is collected.
 * 5. **The voter's answers** — the section says how the voter chooses, what happens until they do and when saved answers are removed, as the `answerSaving` settings have it, and mentions usage data only when it is collected.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { stubMatchMedia } from '#lib/testing/matchMedia.ts';
import { focusNavigationTarget } from '#lib/utils/focusNavigationTarget.ts';
import type { AnswerExpiry, DynamicSettings } from '@openvaa/app-shared';
import type { ResolvedPageHero } from '#lib/contexts/app/appCustomization.type.ts';

const DEFAULT_LINK_TEMPLATE = 'https://survey.example/?visit={sessionId}';

const ANSWER_SAVING: DynamicSettings['answerSaving'] = {
  prompt: 'beforeQuestions',
  saveByDefault: false,
  expireFrom: 'lastElection',
  expireAfterDays: 7
};

const NEVER: AnswerExpiry = { type: 'never' };

const box = {
  trackEvents: true,
  active: true,
  testCondition: undefined as string | undefined,
  holdsTrackingId: false,
  visitIdMode: 'memory' as 'memory' | 'none',
  linkTemplate: DEFAULT_LINK_TEMPLATE as string | undefined,
  answerSaving: ANSWER_SAVING,
  expiry: NEVER as AnswerExpiry,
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
    return {
      answerSaving: box.answerSaving,
      survey: box.linkTemplate === undefined ? undefined : { linkTemplate: box.linkTemplate }
    };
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

vi.mock('#lib/contexts/voter/index.ts', () => ({
  getVoterContext: () => ({
    answerSaving: {
      get expiry() {
        return box.expiry;
      }
    }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: context.t, translate: () => '', darkMode: false })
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

const PrivacyPage = (await import('#lib/voterFlow/screens/PrivacyScreen.svelte')).default;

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
  box.answerSaving = ANSWER_SAVING;
  box.expiry = NEVER;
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

describe('the research lines', () => {
  it.each([
    { active: true, testCondition: 'B', holdsTrackingId: false },
    { active: true, testCondition: undefined, holdsTrackingId: true },
    { active: true, testCondition: 'B', holdsTrackingId: true },
    { active: true, testCondition: undefined, holdsTrackingId: false },
    { active: false, testCondition: 'B', holdsTrackingId: true },
    { active: false, testCondition: 'B', holdsTrackingId: false },
    { active: false, testCondition: undefined, holdsTrackingId: true }
  ])(
    'provider active $active, test condition $testCondition, tracking id held $holdsTrackingId',
    ({ active, testCondition, holdsTrackingId }) => {
      box.active = active;
      box.testCondition = testCondition;
      box.holdsTrackingId = holdsTrackingId;

      const target = render();
      const conditionLine = target.querySelector('[data-testid="voter-privacy-test-condition"]');
      const trackingIdLine = target.querySelector('[data-testid="voter-privacy-tracking-id"]');
      const text = target.textContent ?? '';

      expect(conditionLine !== null, 'test-condition line').toBe(testCondition !== undefined);
      expect(trackingIdLine !== null, 'tracking-id line').toBe(holdsTrackingId);
      if (conditionLine) expect(conditionLine.textContent).toBe('privacy.analytics.testCondition');
      if (trackingIdLine) expect(trackingIdLine.textContent).toBe('privacy.analytics.trackingId');
      expect(text, 'the Analytics heading').toContain('privacy.analytics.title');
      expect(text.includes('privacy.analytics.pageviews'), 'the provider paragraphs').toBe(active);
    }
  );

  it('renders no Analytics heading with neither held and the provider inactive', () => {
    box.active = false;
    const target = render();
    expect(target.textContent).not.toContain('privacy.analytics.title');
    expect(target.querySelector('[data-testid="voter-privacy-test-condition"]')).toBeNull();
    expect(target.querySelector('[data-testid="voter-privacy-tracking-id"]')).toBeNull();
  });

  it('passes axe with both lines', async () => {
    box.testCondition = 'B';
    box.holdsTrackingId = true;
    await expectNoAxeViolations(render());
  });
});

describe("the project's content", () => {
  it('shows the emoji hero by default', () => {
    const hero = render().querySelector('[data-testid="voter-privacy-hero"]');
    expect(hero?.getAttribute('data-hero-type')).toBe('emoji');
    expect(hero?.textContent).toContain('dynamic.privacy.heroEmoji');
  });

  it('renders no hero for none', () => {
    box.hero = { type: 'none' };
    const target = render();
    expect(target.querySelector('[data-testid="voter-privacy-hero"]')).toBeNull();
    expect(target.querySelector('figure')).toBeNull();
  });

  it('shows an image hero with its alt', () => {
    box.hero = { type: 'image', image: { url: '/privacy.png', alt: 'A lock' } };
    const img = render().querySelector('[data-testid="voter-privacy-hero"] img');
    expect(img?.getAttribute('src')).toBe('/privacy.png');
    expect(img?.getAttribute('alt')).toBe('A lock');
  });

  it('loads a video hero into the layout player and renders no figure', () => {
    box.hero = { type: 'video', video: VIDEO } as ResolvedPageHero;
    const target = render();
    expect(target.querySelector('figure')).toBeNull();
    expect(videoLoad).toHaveBeenCalledWith(VIDEO, undefined);
  });

  it("renders the project's text as Markdown through the content allow-list, first in the content", () => {
    box.texts['dynamic.privacy.content'] = 'We keep **nothing** <img src=x onerror=alert(1)> [policy](https://e.org)';
    const first = render().querySelector('[data-testid="voter-privacy-content"]')?.firstElementChild;
    expect(first?.querySelector('strong')?.textContent).toBe('nothing');
    expect(first?.querySelector('img')).toBeNull();
    expect(first?.innerHTML).not.toContain('onerror');
    expect(first?.querySelector('a')?.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('still sends the cookie text through sanitizeHtml, which keeps an image', () => {
    box.texts['privacy.cookies.content'] = '<p>Cookies <img src="/c.png" alt="c"></p>';
    const content = render().querySelector('[data-testid="voter-privacy-content"]');
    expect(content?.querySelector('img[src="/c.png"]')).not.toBeNull();
  });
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

describe("the section on the voter's answers", () => {
  function textOf(root: ParentNode): string {
    return root.querySelector('[data-testid="voter-privacy-answer-saving"]')?.textContent ?? '';
  }

  it.each<[Partial<DynamicSettings['answerSaving']>, AnswerExpiry, Array<string>]>([
    [{}, { type: 'onDate', date: new Date() }, ['choice.asked', 'default.notSaved', 'expiry.onDate']],
    [{ prompt: 'popup' }, { type: 'afterDays', days: 30 }, ['choice.asked', 'default.notSaved', 'expiry.afterDays']],
    [{ prompt: 'never', saveByDefault: true }, NEVER, ['choice.menu', 'default.saved', 'expiry.never']]
  ])('with %o and expiry %o, says %o', (settings, expiry, expected) => {
    box.expiry = expiry;
    box.answerSaving = { ...ANSWER_SAVING, ...settings };
    const text = textOf(render());
    const variants = [...text.matchAll(/privacy\.answerSaving\.((?:choice|default|expiry)\.\w+)/g)].map(
      ([, key]) => key
    );
    expect(variants).toEqual(expected);
  });

  it.each([
    [true, true, true],
    [false, true, false],
    [true, false, false]
  ])('with trackEvents %s and the provider active %s, mentions usage data: %s', (trackEvents, active, mentioned) => {
    box.trackEvents = trackEvents;
    box.active = active;
    expect(textOf(render()).includes('privacy.answerSaving.usageData')).toBe(mentioned);
  });
});

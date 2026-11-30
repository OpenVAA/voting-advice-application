/**
 * The voter app's privacy page, mounted for real against a fake app context.
 *
 * The fake context's `t` returns the key followed by the values of its parameters. Its analytics policy is an active, gated deployment with notice facts, `trackEvents` on, no Global Privacy Control and an open voter app; each test can change any of these and the survey settings before mounting, and `afterEach` restores them. Assertions are on the DOM rather than on component state.
 *
 * What this file holds:
 *
 * 1. **The heading** — the page's one heading can take focus, and the root layout's post-navigation focus reset lands on it.
 * 2. **The notice from the live configuration** — the page shows every section `buildPrivacySections` gives for the configuration: the pageview count with its window, the usage data, the controller and retention, the processor and the hosting while collecting; the consent-free text in free mode; that nothing is collected while inactive or while the voter app is closed; and the survey sentence only when the link carries the visit id. None of the retired `privacy.analytics.*` texts is shown.
 * 3. **The consent control** — shown only when the visitor has a choice to make (active, gated, `trackEvents` on, no Global Privacy Control, voter app open), and a decline after a grant withdraws in one click.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { focusNavigationTarget } from '$lib/utils/focusNavigationTarget';

const DEFAULT_LINK_TEMPLATE = 'https://survey.example/?visit={sessionId}';

const DEFAULTS = {
  active: true,
  consentMode: 'gated' as 'gated' | 'free',
  visitIdMode: 'memory' as 'memory' | 'none',
  trackEvents: true,
  globalPrivacyControl: false,
  appOpen: true,
  linkTemplate: DEFAULT_LINK_TEMPLATE as string | undefined,
  consent: undefined as 'granted' | 'denied' | undefined
};

const { box, setDataConsent } = vi.hoisted(() => ({
  box: {} as Record<string, unknown>,
  setDataConsent: vi.fn()
}));
Object.assign(box, DEFAULTS);
const state = box as typeof DEFAULTS;

const context = {
  t: (key: string, params?: Record<string, unknown>) => (params ? `${key} ${Object.values(params).join(' ')}` : key),
  getRoute: { current: () => '/' },
  setDataConsent,
  get appSettings() {
    return {
      survey: state.linkTemplate === undefined ? undefined : { linkTemplate: state.linkTemplate, showIn: ['frontpage'] }
    };
  },
  userPreferences: {
    get current() {
      return state.consent ? { dataCollection: { consent: state.consent, date: '2026-11-30' } } : {};
    }
  },
  analyticsPolicy: {
    get current() {
      return {
        projection: {
          active: state.active,
          consentMode: state.consentMode,
          visitIdMode: state.visitIdMode,
          notice: state.active
            ? {
                retentionDays: 37,
                controller: { name: 'Example Research Org', contact: 'privacy@example.org' },
                processor: 'posthog-eu'
              }
            : undefined
        },
        globalPrivacyControl: state.globalPrivacyControl,
        trackEvents: state.trackEvents,
        app: 'voter',
        appOpen: state.appOpen,
        consent: state.consent
      };
    }
  }
};

vi.mock('$app/state', () => ({ page: { route: { id: '/(voters)/privacy' } } }));
vi.mock('$lib/contexts/app', () => ({ getAppContext: () => context }));

vi.mock('$lib/contexts/component', () => ({
  getComponentContext: () => ({ t: context.t, darkMode: { current: false } })
}));

vi.mock('$lib/contexts/layout', () => ({
  getLayoutContext: () => ({
    video: { hasContent: false },
    setRouteTitle: () => undefined,
    pageStyles: { use: () => undefined },
    topBarSettings: { use: () => undefined }
  })
}));

// jsdom ships no `window.matchMedia`, and `svelte/motion` reads it when it is imported. The page reaches it through the `$layouts/main` barrel, so without this the file fails at import. The stub answers "no preference".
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

const PrivacyPage = (await import('./+page.svelte')).default;

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  Object.assign(box, DEFAULTS);
  vi.clearAllMocks();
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

/** The text of the rendered page. */
function text(): string {
  return render().textContent ?? '';
}

describe('the notice from the live configuration', () => {
  it('while collecting in gated mode shows the pageview count, usage data, controller, processor and hosting', () => {
    const t = text();
    for (const key of [
      'privacy.notice.heading.pageview',
      'privacy.notice.pageview.counted 1',
      'privacy.notice.pageview.gpc',
      'privacy.notice.heading.events',
      'privacy.notice.events.voter',
      'privacy.notice.basis.explicitConsent',
      'privacy.notice.withdrawal',
      'privacy.notice.heading.controller',
      'privacy.notice.controller Example Research Org privacy@example.org',
      'privacy.notice.retention 37',
      'privacy.notice.heading.processors',
      'privacy.notice.processor.posthogEu',
      'privacy.notice.heading.hosting',
      'privacy.notice.hosting'
    ])
      expect(t, key).toContain(key);
    expect(t).not.toContain('privacy.analytics.');
  });

  it('with trackEvents off still describes the pageview count and says no other usage data is collected', () => {
    state.trackEvents = false;
    const t = text();
    expect(t).toContain('privacy.notice.pageview.counted 1');
    expect(t).toContain('privacy.notice.eventsOff');
    expect(t).not.toContain('privacy.notice.events.voter');
  });

  it('in free mode shows the consent-free text', () => {
    state.consentMode = 'free';
    const t = text();
    expect(t).toContain('privacy.notice.free.voter');
    expect(t).toContain('privacy.notice.free.gpc');
    expect(t).not.toContain('privacy.notice.events.voter');
  });

  it('while inactive says nothing is collected', () => {
    state.active = false;
    const t = text();
    expect(t).toContain('privacy.notice.inactive');
    expect(t).not.toContain('privacy.notice.pageview.counted');
    expect(t).toContain('privacy.notice.hosting');
  });

  it('while the voter app is closed says nothing is collected', () => {
    state.appOpen = false;
    const t = text();
    expect(t).toContain('privacy.notice.voterClosed');
    expect(t).not.toContain('privacy.notice.pageview.counted');
  });

  it.each([
    { linkTemplate: DEFAULT_LINK_TEMPLATE, visitIdMode: 'memory' as const, shown: true },
    { linkTemplate: DEFAULT_LINK_TEMPLATE, visitIdMode: 'memory' as const, trackEvents: false, shown: false },
    { linkTemplate: 'https://survey.example/', visitIdMode: 'memory' as const, shown: false },
    { linkTemplate: undefined, visitIdMode: 'memory' as const, shown: false },
    { linkTemplate: DEFAULT_LINK_TEMPLATE, visitIdMode: 'none' as const, shown: false }
  ])(
    'survey link template $linkTemplate, visit-id mode $visitIdMode, trackEvents $trackEvents: survey sentence shown $shown',
    ({ linkTemplate, visitIdMode, trackEvents = true, shown }) => {
      state.linkTemplate = linkTemplate;
      state.visitIdMode = visitIdMode;
      state.trackEvents = trackEvents;
      expect(text().includes('privacy.notice.survey.visitId')).toBe(shown);
    }
  );
});

describe('the consent control', () => {
  const ACCEPT = 'privacy.notice.choice.accept';
  const DECLINE = 'privacy.notice.choice.decline';

  function buttons(target: HTMLElement): Array<HTMLButtonElement> {
    return [...target.querySelectorAll('button')].filter((b) =>
      [ACCEPT, DECLINE].includes(b.textContent?.trim() ?? '')
    );
  }

  it('is shown when the visitor has a choice to make', () => {
    expect(buttons(render())).toHaveLength(2);
  });

  it.each([
    { name: 'Global Privacy Control', change: { globalPrivacyControl: true } },
    { name: 'free mode', change: { consentMode: 'free' as const } },
    { name: 'an inactive provider', change: { active: false } },
    { name: 'trackEvents off', change: { trackEvents: false } },
    { name: 'a closed voter app', change: { appOpen: false } }
  ])('is not shown under $name', ({ change }) => {
    Object.assign(state, change);
    expect(buttons(render())).toHaveLength(0);
  });

  it('a decline after a grant withdraws in one click', () => {
    state.consent = 'granted';
    const target = render();
    expect(target.textContent).toContain('privacy.notice.choice.current.granted');
    const decline = buttons(target).find((b) => b.textContent?.trim() === DECLINE);
    decline?.click();
    expect(setDataConsent.mock.calls).toEqual([['denied', undefined]]);
  });
});

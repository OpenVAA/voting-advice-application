/**
 * The Admin App's privacy page, mounted for real against a fake admin context.
 *
 * The fake context's `t` returns the key followed by the values of its parameters. Its analytics policy is an active, gated deployment with notice facts, `trackEvents` on and no Global Privacy Control; each test can change any of these before mounting, and `afterEach` restores them. The stored preferences hold a grant of the voter app and one of the Contestant App, which the page must not read as the Admin App's choice. Assertions are on the DOM rather than on component state.
 *
 * What this file holds:
 *
 * 1. **The notice from the live configuration** — the page shows the sections `buildPrivacySections` gives for the Admin App: the pageview count, the Admin App's usage data, the controller and the retention period, the processor and the hosting; the consent-free text in free mode; and that nothing is collected while inactive. It never shows the voter app's political-opinion text.
 * 2. **The consent control** — shown only when the administrator has a choice to make (active, gated, `trackEvents` on, no Global Privacy Control), reading the Admin App's own choice only, and a decline after the Admin App's grant withdraws in one click.
 * 3. **The way back** — the main button leads to the Admin home when signed in and to the Admin login when signed out.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const DEFAULTS = {
  active: true,
  consentMode: 'gated' as 'gated' | 'free',
  trackEvents: true,
  globalPrivacyControl: false,
  isAuthenticated: false,
  adminConsent: undefined as 'granted' | 'denied' | undefined
};

const { box, setDataConsent } = vi.hoisted(() => ({
  box: {} as Record<string, unknown>,
  setDataConsent: vi.fn()
}));
Object.assign(box, DEFAULTS);
const state = box as typeof DEFAULTS;

const context = {
  t: (key: string, params?: Record<string, unknown>) => (params ? `${key} ${Object.values(params).join(' ')}` : key),
  getRoute: { current: (route: string) => `route:${route}` },
  setDataConsent,
  get isAuthenticated() {
    return state.isAuthenticated;
  },
  get appSettings() {
    return { survey: { linkTemplate: 'https://survey.example/?visit={sessionId}', showIn: ['frontpage'] } };
  },
  userPreferences: {
    get current() {
      return {
        dataCollection: { consent: 'granted', date: '2026-11-30' },
        contestantConsent: { consent: 'granted', date: '2026-11-30' },
        ...(state.adminConsent ? { adminConsent: { consent: state.adminConsent, date: '2026-11-30' } } : {})
      };
    }
  },
  analyticsPolicy: {
    get current() {
      return {
        projection: {
          active: state.active,
          consentMode: state.consentMode,
          visitIdMode: 'memory',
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
        app: 'admin',
        appOpen: true,
        consent: state.adminConsent
      };
    }
  }
};

vi.mock('$app/state', () => ({ page: { route: { id: '/admin/privacy' } } }));
vi.mock('$lib/contexts/admin', () => ({ getAdminContext: () => context }));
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

/** The text of the rendered page. */
function text(): string {
  return render().textContent ?? '';
}

describe('the notice from the live configuration', () => {
  it('is titled with the privacy page title', () => {
    const headings = render().querySelectorAll('h1');
    expect(headings).toHaveLength(1);
    expect(headings[0].textContent?.trim()).toBe('privacy.notice.page.title');
  });

  it("while collecting in gated mode shows the pageview count, the Admin App's usage data, controller, retention, processor and hosting", () => {
    const target = render();
    const t = target.textContent ?? '';
    for (const key of [
      'privacy.notice.heading.pageview',
      'privacy.notice.pageview.counted 1',
      'privacy.notice.heading.events',
      'privacy.notice.events.admin',
      'privacy.notice.heading.controller',
      'privacy.notice.controller Example Research Org privacy@example.org',
      'privacy.notice.retention 37',
      'privacy.notice.processor.posthogEu',
      'privacy.notice.hosting'
    ])
      expect(t, key).toContain(key);
    expect(t).not.toContain('privacy.notice.events.voter');
    expect(t).not.toContain('privacy.notice.prompt.voter');
    expect(t).not.toContain('privacy.notice.survey.visitId');
    expect(target.querySelector('[data-testid="admin-privacy-content"]')).not.toBeNull();
  });

  it('in free mode shows the consent-free text of the Admin App', () => {
    state.consentMode = 'free';
    expect(text()).toContain('privacy.notice.free.admin');
  });

  it('while inactive says nothing is collected', () => {
    state.active = false;
    const t = text();
    expect(t).toContain('privacy.notice.inactive');
    expect(t).not.toContain('privacy.notice.pageview.counted');
  });
});

describe('the consent control', () => {
  const ACCEPT = 'privacy.notice.choice.accept';
  const DECLINE = 'privacy.notice.choice.decline';

  function buttons(target: HTMLElement): Array<HTMLButtonElement> {
    return [...target.querySelectorAll('button')].filter((b) =>
      [ACCEPT, DECLINE].includes(b.textContent?.trim() ?? '')
    );
  }

  it('is shown when the administrator has a choice to make, with no choice made: the grants of the other apps do not count', () => {
    const target = render();
    expect(buttons(target)).toHaveLength(2);
    expect(target.textContent).toContain('privacy.notice.choice.current.none');
  });

  it.each([
    { name: 'Global Privacy Control', change: { globalPrivacyControl: true } },
    { name: 'free mode', change: { consentMode: 'free' as const } },
    { name: 'an inactive provider', change: { active: false } },
    { name: 'trackEvents off', change: { trackEvents: false } }
  ])('is not shown under $name', ({ change }) => {
    Object.assign(state, change);
    expect(buttons(render())).toHaveLength(0);
  });

  it("a decline after the Admin App's grant withdraws in one click", () => {
    state.adminConsent = 'granted';
    const target = render();
    expect(target.textContent).toContain('privacy.notice.choice.current.granted');
    const decline = buttons(target).find((b) => b.textContent?.trim() === DECLINE);
    decline?.click();
    expect(setDataConsent.mock.calls).toEqual([['denied', undefined]]);
  });
});

describe('the way back', () => {
  function mainHref(): string | null | undefined {
    return render().querySelector('[data-testid="admin-privacy-return"]')?.getAttribute('href');
  }

  it('leads to the Admin login when signed out', () => {
    expect(mainHref()).toBe('route:AdminAppLogin');
  });

  it('leads to the Admin home when signed in', () => {
    state.isAuthenticated = true;
    expect(mainHref()).toBe('route:AdminAppHome');
  });
});

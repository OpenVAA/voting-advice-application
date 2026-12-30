/**
 * `DataConsent`, mounted against a fake app context whose `analyticsPolicy` applies the real `applicableConsent`, for which consent choice it shows and changes: the Contestant App's own choice (`contestantDataConsent`) on a Contestant route, the voter app's (`dataCollection`) everywhere else, and no choice when the stored voter grant does not cover the tracking id the tab holds; and for the inline description, which names the research identifier while the tab holds one.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applicableConsent, consentPreferenceKey } from '#lib/contexts/app/tracking/sendPolicy.ts';
import type { UserPreferences } from '#lib/contexts/app/userPreferences.type.ts';

const { box, context, research, route, setDataConsent } = vi.hoisted(() => {
  const box = {
    prefs: {} as Record<string, unknown>,
    consent: () => undefined as string | undefined,
    dates: [] as Array<Date>
  };
  const research = { testCondition: undefined, holdsTrackingId: false };
  const route: { id: string | null } = { id: null };
  const setDataConsent = vi.fn();
  const context = {
    t: (key: string, params?: { consentDate?: Date }) => {
      if (params?.consentDate) box.dates.push(params.consentDate);
      return key;
    },
    setDataConsent,
    analyticsPolicy: {
      get current() {
        return { consent: box.consent() };
      }
    },
    research,
    userPreferences: {
      get current() {
        return box.prefs;
      }
    }
  };
  return { box, context, research, route, setDataConsent };
});

vi.mock('$app/state', () => ({ page: { route } }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

// The policy input's consent, decided as the tracking service decides it.
box.consent = () => {
  const key = consentPreferenceKey(route.id);
  const choice = (box.prefs as Partial<UserPreferences>)[key];
  return applicableConsent({ key, choice, holdsTrackingId: research.holdsTrackingId, priorConsent: false });
};

const DataConsent = (await import('./DataConsent.svelte')).default;

const GRANTED = 'privacy.dataConsentLabel.granted';
const DENIED = 'privacy.dataConsentLabel.denied';

describe('DataConsent — the choice of the current app', () => {
  let target: HTMLElement;
  let component: ReturnType<typeof mount> | undefined;

  beforeEach(() => {
    target = document.createElement('div');
    document.body.appendChild(target);
    route.id = null;
    box.prefs = {};
  });

  afterEach(() => {
    if (component) unmount(component);
    component = undefined;
    target.remove();
    research.holdsTrackingId = false;
    vi.clearAllMocks();
  });

  function render(prefs: Partial<UserPreferences>) {
    box.prefs = prefs as Record<string, unknown>;
    component = mount(DataConsent, { target, props: { description: 'none' } });
    flushSync();
  }

  function button(label: string): HTMLButtonElement {
    const found = [...target.querySelectorAll('button')].find((b) => b.textContent?.includes(label));
    if (!found) throw new Error(`no button labelled ${label}`);
    return found;
  }

  const BOTH = {
    dataCollection: { consent: 'denied', date: '2026-10-19' },
    contestantDataConsent: { consent: 'granted', date: '2026-10-19' }
  } as const;

  it('on a Contestant route shows the contestant choice', () => {
    route.id = '/contestant/privacy';
    render(BOTH);
    expect(button(GRANTED).disabled).toBe(true);
    expect(button(DENIED).disabled).toBe(false);
  });

  it('on a voter route shows the voter choice', () => {
    route.id = '/(voters)/privacy';
    render(BOTH);
    expect(button(GRANTED).disabled).toBe(false);
    expect(button(DENIED).disabled).toBe(true);
  });

  it('on a voter route a contestant grant leaves both choices open', () => {
    route.id = '/(voters)/privacy';
    render({ contestantDataConsent: BOTH.contestantDataConsent });
    expect(button(GRANTED).disabled).toBe(false);
    expect(button(DENIED).disabled).toBe(false);
    button(GRANTED).click();
    expect(setDataConsent).toHaveBeenCalledWith('granted');
  });

  it('offers and records a new grant when the stored one does not cover the held tracking id', () => {
    route.id = '/(voters)';
    research.holdsTrackingId = true;
    render({ dataCollection: { consent: 'granted', date: '2026-10-19' } });
    expect(button(GRANTED).disabled).toBe(false);
    expect(button(DENIED).disabled).toBe(false);
    button(GRANTED).click();
    expect(setDataConsent).toHaveBeenCalledWith('granted');
  });

  it('shows a grant that covers a tracking id as made', () => {
    route.id = '/(voters)';
    research.holdsTrackingId = true;
    render({ dataCollection: { consent: 'granted', date: '2026-10-19', coversTrackingId: true } });
    expect(button(GRANTED).disabled).toBe(true);
  });
});

describe('DataConsent — the inline description', () => {
  let target: HTMLElement;
  let component: ReturnType<typeof mount> | undefined;

  afterEach(() => {
    if (component) unmount(component);
    component = undefined;
    target.remove();
    research.holdsTrackingId = false;
  });

  /** Mount the component with its inline description and return the keys of its texts. */
  function inlineKeys(prefs: Partial<UserPreferences> = {}): Array<string> {
    box.prefs = prefs as Record<string, unknown>;
    box.dates = [];
    target = document.createElement('div');
    document.body.appendChild(target);
    component = mount(DataConsent, { target, props: { description: 'inline' } });
    flushSync();
    return [...target.querySelectorAll('p')].map((p) => p.textContent?.trim() ?? '');
  }

  it('is the anonymous one while the tab holds no research tracking id', () => {
    const keys = inlineKeys();
    expect(keys).toContain('common.privacy.dataCollection.content');
    expect(keys).not.toContain('common.privacy.dataCollection.contentTracked');
  });

  it('tells the date of a choice that applies, and of no other', () => {
    route.id = '/(voters)/privacy';
    const dataCollection = { consent: 'granted', date: '2026-10-19' } as const;
    expect(inlineKeys({ dataCollection })).toContain('privacy.dataConsentIntro.granted');
    expect(box.dates.at(-1)).toEqual(new Date('2026-10-19'));
    if (component) unmount(component);
    target.remove();

    research.holdsTrackingId = true;
    expect(inlineKeys({ dataCollection })).toContain('privacy.dataConsentIntro.indetermined');
    expect(box.dates.at(-1)).not.toEqual(new Date('2026-10-19'));
  });

  it('names the research identifier while the tab holds one', () => {
    research.holdsTrackingId = true;
    const keys = inlineKeys();
    expect(keys).toContain('common.privacy.dataCollection.contentTracked');
    expect(keys).not.toContain('common.privacy.dataCollection.content');
  });
});

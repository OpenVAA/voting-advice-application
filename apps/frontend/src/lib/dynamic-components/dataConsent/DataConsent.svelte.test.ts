/**
 * `DataConsent`, mounted against a fake app context, for which stored consent choice it shows and changes: the Contestant App's own choice (`contestantDataConsent`) on a Contestant route, the voter app's (`dataCollection`) everywhere else; and for the inline description, which names the research identifier while the tab holds one.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserPreferences } from '#lib/contexts/app/userPreferences.type.ts';

const { box, context, research, route, setDataConsent } = vi.hoisted(() => {
  const box = { prefs: {} as Record<string, unknown> };
  const research = { testCondition: undefined, holdsTrackingId: false };
  const route: { id: string | null } = { id: null };
  const setDataConsent = vi.fn();
  const context = {
    t: (key: string) => key,
    setDataConsent,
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
  function inlineKeys(): Array<string> {
    box.prefs = {};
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

  it('names the research identifier while the tab holds one', () => {
    research.holdsTrackingId = true;
    const keys = inlineKeys();
    expect(keys).toContain('common.privacy.dataCollection.contentTracked');
    expect(keys).not.toContain('common.privacy.dataCollection.content');
  });
});

/**
 * `DataConsent`, mounted against a fake app context, for which stored consent choice it shows and changes: each app's own, the voter app's (`dataCollection`) on a voter route, the Contestant App's (`contestantConsent`) on a Contestant route and the Admin App's (`adminConsent`) on an Admin route, and none outside the three apps.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserPreferences } from '$lib/contexts/app/userPreferences.type';

const { box, context, route, setDataConsent } = vi.hoisted(() => {
  const box = { prefs: {} as Record<string, unknown> };
  const route: { id: string | null } = { id: null };
  const setDataConsent = vi.fn();
  const context = {
    t: (key: string) => key,
    setDataConsent,
    userPreferences: {
      get current() {
        return box.prefs;
      }
    }
  };
  return { box, context, route, setDataConsent };
});

vi.mock('$app/state', () => ({ page: { route } }));
vi.mock('$lib/contexts/app', () => ({ getAppContext: () => context }));
vi.mock('$lib/contexts/component', () => ({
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
    contestantConsent: { consent: 'granted', date: '2026-10-19' }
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
    render({ contestantConsent: BOTH.contestantConsent });
    expect(button(GRANTED).disabled).toBe(false);
    expect(button(DENIED).disabled).toBe(false);
    button(GRANTED).click();
    expect(setDataConsent).toHaveBeenCalledWith('granted');
  });

  it('on an Admin route shows the Admin App choice, not the voter one', () => {
    route.id = '/admin/(protected)';
    render({ ...BOTH, adminConsent: { consent: 'granted', date: '2026-10-19' } });
    expect(button(GRANTED).disabled).toBe(true);
    expect(button(DENIED).disabled).toBe(false);
  });

  it('on an Admin route a voter grant leaves both choices open', () => {
    route.id = '/admin/(protected)';
    render({ dataCollection: { consent: 'granted', date: '2026-10-19' } });
    expect(button(GRANTED).disabled).toBe(false);
    expect(button(DENIED).disabled).toBe(false);
  });

  it('outside the three apps renders nothing', () => {
    route.id = '/auth/confirm';
    render(BOTH);
    expect(target.querySelectorAll('button')).toHaveLength(0);
  });
});

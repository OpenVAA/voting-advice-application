/**
 * `DataConsent`, mounted against a fake app context.
 *
 * What this file holds:
 *
 * 1. **The choice of the current app** — the stored choice it shows and changes is each app's own, the voter app's (`dataCollection`) on a voter route, the Contestant App's (`contestantConsent`) on a Contestant route and the Admin App's (`adminConsent`) on an Admin route, and none outside the three apps.
 * 2. **Equal prominence** — agree and decline are the same kind of button: the same classes, neither in a warning colour, agree first.
 * 3. **Withdrawal** — declining after a grant records `denied` in one click.
 * 4. **The inline description** — the current choice is stated with `privacy.notice.choice.current.*`.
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

const GRANTED = 'privacy.notice.choice.accept';
const DENIED = 'privacy.notice.choice.decline';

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

  function render(
    prefs: Partial<UserPreferences>,
    description: 'none' | 'inline' = 'none',
    app?: 'voter' | 'contestant' | 'admin'
  ) {
    box.prefs = prefs as Record<string, unknown>;
    component = mount(DataConsent, { target, props: { description, app } });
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
    expect(setDataConsent).toHaveBeenCalledWith('granted', undefined);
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

  it('by default renders the two choices and nothing else', () => {
    route.id = '/(voters)/privacy';
    box.prefs = {};
    component = mount(DataConsent, { target, props: {} });
    flushSync();
    expect([...target.querySelectorAll('button')].map((b) => b.textContent?.trim())).toEqual([GRANTED, DENIED]);
    expect(target.querySelector('dialog')).toBeNull();
  });

  it('outside the three apps renders nothing', () => {
    route.id = '/auth/confirm';
    render(BOTH);
    expect(target.querySelectorAll('button')).toHaveLength(0);
  });

  it('with an `app`, shows and records that app choice on another app route', () => {
    route.id = '/(voters)/privacy';
    render({ ...BOTH, adminConsent: { consent: 'denied', date: '2026-10-19' } }, 'none', 'admin');
    expect(button(GRANTED).disabled).toBe(false);
    expect(button(DENIED).disabled).toBe(true);
    button(GRANTED).click();
    expect(setDataConsent.mock.calls).toEqual([['granted', 'admin']]);
  });

  /** The classes of a button without those that only mark its state. */
  function styleClasses(b: HTMLButtonElement): Array<string> {
    return [...b.classList].filter((c) => c !== 'disabled').sort();
  }

  it.each([
    { name: 'no choice', prefs: {} },
    { name: 'a grant', prefs: { dataCollection: { consent: 'granted', date: '2026-10-19' } } },
    { name: 'a refusal', prefs: { dataCollection: { consent: 'denied', date: '2026-10-19' } } }
  ] as const)('after $name, agree and decline are the same kind of button, agree first', ({ prefs }) => {
    route.id = '/(voters)/privacy';
    render(prefs as Partial<UserPreferences>);
    const buttons = [...target.querySelectorAll('button')];
    expect(buttons.map((b) => b.textContent?.trim())).toEqual([GRANTED, DENIED]);
    expect(styleClasses(button(DENIED))).toEqual(styleClasses(button(GRANTED)));
    for (const b of buttons) expect(b.className, 'no warning colour').not.toMatch(/warning/);
  });

  it('declining after a grant records `denied` in one click', () => {
    route.id = '/(voters)/privacy';
    render({ dataCollection: { consent: 'granted', date: '2026-10-19' } });
    button(DENIED).click();
    expect(setDataConsent.mock.calls).toEqual([['denied', undefined]]);
  });

  it.each([
    { consent: undefined, key: 'privacy.notice.choice.current.none' },
    { consent: 'granted', key: 'privacy.notice.choice.current.granted' },
    { consent: 'denied', key: 'privacy.notice.choice.current.denied' }
  ] as const)('the inline description states the current choice ($consent)', ({ consent, key }) => {
    route.id = '/(voters)/privacy';
    render(consent ? { dataCollection: { consent, date: '2026-10-19' } } : {}, 'inline');
    const text = target.textContent ?? '';
    expect(text).toContain(key);
    expect(text).not.toContain('privacy.dataConsentIntro');
    expect(text).not.toContain('common.privacy.dataCollection.content');
  });
});

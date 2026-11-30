/**
 * `DataConsentPopup`, mounted against a fake app context, with its dialogs' `showModal` and `close` polyfilled. The context's `t` returns the key followed by the values of its parameters.
 *
 * What this file holds: the prompt opens as a modal dialog on mount, named by the voter prompt's title; its body is the voter prompt built from the live configuration, naming the controller and the retention period, followed by the consent control and no further dialog; every close without a choice (Escape, the close button, the backdrop, a close the platform makes) records `denied` once and then runs the caller's `onClose`; a choice made with the consent control records that choice alone; and a View Transition started while the prompt is open runs without names, while one started after it closed runs with them.
 *
 * Escape is pressed through `pressEscape` of `dialogPlatform.testUtils.ts`, which models the browser's own Escape handling.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs, pressEscape } from '$lib/components/modal/dialogPlatform.testUtils';
import { startViewTransition, VT_NO_NAMES_CLASS } from '$lib/utils/viewTransition';

const { context, preferences, route, routeCell, setDataConsent } = vi.hoisted(() => {
  // The `$app/state` mock swaps this cell for a reactive one, so writing `route.id` re-runs the prompt's effects as a navigation does.
  let current: string | null = '/(voters)';
  const routeCell = {
    get: (): string | null => current,
    set: (id: string | null): void => {
      current = id;
    }
  };
  const route = {
    get id(): string | null {
      return routeCell.get();
    },
    set id(id: string | null) {
      routeCell.set(id);
    }
  };
  const preferences: { current: Record<string, unknown> } = { current: {} };
  const setDataConsent = vi.fn();
  const context = {
    t: (key: string, params?: Record<string, unknown>) => (params ? `${key} ${Object.values(params).join(' ')}` : key),
    setDataConsent,
    userPreferences: {
      get current() {
        return preferences.current;
      }
    },
    appSettings: { survey: undefined },
    analyticsPolicy: {
      current: {
        projection: {
          active: true,
          consentMode: 'gated',
          visitIdMode: 'memory',
          notice: {
            retentionDays: 37,
            controller: { name: 'Example Research Org', contact: 'privacy@example.org' },
            processor: 'posthog-eu'
          }
        },
        globalPrivacyControl: false,
        trackEvents: true,
        app: 'voter',
        appOpen: true,
        consent: undefined
      }
    }
  };
  return { context, preferences, route, routeCell, setDataConsent };
});

vi.mock('$app/state', async () => {
  const { SvelteMap } = await import('svelte/reactivity');
  const ids = new SvelteMap<'id', string | null>([['id', routeCell.get()]]);
  routeCell.get = () => ids.get('id') ?? null;
  routeCell.set = (id) => ids.set('id', id);
  return { page: { route } };
});
vi.mock('$lib/contexts/app', () => ({ getAppContext: () => context }));
vi.mock('$lib/contexts/component', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

const DataConsentPopup = (await import('./DataConsentPopup.svelte')).default;

const TITLE = 'privacy.notice.prompt.voter.title';
const GRANTED = 'privacy.notice.choice.accept';
const DENIED = 'privacy.notice.choice.decline';

let restoreDialogs: () => void;

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});

afterAll(() => restoreDialogs());

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  Reflect.deleteProperty(document, 'startViewTransition');
  document.documentElement.classList.remove(VT_NO_NAMES_CLASS);
  route.id = '/(voters)';
  preferences.current = {};
  vi.clearAllMocks();
});

/** Mount the prompt and return its dialog, the caller's `onClose` and a lookup of a button by its text or its accessible label. */
function mountPrompt(props: { app?: 'voter' | 'contestant' | 'admin' } = {}) {
  const onClose = vi.fn();
  const target = document.createElement('div');
  document.body.appendChild(target);
  const popup = mount(DataConsentPopup, { target, props: { onClose, ...props } });
  flushSync();
  teardown.push(() => {
    unmount(popup);
    target.remove();
  });
  const prompt = target.querySelector('dialog');
  if (!prompt) throw new Error('the prompt rendered no dialog');
  function button(text: string, scope: ParentNode = prompt!): HTMLButtonElement {
    const found = [...scope.querySelectorAll('button')].find(
      (b) => b.textContent?.includes(text) || b.getAttribute('aria-label') === text
    );
    if (!found) throw new Error(`no button with the text or label ${text}`);
    return found;
  }
  return { prompt, target, onClose, button };
}

/** Assert that one `denied` was recorded, before the caller's `onClose` ran once. */
function expectOneDeclineThenClose(onClose: ReturnType<typeof vi.fn>): void {
  expect(setDataConsent.mock.calls, 'one decline should be recorded').toEqual([['denied', 'voter']]);
  expect(onClose, "the caller's onClose should run once").toHaveBeenCalledTimes(1);
  expect(setDataConsent.mock.invocationCallOrder[0]).toBeLessThan(onClose.mock.invocationCallOrder[0]);
}

describe('DataConsentPopup — a modal dialog', () => {
  it('opens on mount as the one open dialog, named by its title', () => {
    const { prompt, target } = mountPrompt();

    const open = target.querySelectorAll('dialog[open]');
    expect(open).toHaveLength(1);
    expect(open[0]).toBe(prompt);
    expect(prompt.getAttribute('aria-label')).toBe(TITLE);
    expect(setDataConsent).not.toHaveBeenCalled();
  });

  it('carries the voter test id by default', () => {
    const { prompt } = mountPrompt();

    expect(prompt.getAttribute('data-testid')).toBe('voter-consent-prompt');
  });
});

describe('DataConsentPopup — every close without a choice declines', () => {
  it('Escape records `denied`, then runs onClose', () => {
    const { prompt, onClose } = mountPrompt();

    pressEscape();

    expect(prompt.hasAttribute('open')).toBe(false);
    expectOneDeclineThenClose(onClose);
  });

  it('the close button records `denied`, then runs onClose', () => {
    const { prompt, onClose } = mountPrompt();

    const closeButton = prompt.querySelector<HTMLButtonElement>(':scope > .modal-box > button.btn-circle');
    if (!closeButton) throw new Error('no close button in the prompt');
    closeButton.click();
    flushSync();

    expect(prompt.hasAttribute('open')).toBe(false);
    expectOneDeclineThenClose(onClose);
  });

  it('a click on the backdrop records `denied`, then runs onClose', () => {
    const { prompt, onClose } = mountPrompt();

    const backdrop = prompt.querySelector<HTMLButtonElement>(':scope > .modal-backdrop > button');
    if (!backdrop) throw new Error('no backdrop button in the prompt');
    backdrop.click();
    flushSync();

    expect(prompt.hasAttribute('open')).toBe(false);
    expectOneDeclineThenClose(onClose);
  });

  it('a close the platform makes records `denied`, then runs onClose', () => {
    const { prompt, onClose } = mountPrompt();

    prompt.removeAttribute('open');
    prompt.dispatchEvent(new Event('close'));
    flushSync();

    expectOneDeclineThenClose(onClose);
  });
});

describe('DataConsentPopup — a choice', () => {
  it('the grant button records `granted` once, and the close that follows adds nothing', () => {
    const { prompt, onClose, button } = mountPrompt();

    button(GRANTED).click();
    flushSync();

    expect(prompt.hasAttribute('open')).toBe(false);
    expect(setDataConsent.mock.calls).toEqual([['granted', 'voter']]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('the decline button records `denied` once, and the close that follows adds nothing', () => {
    const { prompt, onClose, button } = mountPrompt();

    button(DENIED).click();
    flushSync();

    expect(prompt.hasAttribute('open')).toBe(false);
    expect(setDataConsent.mock.calls).toEqual([['denied', 'voter']]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('DataConsentPopup — the prompt from the live configuration', () => {
  it('states the voter prompt with the controller and the retention period, then the consent control', () => {
    const { prompt, button } = mountPrompt();

    const text = prompt.textContent ?? '';
    for (const key of [
      'privacy.notice.prompt.voter.collected',
      'privacy.notice.purpose.research',
      'privacy.notice.basis.explicitConsent',
      'privacy.notice.refusal',
      'privacy.notice.withdrawal'
    ])
      expect(text, key).toContain(key);
    expect(text).toContain('privacy.notice.controller Example Research Org privacy@example.org');
    expect(text).toContain('privacy.notice.retention 37');
    expect(button(GRANTED)).toBeDefined();
    expect(button(DENIED)).toBeDefined();
    expect(text).not.toContain('dynamic.privacy.dataConsentIntro.popup');
  });

  it('holds no further dialog: the whole notice is in the prompt', () => {
    const { prompt } = mountPrompt();

    expect([...prompt.querySelectorAll('dialog')].filter((d) => d !== prompt)).toHaveLength(0);
  });
});

describe('DataConsentPopup — View Transitions', () => {
  function stubTransition(): void {
    const start = vi.fn((callback: () => void) => {
      callback();
      return {
        finished: Promise.resolve(),
        ready: Promise.resolve(),
        updateCallbackDone: Promise.resolve(),
        skipTransition: vi.fn()
      };
    });
    Object.defineProperty(document, 'startViewTransition', { value: start, configurable: true });
  }

  async function settle(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
  }

  it('a transition started while the prompt is open runs without names, and one started after it closed runs with them', async () => {
    mountPrompt();
    stubTransition();
    const root = document.documentElement;

    startViewTransition(() => undefined);
    expect(root.classList.contains(VT_NO_NAMES_CLASS), 'the names should be stripped while the prompt is open').toBe(
      true
    );
    await settle();

    pressEscape();
    startViewTransition(() => undefined);
    expect(root.classList.contains(VT_NO_NAMES_CLASS), 'the names should be kept after the prompt closed').toBe(false);
    await settle();
    expect(root.classList.contains(VT_NO_NAMES_CLASS)).toBe(false);
  });
});

describe("DataConsentPopup — the Admin App's own prompt", () => {
  const ADMIN_TITLE = 'privacy.notice.prompt.admin.title';

  /** On an Admin App page, with grants of the voter app and the Contestant App stored and no Admin App choice. */
  function mountAdminPrompt() {
    route.id = '/admin/(protected)';
    preferences.current = {
      dataCollection: { consent: 'granted', date: '2026-11-30' },
      contestantConsent: { consent: 'granted', date: '2026-11-30' }
    };
    return mountPrompt({ app: 'admin' });
  }

  it("is named by the Admin App's prompt title and carries the Admin test id", () => {
    const { prompt } = mountAdminPrompt();

    expect(prompt.getAttribute('aria-label')).toBe(ADMIN_TITLE);
    expect(prompt.getAttribute('data-testid')).toBe('admin-consent-prompt');
    expect(prompt.querySelector('[data-testid="admin-consent-notice"]')).not.toBeNull();
  });

  it("states the Admin App's usage data, the controller and the retention period, and no political-opinion text", () => {
    const { prompt } = mountAdminPrompt();

    const text = prompt.textContent ?? '';
    expect(text).toContain('privacy.notice.prompt.admin.usageData');
    expect(text).toContain('privacy.notice.controller Example Research Org privacy@example.org');
    expect(text).toContain('privacy.notice.retention 37');
    expect(text).not.toContain('privacy.notice.prompt.voter');
    expect(text).not.toContain('privacy.notice.purpose.research');
  });

  it('offers both choices: a grant of another app is not the Admin App choice', () => {
    const { prompt, button } = mountAdminPrompt();

    expect(button(GRANTED).disabled).toBe(false);
    expect(button(DENIED).disabled).toBe(false);
    button(GRANTED).click();
    flushSync();

    expect(prompt.hasAttribute('open')).toBe(false);
    expect(setDataConsent.mock.calls).toEqual([['granted', 'admin']]);
  });

  it('a close without a choice records `denied` as the Admin App choice', () => {
    const { onClose } = mountAdminPrompt();

    pressEscape();

    expect(setDataConsent.mock.calls).toEqual([['denied', 'admin']]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('DataConsentPopup — a prompt asks only within its own app', () => {
  it('closes and records nothing when a navigation leaves its app while it is open', () => {
    route.id = '/admin/(protected)';
    const { prompt, onClose } = mountPrompt({ app: 'admin' });
    expect(prompt.hasAttribute('open')).toBe(true);

    route.id = '/(voters)';
    flushSync();

    expect(prompt.hasAttribute('open'), 'the Admin prompt should not stay open on a voter page').toBe(false);
    expect(setDataConsent).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('never opens, records nothing and lets the queue move on when it mounts outside its app', () => {
    route.id = '/contestant/(protected)';
    const { prompt, onClose } = mountPrompt({ app: 'voter' });

    expect(prompt.hasAttribute('open')).toBe(false);
    expect(setDataConsent).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("records the choice as its own app's, whatever the current route", () => {
    route.id = '/admin/(protected)';
    const { button } = mountPrompt({ app: 'admin' });

    button(GRANTED).click();
    flushSync();

    expect(setDataConsent.mock.calls).toEqual([['granted', 'admin']]);
  });

  it('a later close of a prompt that left its app adds no decline', () => {
    route.id = '/admin/(protected)';
    const { onClose } = mountPrompt({ app: 'admin' });
    route.id = '/(voters)/(located)/results';
    flushSync();

    pressEscape();

    expect(setDataConsent).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

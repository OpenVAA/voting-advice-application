/**
 * The shared password-reset screen, mounted with the Admin App's props over fake contexts: its root carries the id it is given, it names the account by the address it is given, and a saved password leads to the home address it is given with the loads rerun, or by a full load from a page with no project, while a failed save says so and leads nowhere.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DataApiActionResult } from '#lib/api/base/actionResult.type.ts';

// The fake `t` returns the key. Hoisted, since the mock factories are.
const fakes = vi.hoisted(() => ({
  t: (key: string): string => key,
  goto: vi.fn(),
  leaveByFullLoad: vi.fn(async () => undefined),
  pageData: { projectId: null as string | null },
  openSupportModal: vi.fn(),
  appType: 'admin' as 'admin' | 'contestant'
}));

vi.mock('$app/navigation', async (importOriginal) => ({ ...(await importOriginal<object>()), goto: fakes.goto }));
vi.mock('$app/state', () => ({ page: { data: fakes.pageData, params: {} } }));
vi.mock('#lib/components/preventNavigation/navigationGuards.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  leaveByFullLoad: fakes.leaveByFullLoad
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: fakes.t, darkMode: false })
}));

// The one context the code form takes the second factor from: the screen is shown in the Contestant App too, which has no admin context.
vi.mock('#lib/contexts/auth/index.ts', () => ({
  getAuthContext: () => ({ enrollSecondFactor: vi.fn(), verifySecondFactor: vi.fn() })
}));

// The app context is the Admin App's unless a case sets the Contestant App's.
vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t: fakes.t,
    appType: {
      get current() {
        return fakes.appType;
      }
    },
    openSupportModal: { current: fakes.openSupportModal },
    appSettings: { admin: { email: 'support@example.test' } },
    getRoute: { current: (route: string) => `/route/${route}` }
  })
}));

vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({
    video: { hasContent: false },
    setRouteTitle: () => undefined,
    pageStyles: { use: () => undefined },
    topBarSettings: { use: () => undefined }
  })
}));

// jsdom ships no `window.matchMedia`, and `svelte/motion` reads it when it is imported through the `#layouts/main` barrel. The stub answers "no preference".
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

const PasswordResetScreen = (await import('./PasswordResetScreen.svelte')).default;

const ADDRESS = 'admin@example.test';
const PASSWORD = 'A-new-Passw0rd!long';
const PROJECT = '00000000-0000-0000-0000-000000000001';

let teardown: Array<() => void> = [];

beforeEach(() => {
  fakes.pageData.projectId = PROJECT;
});

afterEach(() => {
  for (const fn of teardown) fn();
  teardown = [];
  fakes.goto.mockReset();
  fakes.leaveByFullLoad.mockClear();
  fakes.openSupportModal.mockReset();
  fakes.appType = 'admin';
  document.body.innerHTML = '';
});

/** Mount the screen as the Admin App's page renders it, with a store of the password that answers as given. */
function mountScreen(answer: DataApiActionResult = { type: 'success' }, secondFactorNeeded = false) {
  const setPassword = vi.fn(async () => answer);
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(PasswordResetScreen, {
    target,
    props: {
      appName: 'adminApp.login.appSubtitle',
      email: ADDRESS,
      secondFactorNeeded,
      setPassword,
      homeHref: '/admin',
      testId: 'admin-password-reset'
    }
  });
  teardown.push(() => unmount(component));
  flushSync();
  return { target, setPassword };
}

/** Type the password and its confirmation into the setter's two fields, and press the main button. */
async function save(target: HTMLElement): Promise<void> {
  for (const field of target.querySelectorAll<HTMLInputElement>('input[type="password"]')) {
    field.value = PASSWORD;
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }
  flushSync();
  target.querySelector<HTMLButtonElement>('[data-testid="set-password-submit"]')?.click();
  for (let i = 0; i < 4; i++) await tick();
}

describe('PasswordResetScreen', () => {
  it('carries the root test id it is given and names the account by the address it is given', () => {
    const { target } = mountScreen();

    expect(target.querySelector('[data-testid="admin-password-reset"]')).not.toBeNull();
    expect(target.querySelector('[data-testid="password-reset-email"]')?.textContent?.trim()).toBe(ADDRESS);
    expect(target.textContent).toContain('adminApp.login.appSubtitle');
  });

  it('asks for the second factor in place of the form while the session owes it', () => {
    const { target } = mountScreen(undefined, true);

    expect(target.querySelector('[data-testid="password-reset-second-factor"]')).not.toBeNull();
    expect(target.querySelector('[data-testid="second-factor-form"]')).not.toBeNull();
    expect(target.querySelector('input[type="password"]')).toBeNull();
  });

  it('saves the password once and leads to the home address it is given, with the loads rerun', async () => {
    const { target, setPassword } = mountScreen();

    await save(target);

    expect(setPassword).toHaveBeenCalledTimes(1);
    expect(setPassword).toHaveBeenCalledWith({ password: PASSWORD });
    expect(fakes.goto).toHaveBeenCalledWith('/admin', { refreshAll: true });
    expect(fakes.leaveByFullLoad).not.toHaveBeenCalled();
  });

  it('leaves a page with no project by a full load of the home address', async () => {
    fakes.pageData.projectId = null;
    const { target } = mountScreen();

    await save(target);

    expect(fakes.leaveByFullLoad.mock.calls).toEqual([['/admin']]);
    expect(fakes.goto).not.toHaveBeenCalled();
  });

  it('says a save failed and leads nowhere', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { target } = mountScreen({ type: 'failure' } as DataApiActionResult);

    await save(target);

    expect(target.querySelector('[data-testid="password-reset-error"]')).not.toBeNull();
    expect(fakes.goto).not.toHaveBeenCalled();
  });

  it.each(['admin', 'contestant'] as const)(
    'offers a support button that opens the support form with the password-reset failure (%s)',
    (appType) => {
      fakes.appType = appType;
      const { target } = mountScreen();

      const support = target.querySelectorAll<HTMLElement>('[data-testid="contestant-contact-support"]');
      expect(support).toHaveLength(1);
      expect(support[0].tagName).toBe('BUTTON');
      expect(support[0].hasAttribute('href')).toBe(false);
      expect(target.querySelector('[href^="mailto:"], [href*="#support"]')).toBeNull();
      support[0].click();
      expect(fakes.openSupportModal).toHaveBeenCalledOnce();
      expect(fakes.openSupportModal).toHaveBeenCalledWith({ failure: 'password-reset' });
    }
  );
});

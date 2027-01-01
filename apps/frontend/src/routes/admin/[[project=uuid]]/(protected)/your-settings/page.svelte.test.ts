/**
 * The Admin App's own-settings page, mounted against a fake admin context: the address, the two-step sign-in's state and the deletion of the account, which tracks the event and signs out, or tells the last administrator that it was refused.
 *
 * Messages render as their keys.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PageData } from './$types';

const admin = vi.hoisted(() => ({
  t: (key: string) => key,
  deleteAccount: vi.fn(),
  logout: vi.fn(async () => undefined),
  setPassword: vi.fn(),
  removeSecondFactor: vi.fn(),
  track: vi.fn()
}));

vi.mock('#lib/contexts/admin/index.ts', () => ({ getAdminContext: () => admin }));

vi.mock('#lib/contexts/app/index.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getAppContext: () => ({
    t: admin.t,
    track: () => undefined,
    getRoute: { current: (route: string | { route: string }) => `/${typeof route === 'string' ? route : route.route}` }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    t: admin.t,
    locale: 'en',
    locales: ['en'],
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

const auth = vi.hoisted(() => ({
  enrollSecondFactor: vi.fn(() => new Promise<never>(() => undefined)),
  verifySecondFactor: vi.fn()
}));

vi.mock('#lib/contexts/auth/index.ts', () => ({ getAuthContext: () => auth }));

vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({ setRouteTitle: () => undefined })
}));

// jsdom has no `window.matchMedia`, which `svelte/motion` reads when the password validator loads. The stub answers "no preference".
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

const { default: Page } = await import('./+page.svelte');

let component: ReturnType<typeof mount> | undefined;

beforeEach(() => vi.clearAllMocks());

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.innerHTML = '';
});

function show(data: Partial<PageData> = {}): void {
  component = mount(Page, {
    target: document.body,
    props: {
      data: {
        email: 'admin@example.org',
        secondFactorNeeded: false,
        secondFactor: { enrolled: true, required: false },
        ...data
      } as PageData
    }
  });
  flushSync();
}

function byTestId(id: string): HTMLElement | null {
  return document.querySelector(`[data-testid="${id}"]`);
}

/** Press "Delete my account" and the button that confirms it. */
async function confirmDeletion(): Promise<void> {
  byTestId('settings-delete-account-start')?.click();
  await vi.waitFor(() => expect(byTestId('settings-delete-account-confirm')).not.toBeNull());
  byTestId('settings-delete-account-confirm')?.click();
}

describe("the Admin App's own-settings page", () => {
  it('shows the address and the sections, the two-step sign-in under the id an address can name', () => {
    show();
    expect((byTestId('settings-email') as HTMLInputElement | null)?.value).toBe('admin@example.org');
    expect(byTestId('settings-new-password')).not.toBeNull();
    expect(byTestId('admin-second-factor')?.getAttribute('aria-labelledby')).toBe('two-step');
    expect(document.getElementById('two-step')).not.toBeNull();
    expect(byTestId('second-factor-on')).not.toBeNull();
    expect(byTestId('settings-delete-account')).not.toBeNull();
  });

  it('tells that the two-step sign-in is off when the account has no factor', () => {
    show({ secondFactor: { enrolled: false, required: false } } as Partial<PageData>);
    expect(byTestId('second-factor-off')).not.toBeNull();
    expect(byTestId('second-factor-on')).toBeNull();
  });

  it('starts the set-up of the two-step sign-in only when its button is pressed', async () => {
    show({ secondFactor: { enrolled: false, required: false } } as Partial<PageData>);
    expect(auth.enrollSecondFactor).not.toHaveBeenCalled();
    byTestId('second-factor-set-up')?.click();
    await vi.waitFor(() => expect(auth.enrollSecondFactor).toHaveBeenCalledTimes(1));
    expect(byTestId('second-factor-set-up')).toBeNull();
  });

  it('asks for the second factor in place of the password fields when the data says so', () => {
    show({ secondFactorNeeded: true });
    expect(byTestId('settings-password-second-factor')).not.toBeNull();
    expect(byTestId('settings-new-password')).toBeNull();
  });

  it('tracks a confirmed deletion and signs out', async () => {
    admin.deleteAccount.mockResolvedValue({ type: 'success' });
    show();
    await confirmDeletion();
    await vi.waitFor(() => expect(admin.logout).toHaveBeenCalledTimes(1));
    expect(admin.track).toHaveBeenCalledWith('adminAccount_deleted');
  });

  it('tells the last administrator that the deletion was refused, and stays signed in', async () => {
    admin.deleteAccount.mockResolvedValue({ type: 'failure' });
    show();
    await confirmDeletion();
    await vi.waitFor(() =>
      expect(byTestId('settings-delete-account-error')?.textContent).toContain(
        'adminApp.userSettings.deleteAccount.refused'
      )
    );
    expect(admin.logout).not.toHaveBeenCalled();
    expect(admin.track).not.toHaveBeenCalled();
  });

  it('tells of a deletion that failed', async () => {
    admin.deleteAccount.mockRejectedValue(new Error('offline'));
    show();
    await confirmDeletion();
    await vi.waitFor(() =>
      expect(byTestId('settings-delete-account-error')?.textContent).toContain(
        'adminApp.userSettings.deleteAccount.error'
      )
    );
    expect(admin.logout).not.toHaveBeenCalled();
  });
});

/**
 * The maintenance page, mounted for real against a fake app context: a visitor who meets it, in the Voter App or the Contestant App, can open the support form from it, and its event says why it is shown.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const fakes = vi.hoisted(() => ({
  t: (key: string): string => key,
  appType: 'voter' as 'voter' | 'contestant',
  openSupportModal: vi.fn(),
  track: vi.fn()
}));

vi.mock('$app/state', () => ({ page: { params: {}, data: {} } }));
vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t: fakes.t,
    track: fakes.track,
    appType: {
      get current() {
        return fakes.appType;
      }
    },
    getRoute: { current: (route: string) => `/route/${route}` },
    openSupportModal: { current: fakes.openSupportModal }
  })
}));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: fakes.t, darkMode: false })
}));

const MaintenancePage = (await import('./MaintenancePage.svelte')).default;

let teardown: (() => void) | undefined;

afterEach(() => {
  teardown?.();
  teardown = undefined;
  fakes.openSupportModal.mockReset();
  fakes.track.mockReset();
});

describe('MaintenancePage', () => {
  it.each(['voter', 'contestant'] as const)('offers a button that opens the support form (%s)', (appType) => {
    fakes.appType = appType;
    const target = document.body.appendChild(document.createElement('div'));
    const component = mount(MaintenancePage, { target });
    flushSync();
    teardown = () => {
      unmount(component);
      target.remove();
    };

    const support = target.querySelector<HTMLElement>('main [data-testid="contestant-contact-support"]');
    expect(support?.tagName).toBe('BUTTON');
    support!.click();
    expect(fakes.openSupportModal).toHaveBeenCalledOnce();
  });

  it.each([
    [undefined, 'maintenance'],
    ['closed', 'closed']
  ] as const)('sends its event once with the reason: %s', (reason, sent) => {
    const target = document.body.appendChild(document.createElement('div'));
    const component = mount(MaintenancePage, { target, props: { reason } });
    flushSync();
    teardown = () => {
      unmount(component);
      target.remove();
    };
    expect(fakes.track).toHaveBeenCalledExactlyOnceWith('maintenance_shown', { reason: sent });
  });
});

/**
 * The usage event of the settings group page: each save that lands sends the group's id once, and nothing of what was saved. And the notice of each app whose time under the plan has run out.
 */
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, it, vi } from 'vitest';
import type { Component } from 'svelte';

const mocks = vi.hoisted(() => ({
  track: vi.fn(),
  postAction: vi.fn(),
  confirm: undefined as (() => Promise<string | void>) | undefined
}));
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({
    t: (key: string) => key,
    locale: 'en',
    getRoute: { current: () => '/' },
    track: mocks.track
  })
}));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t: (key: string) => key }) }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t: (key: string) => key }) }));
vi.mock('#lib/admin/components/page/index.ts', async () => ({
  AdminPage: (await import('#lib/admin/collections/fixtures/PageStub.svelte')).default
}));
vi.mock('#lib/admin/settings/components/index.ts', () => ({ SettingsForm: () => undefined }));
vi.mock('$app/state', () => ({ page: { params: { group: 'results' }, data: {}, url: new URL('http://localhost/') } }));
vi.mock('$app/navigation', () => ({ goto: vi.fn() }));

const Page = (await import('./+page.svelte')).default;

let component: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (component) unmount(component);
  document.body.replaceChildren();
  vi.clearAllMocks();
});

function render(props: Record<string, unknown>): void {
  component = mount(Page as Component<never>, { target: document.body, props: props as never });
  flushSync();
}

it('sends the event of every save, also a second one in a row, and none for a refused one', () => {
  const props = $state({ data: { settings: null }, form: { type: 'invalid', errors: [] } as object });
  render(props);
  expect(mocks.track).not.toHaveBeenCalled();
  for (let save = 1; save <= 2; save++) {
    props.form = { type: 'saved' };
    flushSync();
    expect(mocks.track.mock.calls).toEqual(
      Array.from({ length: save }, () => ['adminSettings_saved', { group: 'results' }])
    );
  }
});

it.each([
  { voters: true, contestants: false },
  { voters: false, contestants: true }
])('says which app the time of the plan has closed: %j', (timeOver) => {
  render({ data: { settings: { version: '[]', account: null, timeOver } }, form: null });
  for (const app of ['voters', 'contestants'] as const) {
    const notice = document.querySelector(`[data-testid="admin-settings-timeOver-${app}"]`);
    expect(notice?.textContent?.includes(`adminApp.settings.timeOver.${app}`) ?? false).toBe(timeOver[app]);
  }
});

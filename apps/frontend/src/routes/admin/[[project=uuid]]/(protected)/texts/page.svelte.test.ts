/**
 * The usage event of the list of texts: a removal of the unused texts that lands sends its kind once, and nothing of the texts.
 */
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, it, vi } from 'vitest';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import type { Component } from 'svelte';

const mocks = vi.hoisted(() => ({
  track: vi.fn(),
  runCommand: vi.fn(),
  confirm: undefined as (() => Promise<string | void>) | undefined
}));
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({
    t: (key: string) => key,
    locale: 'en',
    getRoute: { current: () => '/' },
    track: mocks.track,
    commands: fakeAdminCommands(mocks.runCommand)
  })
}));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t: (key: string) => key }) }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t: (key: string) => key }) }));
vi.mock('#lib/admin/components/page/index.ts', async () => ({
  AdminPage: (await import('#lib/admin/collections/fixtures/PageStub.svelte')).default
}));
vi.mock('#lib/admin/components/dialog/index.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ConfirmDialog: (_anchor: unknown, { onConfirm }: { onConfirm: () => Promise<string | void> }) => {
    mocks.confirm = onConfirm;
    return {};
  }
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(), refreshAll: vi.fn() }));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/admin/texts'), state: {} } }));
vi.mock('#lib/admin/components/collectionList/index.ts', () => ({ CollectionList: () => ({}) }));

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

it('sends the event of a removal that lands, and none for a refused one', async () => {
  render({ data: { query: { page: 1 }, page: null, error: false } });
  mocks.runCommand.mockResolvedValueOnce({ type: 'failure', status: 409, data: { type: 'used' } });
  await mocks.confirm!();
  expect(mocks.track).not.toHaveBeenCalled();
  mocks.runCommand.mockResolvedValueOnce({ type: 'success', status: 200, data: { type: 'removed', count: 2 } });
  await mocks.confirm!();
  expect(mocks.track.mock.calls).toEqual([['adminTexts_saved', { action: 'remove' }]]);
});

/**
 * The usage events of the page of one text: each save and removal that lands sends its kind once, and nothing of the text.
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
vi.mock('#lib/admin/components/dialog/index.ts', () => ({
  ConfirmDialog: (_anchor: unknown, { onConfirm }: { onConfirm: () => Promise<string | void> }) => {
    mocks.confirm = onConfirm;
    return {};
  }
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(), refreshAll: vi.fn() }));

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
  const props = $state({ data: { text: null }, form: { type: 'invalid', errors: [] } as object });
  render(props);
  expect(mocks.track).not.toHaveBeenCalled();
  for (let save = 1; save <= 2; save++) {
    props.form = { type: 'saved' };
    flushSync();
    expect(mocks.track.mock.calls).toEqual(
      Array.from({ length: save }, () => ['adminTexts_saved', { action: 'save' }])
    );
  }
});

it('sends the event of a removal that lands, and none for a refused one', async () => {
  render({ data: { text: { key: 'old.key', text: null, version: '{}' } }, form: null });
  mocks.runCommand.mockResolvedValueOnce({ type: 'failure', status: 409, data: { type: 'used' } });
  await mocks.confirm!();
  expect(mocks.track).not.toHaveBeenCalled();
  mocks.runCommand.mockResolvedValueOnce({ type: 'success', status: 200, data: { type: 'removed', count: 1 } });
  await mocks.confirm!();
  expect(mocks.runCommand).toHaveBeenLastCalledWith('removeUnusedTexts', { keys: ['old.key'] });
  expect(mocks.track.mock.calls).toEqual([['adminTexts_saved', { action: 'remove' }]]);
});

/**
 * A move on the constituencies page: one that lands sends its usage event with the number moved alone and is confirmed again after an identical one was dismissed, and a refused one sends nothing.
 */
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import type { Component } from 'svelte';
import type { AdminDialogProps } from '#lib/admin/components/dialog/index.ts';
import type { AdminTableProps } from '#lib/admin/components/table/index.ts';
import type { TreeRow } from '#lib/admin/structure/constituencyTree.ts';

const mocks = vi.hoisted(() => ({
  track: vi.fn(),
  runCommand: vi.fn(),
  table: undefined as Pick<AdminTableProps<TreeRow>, 'actions'> | undefined,
  dialog: undefined as AdminDialogProps | undefined
}));
function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({
    t,
    locale: 'en',
    getRoute: { current: () => '/' },
    track: mocks.track,
    commands: fakeAdminCommands(mocks.runCommand)
  })
}));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t }) }));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t, locale: 'en', locales: ['en'] })
}));
vi.mock('#lib/admin/components/page/index.ts', async () => ({
  AdminPage: (await import('#lib/admin/collections/fixtures/PageStub.svelte')).default
}));
vi.mock('#lib/admin/components/dialog/index.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  AdminDialog: (anchor: Comment, props: AdminDialogProps) => {
    mocks.dialog = props;
    (props.children as ((anchor: Comment) => void) | undefined)?.(anchor);
    return { openModal: vi.fn() };
  }
}));
vi.mock('#lib/admin/components/table/index.ts', () => ({
  AdminTable: (_anchor: unknown, props: AdminTableProps<TreeRow>) => {
    mocks.table = props;
    return {};
  }
}));
vi.mock('#lib/admin/collections/components/index.ts', () => ({ CollectionTransferDialogs: () => ({}) }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(), refreshAll: vi.fn(async () => undefined) }));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/admin/constituencies'), state: {} } }));

const Page = (await import('./+page.svelte')).default;

function row(id: string, parentId: string | null, children = 0): TreeRow {
  return { id, version: 'v1', name: id, shortName: id, parentId, band: 'b', children };
}
const ROWS = [row('north', null, 1), row('town', 'north'), row('south', null)];

beforeAll(() => {
  // jsdom has no `scrollIntoView`, which moving the highlight calls.
  Element.prototype.scrollIntoView ??= () => undefined;
});

let component: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (component) unmount(component);
  document.body.replaceChildren();
  vi.clearAllMocks();
});

function render(): void {
  const tree = { rows: ROWS, bands: [{ id: 'b', groups: [], elections: [], counts: [2, 1] }] };
  component = mount(Page as Component<never>, {
    target: document.body,
    props: { data: { tree, error: false } } as never
  });
  flushSync();
}

/** Choose the larger constituency `south` for `town` and confirm the move. */
async function moveTown(): Promise<string | void> {
  mocks.table!.actions!(ROWS[1]).find(({ testId }) => testId?.endsWith('-move'))!.onSelect!();
  flushSync();
  const combobox = document.querySelector<HTMLInputElement>('[data-testid="admin-constituencies-move-target"]')!;
  combobox.focus();
  // `south` is the only other larger constituency.
  for (const key of ['ArrowDown', 'Enter']) {
    flushSync();
    await tick();
    combobox.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  }
  combobox.blur();
  flushSync();
  const refusal = await mocks.dialog!.onConfirm!();
  flushSync();
  return refusal as string | void;
}

function banner(): HTMLElement {
  return document.querySelector<HTMLElement>('[data-testid="admin-constituencies-status"]')!;
}

it('sends the number moved of a move that lands, and nothing for a refused one', async () => {
  render();
  mocks.runCommand.mockResolvedValueOnce({ type: 'failure', status: 409, data: { reason: 'changed', moved: 0 } });
  expect(await moveTown()).toBe('adminApp.structure.tree.move.changed');
  expect(mocks.track).not.toHaveBeenCalled();
  mocks.runCommand.mockResolvedValueOnce({ type: 'success', status: 200, data: { moved: 1 } });
  expect(await moveTown()).toBeUndefined();
  expect(mocks.track.mock.calls).toEqual([['adminConstituencies_moved', { moved: 1 }]]);
});

it('confirms a move again after the same confirmation was dismissed', async () => {
  render();
  mocks.runCommand.mockResolvedValue({ type: 'success', status: 200, data: { moved: 1 } });
  await moveTown();
  expect(banner().textContent).toContain('adminApp.structure.tree.move.done');
  banner().querySelector('button')!.click();
  flushSync();
  expect(banner().textContent).not.toContain('adminApp.structure.tree.move.done');
  await moveTown();
  expect(banner().textContent).toContain('adminApp.structure.tree.move.done');
});

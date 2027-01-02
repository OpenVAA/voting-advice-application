/**
 * The page for trying the apps: what its two forms send, what it says of each reply, the list of test candidates and parties with the way into the Contestant App as each, and the removal of them all.
 */
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, it, vi } from 'vitest';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import type { Component } from 'svelte';

const mocks = vi.hoisted(() => ({
  runCommand: vi.fn(),
  refreshAll: vi.fn(),
  confirm: undefined as (() => Promise<string | void>) | undefined
}));
function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({ t, locale: 'en', commands: fakeAdminCommands(mocks.runCommand) })
}));
vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t,
    getRoute: {
      current: ({ route, entityType, entityId }: Record<string, string>) => `/${route}/${entityType}/${entityId}`
    }
  })
}));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t, locale: 'en' }) }));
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
vi.mock('$app/navigation', () => ({ goto: vi.fn(), refreshAll: mocks.refreshAll }));

const Page = (await import('./+page.svelte')).default;

const TESTS = {
  organizations: [{ id: 'o1', name: { en: 'Test Party A' } }],
  candidates: [{ id: 'c1', firstName: 'Ada', lastName: 'Test' }]
};

let component: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (component) unmount(component);
  document.body.replaceChildren();
  vi.clearAllMocks();
});

function render(data: Record<string, unknown>): void {
  component = mount(Page as Component<never>, {
    target: document.body,
    props: {
      data: { tests: null, appOrigin: 'https://p.example', voterAppHref: 'https://p.example/preview', ...data }
    } as never
  });
  flushSync();
}

function byTestId<TElement extends HTMLElement = HTMLElement>(id: string): TElement | null {
  return document.querySelector<TElement>(`[data-testid="${id}"]`);
}

async function submit(button: string): Promise<void> {
  byTestId(button)!
    .closest('form')!
    .dispatchEvent(new SubmitEvent('submit', { cancelable: true, bubbles: true }));
  await vi.waitFor(() => expect(mocks.runCommand).toHaveBeenCalled());
  await Promise.resolve();
  flushSync();
}

it('adds many with the numbers of the form and says how many were added', async () => {
  render({});
  mocks.runCommand.mockResolvedValueOnce({
    type: 'success',
    status: 200,
    data: { type: 'added', organizations: 3, candidates: 12 }
  });
  await submit('admin-try-add-many');
  expect(mocks.runCommand).toHaveBeenCalledWith('addTestContestants', { parties: 3, listSize: 2 });
  await vi.waitFor(() =>
    expect(byTestId('admin-try-status')!.textContent).toContain('outcome.added{"organizations":3,"candidates":12}')
  );
  expect(mocks.refreshAll).toHaveBeenCalledTimes(1);
});

it('adds one of the chosen kind and level, and explains a refusal', async () => {
  render({});
  byTestId<HTMLInputElement>('admin-try-kind-organization')!.click();
  byTestId<HTMLInputElement>('admin-try-level-all')!.click();
  flushSync();
  mocks.runCommand.mockResolvedValueOnce({ type: 'failure', status: 409, data: { type: 'test-limit' } });
  await submit('admin-try-add-one');
  expect(mocks.runCommand).toHaveBeenCalledWith('addTestContestant', { kind: 'organization', level: 'all' });
  await vi.waitFor(() => expect(byTestId('admin-try-status')!.textContent).toContain('outcome.testLimit{"max":300}'));
  expect(mocks.refreshAll).not.toHaveBeenCalled();
});

it('lists the test candidates and parties, each with its way into the Contestant App', () => {
  render({ tests: TESTS });
  const rows = [...document.querySelectorAll('[data-testid="admin-try-test"]')];
  expect(rows.map((row) => row.querySelector('a')!.textContent)).toEqual(['Test Party A', 'Ada Test']);
  expect(
    rows.map((row) => row.querySelector('[data-testid="admin-try-open-contestant"]')!.getAttribute('href'))
  ).toEqual([
    'https://p.example/ContestantAppEntityHome/organization/o1',
    'https://p.example/ContestantAppEntityHome/candidate/c1'
  ]);
});

it('offers no removal while there are none, and removes them all once confirmed', async () => {
  render({});
  expect(byTestId('admin-try-remove')).toBeNull();
  unmount(component!);
  render({ tests: TESTS });
  expect(byTestId('admin-try-remove')).not.toBeNull();
  mocks.runCommand.mockResolvedValueOnce({ type: 'error', error: { status: 500, message: '500' } });
  expect(await mocks.confirm!()).toBe('adminApp.tryApps.outcome.failed');
  mocks.runCommand.mockResolvedValueOnce({ type: 'success', status: 200, data: { type: 'removed', removed: 2 } });
  expect(await mocks.confirm!()).toBeUndefined();
  expect(mocks.runCommand).toHaveBeenLastCalledWith('removeTestContestants', {});
  expect(mocks.refreshAll).toHaveBeenCalledTimes(1);
});

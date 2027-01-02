/**
 * The page for trying the apps: what its two forms send, what it says of each reply, the event each success sends, the list of test candidates and parties with its address, the way into the Contestant App as each, and the removal of them all, and the list of preview links.
 */
import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { chooseAction, mockLayout, openActions } from '#lib/admin/components/popup/popup.testUtils.ts';
import { MAX_TEST_CONTESTANTS } from '#lib/admin/testContestants/testContestants.ts';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import type { Component } from 'svelte';

const mocks = vi.hoisted(() => ({
  runCommand: vi.fn(),
  refreshAll: vi.fn(),
  track: vi.fn(),
  confirm: undefined as (() => Promise<string | void>) | undefined,
  closed: undefined as (() => void) | undefined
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
    track: mocks.track,
    getRoute: {
      current: ({ route, entityType, entityId }: Record<string, string>) => `/${route}/${entityType}/${entityId}`
    }
  })
}));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t, locale: 'en' }) }));
vi.mock('#lib/contexts/layout/index.ts', () => ({ getLayoutContext: () => ({ setRouteTitle: () => undefined }) }));
vi.mock('#lib/admin/components/dialog/index.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ConfirmDialog: (
    _anchor: unknown,
    { onConfirm, onClose }: { onConfirm: () => Promise<string | void>; onClose: () => void }
  ) => {
    mocks.confirm = onConfirm;
    mocks.closed = onClose;
    return {};
  }
}));
vi.mock('$app/navigation', () => ({
  goto: vi.fn(),
  afterNavigate: vi.fn(),
  onNavigate: vi.fn(),
  refreshAll: mocks.refreshAll
}));
const fakePage = vi.hoisted(() => ({
  url: new URL('http://localhost/admin/try'),
  params: {},
  route: { id: null },
  data: {}
}));
vi.mock('$app/state', () => ({ page: fakePage, navigating: { to: null } }));

const Page = (await import('./+page.svelte')).default;

const NONE = { organizations: [], candidates: [] };
const TESTS = {
  organizations: [{ id: 'o1', name: { en: 'Test Party A' } }],
  candidates: [{ id: 'c1', firstName: 'Ada', lastName: 'Test' }]
};

beforeAll(mockLayout);
afterAll(() => {
  vi.unstubAllGlobals();
});

let component: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.replaceChildren();
  fakePage.url = new URL('http://localhost/admin/try');
  vi.clearAllMocks();
});

function render(data: Record<string, unknown>): void {
  component = mount(Page as Component<never>, {
    target: document.body,
    props: {
      data: {
        testContestants: NONE,
        links: [],
        contestantAppOrigin: 'https://p.example',
        voterAppHref: 'https://p.example/preview',
        ...data
      }
    } as never
  });
  flushSync();
}

/** Render the page with data that the next read replaces with `next`. */
function renderThen(data: Record<string, unknown>, next: Record<string, unknown>): void {
  const props = $state({
    data: { testContestants: NONE, links: [], contestantAppOrigin: null, voterAppHref: null, ...data }
  });
  mocks.refreshAll.mockImplementationOnce(async () => {
    Object.assign(props.data, next);
  });
  component = mount(Page as Component<never>, { target: document.body, props: props as never });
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
  expect(mocks.runCommand).toHaveBeenCalledWith('addTestContestants', { organizations: 3, listSize: 2 });
  await vi.waitFor(() =>
    expect(byTestId('admin-try-status')!.textContent).toContain(
      'adminApp.tryApps.outcome.addedOrganizations{"count":3} adminApp.tryApps.outcome.addedCandidates{"count":12}'
    )
  );
  expect(mocks.refreshAll).toHaveBeenCalledTimes(1);
  expect(mocks.track.mock.calls).toEqual([['adminTestContestants_added', { organizations: 3, candidates: 12 }]]);
});

it('adds one of the chosen entity type and level, and explains a refusal', async () => {
  render({});
  byTestId<HTMLInputElement>('admin-try-kind-organization')!.click();
  byTestId<HTMLInputElement>('admin-try-level-all')!.click();
  flushSync();
  mocks.runCommand.mockResolvedValueOnce({ type: 'failure', status: 422, data: { type: 'test-contestant-limit' } });
  await submit('admin-try-add-one');
  expect(mocks.runCommand).toHaveBeenCalledWith('addTestContestant', { entityType: 'organization', level: 'all' });
  await vi.waitFor(() =>
    expect(byTestId('admin-try-status')!.textContent).toContain(
      `outcome.testLimit${JSON.stringify({ max: MAX_TEST_CONTESTANTS })}`
    )
  );
  expect(mocks.refreshAll).not.toHaveBeenCalled();
  expect(mocks.track).not.toHaveBeenCalled();
});

/** The names in the rows of the list of test candidates and parties. */
function namesListed(): Array<string | null> {
  return [...document.querySelectorAll('[data-testid="admin-try-tests-row"] th a')].map((a) => a.textContent);
}

/** The menus of the rows of a list. */
function menusOf(prefix: string): Array<HTMLElement> {
  return [...document.querySelectorAll<HTMLElement>(`[data-testid="${prefix}-row-actions"]`)];
}

it('lists the test candidates and parties with their types, each with its way into the Contestant App in its menu', async () => {
  render({ testContestants: TESTS });
  expect(namesListed()).toEqual(['Test Party A', 'Ada Test']);
  expect(byTestId('admin-try-tests-row')!.textContent).toContain('adminApp.tryApps.list.organization');
  expect(byTestId('admin-try-tests-row')!.querySelector('th a')!.getAttribute('href')).toBe(
    '/AdminAppContestant/organization/o1'
  );
  await openActions(menusOf('admin-try-tests')[1]);
  const link = byTestId('admin-try-open-contestant')!;
  expect(link.getAttribute('href')).toBe('https://p.example/ContestantAppEntityHome/candidate/c1');
  expect(link.hasAttribute('data-sveltekit-reload')).toBe(true);
});

it('gives the rows no menu when the Contestant App has no address', () => {
  render({ testContestants: TESTS, contestantAppOrigin: null });
  expect(namesListed()).toHaveLength(2);
  expect(menusOf('admin-try-tests')).toHaveLength(0);
});

it.each([
  ['?type=candidate', ['Ada Test']],
  ['?sort=name', ['Ada Test', 'Test Party A']],
  ['?q=party', ['Test Party A']]
])('shows the list as the address %s asks', (search, names) => {
  fakePage.url = new URL(`http://localhost/admin/try${search}`);
  render({ testContestants: TESTS });
  expect(namesListed()).toEqual(names);
});

it('pages the list once it has more rows than a page shows', () => {
  const candidates = Array.from({ length: 51 }, (_, i) => ({ id: `c${i}`, firstName: `${i}`, lastName: 'Test' }));
  render({ testContestants: { organizations: [], candidates } });
  expect(namesListed()).toHaveLength(50);
  expect(byTestId('admin-try-tests-next')!.getAttribute('href')).toBe('/admin/try?page=2');
});

it('tells an empty list from one that could not be read', () => {
  render({});
  expect(byTestId('admin-try-tests-empty')!.textContent).toContain('adminApp.tryApps.list.empty');
  expect(byTestId('admin-try-links-empty')!.textContent).toContain('adminApp.tryApps.links.listEmpty');
  unmount(component!);
  render({ testContestants: null, links: null });
  expect(byTestId('admin-try-tests-load-failed')!.textContent).toContain('list.loadFailed');
  expect(byTestId('admin-try-links-load-failed')!.textContent).toContain('list.loadFailed');
});

it('offers no removal while there are none, and removes them all once confirmed', async () => {
  render({});
  expect(byTestId('admin-try-remove')).toBeNull();
  unmount(component!);
  render({ testContestants: TESTS });
  expect(byTestId('admin-try-remove')).not.toBeNull();
  mocks.runCommand.mockResolvedValueOnce({ type: 'error', error: { status: 500, message: '500' } });
  expect(await mocks.confirm!()).toBe('adminApp.tryApps.outcome.failed');
  expect(mocks.track).not.toHaveBeenCalled();
  mocks.runCommand.mockResolvedValueOnce({ type: 'success', status: 200, data: { type: 'removed', removed: 2 } });
  expect(await mocks.confirm!()).toBeUndefined();
  expect(mocks.runCommand).toHaveBeenLastCalledWith('removeTestContestants', {});
  expect(mocks.refreshAll).toHaveBeenCalledTimes(1);
  expect(mocks.track.mock.calls).toEqual([['adminTestContestants_removed']]);
});

it('makes a preview link, shows its address once and explains a refusal', async () => {
  render({});
  expect(byTestId('admin-try-link-made')).toBeNull();
  const name = byTestId<HTMLInputElement>('admin-try-link-name')!;
  name.value = 'The board';
  name.dispatchEvent(new Event('input', { bubbles: true }));
  byTestId<HTMLInputElement>('admin-try-link-days-30')!.click();
  flushSync();
  mocks.runCommand.mockResolvedValueOnce({
    type: 'success',
    status: 200,
    data: { type: 'created', href: 'https://p.example/preview/secret', expiresAt: '2027-02-01T10:00:00Z' }
  });
  await submit('admin-try-link-make');
  expect(mocks.runCommand).toHaveBeenCalledWith('createPreviewLink', { name: 'The board', days: 30 });
  await vi.waitFor(() =>
    expect(byTestId<HTMLInputElement>('admin-try-link-address')!.value).toBe('https://p.example/preview/secret')
  );
  expect(mocks.refreshAll).toHaveBeenCalledTimes(1);
  expect(mocks.track.mock.calls).toEqual([['adminPreviewLink_made', { days: 30 }]]);

  name.value = 'Another';
  name.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
  mocks.runCommand.mockClear();
  mocks.runCommand.mockResolvedValueOnce({ type: 'failure', status: 422, data: { type: 'preview-link-limit' } });
  await submit('admin-try-link-make');
  await vi.waitFor(() => expect(byTestId('admin-try-status')!.textContent).toContain('links.outcome.limit{"max":10}'));
  expect(mocks.track).toHaveBeenCalledTimes(1);
});

it('lists the preview links and withdraws one', async () => {
  render({
    links: [{ id: 'l1', name: 'The board', opened: 3, expiresAt: '2027-02-01T10:00:00Z', createdAt: '2027-01-01' }]
  });
  const row = byTestId('admin-try-links-row')!;
  expect(row.querySelector('th')!.textContent).toContain('The board');
  expect([...row.querySelectorAll('td')].map((cell) => cell.textContent?.trim())).toEqual(
    expect.arrayContaining(['3', expect.stringContaining('2027')])
  );
  mocks.runCommand.mockResolvedValueOnce({ type: 'success', status: 200, data: { type: 'withdrawn' } });
  await chooseAction(menusOf('admin-try-links')[0], 'admin-try-link-withdraw');
  await vi.waitFor(() => expect(mocks.runCommand).toHaveBeenCalledWith('removePreviewLink', { id: 'l1' }));
  await vi.waitFor(() => expect(byTestId('admin-try-status')!.textContent).toContain('links.outcome.withdrawn'));
  expect(mocks.refreshAll).toHaveBeenCalledTimes(1);
  expect(mocks.track.mock.calls).toEqual([['adminPreviewLink_withdrawn']]);
});

it('gives focus to the heading of the links once one is withdrawn, and leaves it after a refusal', async () => {
  const links = [
    { id: 'l1', name: 'The board', opened: 3, expiresAt: '2027-02-01T10:00:00Z', createdAt: '2027-01-01' }
  ];
  renderThen({ links }, { links: [] });
  const button = menusOf('admin-try-links')[0];
  mocks.runCommand.mockResolvedValueOnce({ type: 'error', error: { status: 500, message: '500' } });
  await chooseAction(button, 'admin-try-link-withdraw');
  await vi.waitFor(() => expect(byTestId('admin-try-status')!.textContent).toContain('outcome.failed'));
  expect(document.activeElement).toBe(button);
  expect(mocks.track).not.toHaveBeenCalled();
  mocks.runCommand.mockResolvedValueOnce({ type: 'success', status: 200, data: { type: 'withdrawn' } });
  await chooseAction(button, 'admin-try-link-withdraw');
  await vi.waitFor(() => expect(document.activeElement?.id).toBe('admin-try-links'));
});

it('gives focus to the heading of the list when the dialog closes with every test contestant removed', async () => {
  renderThen({ testContestants: TESTS }, { testContestants: NONE });
  mocks.closed!();
  expect(document.activeElement).toBe(document.body);
  mocks.runCommand.mockResolvedValueOnce({ type: 'success', status: 200, data: { type: 'removed', removed: 2 } });
  await mocks.confirm!();
  mocks.closed!();
  expect(document.activeElement?.id).toBe('admin-try-list');
});

it('closes the three forms that add and make when the plan leaves trying the apps out', () => {
  const SUBMITS = ['admin-try-add-many', 'admin-try-add-one', 'admin-try-link-make'];
  function disabled() {
    return SUBMITS.map((id) => byTestId<HTMLButtonElement>(id)!.disabled);
  }
  render({ withheldFeatures: ['try_apps'] });
  expect(disabled()).toEqual([true, true, true]);
  unmount(component!);
  document.body.replaceChildren();
  render({ withheldFeatures: [] });
  expect(disabled()).toEqual([false, false, true]);
});

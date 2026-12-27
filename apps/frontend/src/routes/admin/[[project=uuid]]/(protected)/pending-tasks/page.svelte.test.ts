/**
 * The pending-tasks page's write side, mounted for real: the selection, the bulk bar and the row actions only for a user who may resolve, each row's actions by the right its kind asks, the note on an unconfirmed party that is itself not confirmed, an applied plan's report, focus and reload, and a single row's action posted through the same form.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { groupRow, nameChangeRow, provisionalRow, unconfirmedRow } from '#lib/admin/pendingTasks/testRows.testUtils.ts';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import type { PendingTask, PendingTasksPage } from '@openvaa/app-shared';
import type { Component } from 'svelte';
import type * as PendingTaskComponents from '#lib/admin/pendingTasks/components/index.ts';
import type { UploadPartyImage } from '#lib/admin/pendingTasks/components/index.ts';
import type { ResolveRights } from '#lib/admin/pendingTasks/resolveRights.ts';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const context = {
  t,
  getRoute: { current: () => '/admin/contestants/x' },
  get locale() {
    return 'en';
  }
};

const mocks = vi.hoisted(() => ({
  refreshAll: vi.fn(async () => undefined),
  applyAction: vi.fn(),
  postAction: vi.fn(),
  /** The upload the page gives its resolve dialog. */
  uploadImage: undefined as UploadPartyImage | undefined,
  /** The enhance callback of the last enhanced form, and the form. */
  enhanced: [] as Array<{ form: HTMLFormElement; submit: (input: unknown) => unknown }>
}));

vi.mock('#lib/contexts/admin/index.ts', () => ({ getAdminContext: () => context }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t }) }));
vi.mock('#layouts/main/index.ts', () => ({
  MainContent: (anchor: unknown, props: { children?: (anchor: unknown) => void }) => props.children?.(anchor)
}));
vi.mock('#lib/admin/utils/postAction.ts', () => ({ postAction: mocks.postAction }));
vi.mock('#lib/admin/pendingTasks/components/index.ts', async (importOriginal) => {
  const original = await importOriginal<typeof PendingTaskComponents>();
  return {
    ...original,
    ResolveRequestDialog: (...[anchor, props]: Parameters<typeof original.ResolveRequestDialog>) => {
      mocks.uploadImage = props.onUploadImage;
      return original.ResolveRequestDialog(anchor, props);
    }
  };
});
vi.mock('$app/navigation', () => ({ goto: vi.fn(), refreshAll: mocks.refreshAll }));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/admin/pending-tasks') } }));
vi.mock('$app/forms', () => ({
  applyAction: mocks.applyAction,
  enhance: (form: HTMLFormElement, submit: (input: unknown) => unknown) => {
    mocks.enhanced.push({ form, submit });
    return { destroy: () => undefined };
  }
}));

const Page = (await import('./+page.svelte')).default;

let restoreDialogs: () => void;
let teardown: Array<() => void> = [];

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});

afterAll(() => restoreDialogs());

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  mocks.enhanced.length = 0;
  mocks.refreshAll.mockClear();
});

const PROVISIONAL = provisionalRow('p1');
const UNCONFIRMED = unconfirmedRow('u1');
const ROWS = [groupRow('g1'), PROVISIONAL, UNCONFIRMED];

function render(
  may: boolean | ResolveRights,
  rows: Array<PendingTask> = ROWS,
  kind?: PendingTask['kind']
): HTMLElement {
  const mayResolve = typeof may === 'boolean' ? { nominations: may, names: may } : may;
  const queuePage: PendingTasksPage = {
    rows,
    total: rows.length,
    may_resolve_nominations: mayResolve.nominations,
    may_resolve_names: mayResolve.names,
    default_locale: 'en',
    elections: []
  };
  const target = document.body.appendChild(document.createElement('div'));
  const mounted = mount(Page as Component<never>, {
    target,
    props: {
      data: { query: kind ? { page: 1, kind } : { page: 1 }, page: queuePage, mayResolve, parents: null, error: false }
    } as never
  });
  flushSync();
  teardown.push(() => {
    unmount(mounted);
    target.remove();
  });
  return target;
}

function byTestId(root: ParentNode, testId: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
}

describe('the pending-tasks page', () => {
  it('shows a user who may not resolve no checkbox, no bar and no apply form', () => {
    const target = render(false);
    expect(target.querySelectorAll('[data-testid="admin-pending-tasks-row"]').length).toBe(3);
    expect(target.querySelectorAll('input[type="checkbox"]').length).toBe(0);
    expect(byTestId(target, 'admin-pending-tasks-bulk')).toBeNull();
    expect(target.querySelector('form[method="POST"]')).toBeNull();
    expect(target.querySelector('[data-testid="admin-pending-tasks-row"] button')).toBeNull();
    expect(byTestId(target, 'admin-pending-tasks-cell-actions')).toBeNull();
  });

  it('gives a user who may resolve a checkbox per row, a select-all and the bar', () => {
    const target = render(true);
    const boxes = [...target.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
    expect(boxes.length).toBe(4);
    expect(boxes.map((box) => box.getAttribute('aria-label'))).toContain('adminApp.pendingTasks.select.all');
    expect(boxes.map((box) => box.getAttribute('aria-label'))).toContain(
      'adminApp.pendingTasks.select.row{"subject":"Provisional Party"}'
    );
    expect(byTestId(target, 'admin-pending-tasks-bulk')).not.toBeNull();
  });

  it('posts the confirmed plan, then reports each row with focus on the report, clears the selection and reloads', async () => {
    const target = render(true);
    const box = [...target.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].find(
      (element) =>
        element.getAttribute('aria-label') === 'adminApp.pendingTasks.select.row{"subject":"Provisional Party"}'
    );
    box?.click();
    flushSync();
    expect(byTestId(target, 'admin-pending-tasks-bulk-count')?.textContent?.trim()).toBe(
      'adminApp.pendingTasks.bulk.selected{"count":1}'
    );

    const form = target.querySelector<HTMLFormElement>('form[method="POST"]');
    if (!form) throw new Error('No apply form');
    const posted = new Promise<string>((resolve) => {
      form.requestSubmit = () => resolve((form.querySelector('input[name="actions"]') as HTMLInputElement).value);
    });

    byTestId(target, 'admin-pending-tasks-bulk-accept')?.click();
    flushSync();
    byTestId(target, 'admin-pending-tasks-bulk-confirm')?.click();
    flushSync();
    expect(JSON.parse(await posted)).toEqual([{ action: 'confirm', id: 'p1', version: PROVISIONAL.version }]);

    const { submit } = mocks.enhanced.find((entry) => entry.form === form) ?? {};
    const callback = (await submit?.({})) as (input: unknown) => Promise<void>;
    await callback({
      result: {
        type: 'success',
        status: 200,
        data: { type: 'done', results: [{ index: 0, outcome: 'done' }], noticeFailed: true }
      }
    });
    flushSync();
    await tick();

    const report = byTestId(target, 'admin-pending-tasks-result');
    expect(report?.textContent).toContain('Provisional Party');
    expect(report?.textContent).toContain('adminApp.pendingTasks.outcomes.done');
    expect(byTestId(target, 'admin-pending-tasks-result-notice-failed')).not.toBeNull();
    expect(document.activeElement).toBe(byTestId(target, 'admin-pending-tasks-result-heading'));
    expect(mocks.refreshAll).toHaveBeenCalledTimes(1);
    expect(byTestId(target, 'admin-pending-tasks-bulk-count')?.textContent?.trim()).toBe(
      'adminApp.pendingTasks.bulk.selected{"count":0}'
    );
  });

  it('announces a refused call and keeps the selection', async () => {
    const target = render(true);
    target
      .querySelector<HTMLInputElement>('input[type="checkbox"][aria-label="adminApp.pendingTasks.select.all"]')
      ?.click();
    flushSync();
    const form = target.querySelector<HTMLFormElement>('form[method="POST"]');
    const { submit } = mocks.enhanced.find((entry) => entry.form === form) ?? {};
    const callback = (await submit?.({})) as (input: unknown) => Promise<void>;
    await callback({ result: { type: 'failure', status: 403, data: { type: 'error', error: 'x' } } });
    flushSync();
    expect(byTestId(target, 'admin-pending-tasks-status')?.textContent?.trim()).toBe(
      'adminApp.pendingTasks.result.forbidden'
    );
    expect(byTestId(target, 'admin-pending-tasks-result')).toBeNull();
    expect(byTestId(target, 'admin-pending-tasks-bulk-count')?.textContent?.trim()).toBe(
      'adminApp.pendingTasks.bulk.selected{"count":3}'
    );
  });

  it('posts nothing for a second action while one is being sent, and reports the first', async () => {
    const target = render(true);
    const form = target.querySelector<HTMLFormElement>('form[method="POST"]');
    if (!form) throw new Error('No apply form');
    const posts: Array<string> = [];
    form.requestSubmit = () => {
      posts.push((form.querySelector('input[name="actions"]') as HTMLInputElement).value);
    };
    const [, provisional, unconfirmed] = [
      ...target.querySelectorAll<HTMLElement>('[data-testid="admin-pending-tasks-row"]')
    ];
    for (const row of [unconfirmed, provisional]) {
      row.querySelector<HTMLElement>('[data-testid="admin-pending-tasks-row-confirm"]')?.click();
      flushSync();
      await tick();
      row.querySelector<HTMLElement>('[data-testid="admin-pending-tasks-row-confirm-confirm"]')?.click();
      flushSync();
    }
    await tick();
    await tick();
    expect(posts.map((post) => JSON.parse(post))).toEqual([
      [{ action: 'confirm', id: 'u1', version: UNCONFIRMED.version }]
    ]);

    const { submit } = mocks.enhanced.find((entry) => entry.form === form) ?? {};
    const callback = (await submit?.({})) as (input: unknown) => Promise<void>;
    await callback({
      result: {
        type: 'success',
        status: 200,
        data: { type: 'done', results: [{ index: 0, outcome: 'done' }], noticeFailed: false }
      }
    });
    flushSync();
    await tick();
    expect(byTestId(target, 'admin-pending-tasks-result')?.textContent).toContain('Carl C');
  });

  it('posts the action of a single row through the apply form and reports that row', async () => {
    const target = render(true);
    const form = target.querySelector<HTMLFormElement>('form[method="POST"]');
    if (!form) throw new Error('No apply form');
    const posted = new Promise<string>((resolve) => {
      form.requestSubmit = () => resolve((form.querySelector('input[name="actions"]') as HTMLInputElement).value);
    });
    const unconfirmed = [...target.querySelectorAll<HTMLElement>('[data-testid="admin-pending-tasks-row"]')][2];
    unconfirmed.querySelector<HTMLElement>('[data-testid="admin-pending-tasks-row-confirm"]')?.click();
    flushSync();
    await tick();
    unconfirmed.querySelector<HTMLElement>('[data-testid="admin-pending-tasks-row-confirm-confirm"]')?.click();
    flushSync();
    expect(JSON.parse(await posted)).toEqual([{ action: 'confirm', id: 'u1', version: UNCONFIRMED.version }]);

    const { submit } = mocks.enhanced.find((entry) => entry.form === form) ?? {};
    const callback = (await submit?.({})) as (input: unknown) => Promise<void>;
    await callback({
      result: {
        type: 'success',
        status: 200,
        data: { type: 'done', results: [{ index: 0, outcome: 'changed' }], noticeFailed: false }
      }
    });
    flushSync();
    await tick();
    const report = byTestId(target, 'admin-pending-tasks-result');
    expect(report?.textContent).toContain('Carl C');
    expect(report?.textContent).toContain('adminApp.pendingTasks.outcomes.changed');
    expect(mocks.refreshAll).toHaveBeenCalledTimes(1);
  });

  it('removes the report on Dismiss message and moves focus to the queue', async () => {
    const target = render(true);
    const form = target.querySelector<HTMLFormElement>('form[method="POST"]');
    if (!form) throw new Error('No apply form');
    form.requestSubmit = () => undefined;
    const unconfirmed = [...target.querySelectorAll<HTMLElement>('[data-testid="admin-pending-tasks-row"]')][2];
    unconfirmed.querySelector<HTMLElement>('[data-testid="admin-pending-tasks-row-confirm"]')?.click();
    flushSync();
    await tick();
    unconfirmed.querySelector<HTMLElement>('[data-testid="admin-pending-tasks-row-confirm-confirm"]')?.click();
    flushSync();
    await tick();

    const { submit } = mocks.enhanced.find((entry) => entry.form === form) ?? {};
    const callback = (await submit?.({})) as (input: unknown) => Promise<void>;
    await callback({
      result: {
        type: 'success',
        status: 200,
        data: { type: 'done', results: [{ index: 0, outcome: 'done' }], noticeFailed: false }
      }
    });
    flushSync();
    await tick();
    expect(byTestId(target, 'admin-pending-tasks-result')).not.toBeNull();

    byTestId(target, 'admin-pending-tasks-result-dismiss')!.click();
    flushSync();
    await tick();
    expect(byTestId(target, 'admin-pending-tasks-result')).toBeNull();
    expect(document.activeElement).toBe(byTestId(target, 'admin-pending-tasks-scroll-region'));
  });

  it('offers the actions of a row only to a user with the right its kind asks', () => {
    const rows = [provisionalRow('p1'), nameChangeRow('r1')];
    const namesOnly = render({ nominations: false, names: true }, rows);
    expect(byTestId(namesOnly, 'admin-pending-tasks-read-only')).toBeNull();
    const [provisional, nameChange] = [
      ...namesOnly.querySelectorAll<HTMLElement>('[data-testid="admin-pending-tasks-row"]')
    ];
    expect(provisional.querySelector('[data-testid="admin-pending-tasks-row-confirm"]')).toBeNull();
    expect(nameChange.querySelector('[data-testid="admin-pending-tasks-row-approve"]')).not.toBeNull();

    const nominationsOnly = render({ nominations: true, names: false }, rows);
    const [provisionalRowElement, nameChangeElement] = [
      ...nominationsOnly.querySelectorAll<HTMLElement>('[data-testid="admin-pending-tasks-row"]')
    ];
    expect(provisionalRowElement.querySelector('[data-testid="admin-pending-tasks-row-confirm"]')).not.toBeNull();
    expect(nameChangeElement.querySelector('[data-testid="admin-pending-tasks-row-approve"]')).toBeNull();
  });

  it('offers a checkbox only on the rows the user may resolve in a queue not narrowed to a kind', () => {
    const rows = [groupRow('g1'), provisionalRow('p1'), nameChangeRow('r1')];
    const namesOnly = render({ nominations: false, names: true }, rows);
    const [group, provisional, nameChange] = [
      ...namesOnly.querySelectorAll<HTMLElement>('[data-testid="admin-pending-tasks-row"]')
    ];
    expect(group.querySelector('input[type="checkbox"]')).toBeNull();
    expect(provisional.querySelector('input[type="checkbox"]')).toBeNull();
    expect(nameChange.querySelector('input[type="checkbox"]')).not.toBeNull();
    expect(namesOnly.querySelector<HTMLInputElement>('thead input[type="checkbox"]')?.disabled).toBe(false);
  });

  it('shows a view narrowed to a kind the user may not resolve read-only, with no checkbox and no bar', () => {
    const namesOnly = { nominations: false, names: true };
    const parties = render(namesOnly, [groupRow('g1')], 'requested-party');
    expect(byTestId(parties, 'admin-pending-tasks-read-only')).not.toBeNull();
    expect(parties.querySelectorAll('input[type="checkbox"]').length).toBe(0);
    expect(byTestId(parties, 'admin-pending-tasks-bulk')).toBeNull();

    const names = render(namesOnly, [nameChangeRow('r1')], 'name-change');
    expect(byTestId(names, 'admin-pending-tasks-read-only')).toBeNull();
    expect(names.querySelectorAll('input[type="checkbox"]').length).toBeGreaterThan(0);
  });

  it.each([
    ['saved', { type: 'success', status: 200, data: { type: 'saved', version: 'v2' } }],
    ['storage-full', { type: 'failure', status: 422, data: { type: 'error', reason: 'storage-full' } }],
    ['failed', { type: 'failure', status: 409, data: { type: 'error' } }],
    ['failed', null]
  ])("answers the upload of a created party's logo with %s for %j", async (outcome, answer) => {
    render(true);
    mocks.postAction.mockResolvedValueOnce(answer);
    const image = new File(['x'], 'logo.png', { type: 'image/png' });
    await expect(mocks.uploadImage?.('org-1', 'v1', image)).resolves.toBe(outcome);
    expect(mocks.postAction).toHaveBeenLastCalledWith('uploadPartyImage', {
      id: 'org-1',
      expectedVersion: 'v1',
      image
    });
  });

  it('says when an unconfirmed party is itself not confirmed, with a link to its page', () => {
    const target = render(true, [provisionalRow('p1'), provisionalRow('p2', false, true)]);
    const notes = [...target.querySelectorAll<HTMLElement>('[data-testid="admin-pending-tasks-party-unconfirmed"]')];
    expect(notes).toHaveLength(1);
    expect(notes[0].textContent).toContain('adminApp.pendingTasks.unconfirmed.entityUnconfirmed');
    const link = notes[0].querySelector('a');
    expect(link?.getAttribute('href')).toBe('/admin/contestants/x');
    expect(link?.textContent).toBe('adminApp.pendingTasks.provisional.openParty');
  });
});

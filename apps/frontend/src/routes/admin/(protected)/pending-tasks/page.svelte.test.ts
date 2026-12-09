/**
 * The pending-tasks page's write side, mounted for real: the selection, the bulk bar and the row actions only for a user who may resolve, an applied plan's report, focus and reload, and a single row's action posted through the same form.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { groupRow, placeholderRow, unconfirmedRow } from '#lib/admin/pendingTasks/testRows.testUtils.ts';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import type { PendingTasksPage } from '@openvaa/app-shared';
import type { Component } from 'svelte';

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
  invalidateAll: vi.fn(async () => undefined),
  applyAction: vi.fn(),
  /** The enhance callback of the last enhanced form, and the form. */
  enhanced: [] as Array<{ form: HTMLFormElement; submit: (input: unknown) => unknown }>
}));

vi.mock('#lib/contexts/admin/index.ts', () => ({ getAdminContext: () => context }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t }) }));
vi.mock('#layouts/main/index.ts', () => ({
  MainContent: (anchor: unknown, props: { children?: (anchor: unknown) => void }) => props.children?.(anchor)
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(), invalidateAll: mocks.invalidateAll }));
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
  mocks.invalidateAll.mockClear();
});

const PLACEHOLDER = placeholderRow('p1');
const UNCONFIRMED = unconfirmedRow('u1');
const ROWS = [groupRow('g1'), PLACEHOLDER, UNCONFIRMED];

function render(mayResolve: boolean): HTMLElement {
  const queuePage: PendingTasksPage = {
    rows: ROWS,
    total: ROWS.length,
    may_resolve: mayResolve,
    default_locale: 'en',
    elections: []
  };
  const target = document.body.appendChild(document.createElement('div'));
  const mounted = mount(Page as Component<never>, {
    target,
    props: { data: { query: { page: 1 }, page: queuePage, mayResolve, parents: null, error: false } } as never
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
      'adminApp.pendingTasks.select.row{"subject":"Placeholder Party"}'
    );
    expect(byTestId(target, 'admin-pending-tasks-bulk')).not.toBeNull();
  });

  it('posts the confirmed plan, then reports each row with focus on the report, clears the selection and reloads', async () => {
    const target = render(true);
    const box = [...target.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].find(
      (element) =>
        element.getAttribute('aria-label') === 'adminApp.pendingTasks.select.row{"subject":"Placeholder Party"}'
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
    expect(JSON.parse(await posted)).toEqual([{ action: 'confirm', id: 'p1', version: PLACEHOLDER.version }]);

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
    expect(report?.textContent).toContain('Placeholder Party');
    expect(report?.textContent).toContain('adminApp.pendingTasks.outcomes.done');
    expect(byTestId(target, 'admin-pending-tasks-result-notice-failed')).not.toBeNull();
    expect(document.activeElement).toBe(byTestId(target, 'admin-pending-tasks-result-heading'));
    expect(mocks.invalidateAll).toHaveBeenCalledTimes(1);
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
    const [, placeholder, unconfirmed] = [
      ...target.querySelectorAll<HTMLElement>('[data-testid="admin-pending-tasks-row"]')
    ];
    for (const row of [unconfirmed, placeholder]) {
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
    expect(mocks.invalidateAll).toHaveBeenCalledTimes(1);
  });
});

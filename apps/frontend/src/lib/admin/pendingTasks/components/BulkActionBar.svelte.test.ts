/**
 * `BulkActionBar.svelte` and `ActionResultReport.svelte`, mounted for real against a fake context whose `t` returns its key with its parameters.
 *
 * Assertions are on the DOM and on what the bar hands to its caller.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { groupRow, nameChangeRow, provisionalRow, unconfirmedRow, V1 } from '../testRows.testUtils';
import type { PendingTask } from '@openvaa/app-shared';
import type { Component } from 'svelte';
import type { BulkPlan } from '../bulkPlan';
import type { ResolveRights } from '../resolveRights';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t,
    get locale() {
      return 'en';
    }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t })
}));

const { ActionResultReport, BulkActionBar } = await import('./index');

let restoreDialogs: () => void;
let teardown: Array<() => void> = [];

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});

afterAll(() => restoreDialogs());

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

function render(component: unknown, props: Record<string, unknown>): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const mounted = mount(component as Component<never>, { target, props: props as never });
  flushSync();
  teardown.push(() => {
    unmount(mounted);
    target.remove();
  });
  return target;
}

function one(root: ParentNode, testId: string): HTMLElement {
  const element = root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  if (!element) throw new Error(`No element has the test id ${testId}`);
  return element;
}

function textOf(element: Element | null | undefined): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

async function press(root: ParentNode, testId: string): Promise<void> {
  one(root, testId).click();
  flushSync();
  await tick();
}

const BAR = 'admin-pending-tasks-bulk';
const ALL_RIGHTS: ResolveRights = { nominations: true, names: true };

function renderBar(rows: Array<PendingTask>, selectedIds: Array<string>, mayResolve: ResolveRights = ALL_RIGHTS) {
  const onApply = vi.fn<(plan: BulkPlan) => void>();
  const target = render(BulkActionBar, { rows, selected: new Set(selectedIds), mayResolve, onApply });
  return { target, onApply };
}

describe('BulkActionBar', () => {
  it('names the selection count in a polite live region', () => {
    const rows = [groupRow('g1'), provisionalRow('p1'), unconfirmedRow('u1')];
    const { target } = renderBar(rows, ['g1', 'u1', 'not-on-this-page']);
    const count = one(target, `${BAR}-count`);
    expect(count.getAttribute('aria-live')).toBe('polite');
    expect(textOf(count)).toBe('adminApp.pendingTasks.bulk.selected{"count":2}');
  });

  it('states how many selected rows Accept and Reject apply to, and disables an action that applies to none', () => {
    const rows = [groupRow('g1', { accept_effect: { type: 'ambiguous' } }), unconfirmedRow('u1')];
    const { target } = renderBar(rows, ['g1', 'u1']);
    const accept = one(target, `${BAR}-accept`);
    const reject = one(target, `${BAR}-reject`);
    expect(textOf(accept)).toBe('adminApp.pendingTasks.bulk.accept{"count":1}');
    expect(textOf(reject)).toBe('adminApp.pendingTasks.bulk.reject{"count":1}');
    expect(accept.hasAttribute('disabled')).toBe(false);

    const onlyUnconfirmed = renderBar([unconfirmedRow('u2')], ['u2']).target;
    expect(one(onlyUnconfirmed, `${BAR}-reject`).hasAttribute('disabled')).toBe(true);
    const nothing = renderBar([unconfirmedRow('u3')], []).target;
    expect(one(nothing, `${BAR}-accept`).hasAttribute('disabled')).toBe(true);
  });

  it('asks before Accept, stating what it will do and which rows it leaves out, then hands over the plan', async () => {
    const rows = [
      groupRow('g1', { accept_effect: { type: 'link', entity_id: 'p', name: { en: 'Party' } } }),
      groupRow('g2'),
      groupRow('g3', { accept_effect: { type: 'ambiguous' } }),
      provisionalRow('p1'),
      nameChangeRow('r1')
    ];
    const { target, onApply } = renderBar(rows, ['g1', 'g2', 'g3', 'p1', 'r1']);
    await press(target, `${BAR}-accept`);

    const dialog = one(target, `${BAR}-dialog`);
    expect(dialog.hasAttribute('open')).toBe(true);
    const counts = textOf(one(dialog, `${BAR}-counts`));
    expect(counts).toContain('adminApp.pendingTasks.bulk.counts.link{"count":1}');
    expect(counts).toContain('adminApp.pendingTasks.bulk.counts.create{"count":1}');
    expect(counts).toContain('adminApp.pendingTasks.bulk.counts.confirm{"count":1}');
    expect(counts).toContain('adminApp.pendingTasks.bulk.counts.approve{"count":1}');
    expect(counts).not.toContain('counts.reject');
    expect(textOf(one(dialog, `${BAR}-skipped`))).toContain('Uusi Puolue · Election');
    expect(textOf(one(dialog, `${BAR}-skipped`))).toContain('adminApp.pendingTasks.bulk.skipped.needsChoice');
    expect(dialog.querySelector(`[data-testid="${BAR}-reason"]`)).toBeNull();

    await press(target, `${BAR}-confirm`);
    expect(onApply).toHaveBeenCalledTimes(1);
    const plan = onApply.mock.calls[0][0];
    expect(plan.rowIdOfAction).toEqual(['g1', 'g2', 'p1', 'r1']);
    expect(plan.actions.map(({ action }) => action)).toEqual(['accept', 'accept', 'confirm', 'approve-name']);
    expect(plan.skipped).toEqual([{ rowId: 'g3', why: 'needs-choice' }]);
  });

  it('asks for one optional reason before Reject and sends it with every row, never a plain reject for a parent-required row', async () => {
    const rows = [groupRow('g1'), groupRow('g2', { parent_required: true }), provisionalRow('p1'), nameChangeRow('r1')];
    const { target, onApply } = renderBar(rows, ['g1', 'g2', 'p1', 'r1']);
    await press(target, `${BAR}-reject`);

    const dialog = one(target, `${BAR}-dialog`);
    const counts = textOf(one(dialog, `${BAR}-counts`));
    expect(counts).toContain('adminApp.pendingTasks.bulk.counts.reject{"count":2}');
    expect(counts).toContain('adminApp.pendingTasks.bulk.counts.delete{"count":1}');
    expect(textOf(one(dialog, `${BAR}-skipped`))).toContain('adminApp.pendingTasks.bulk.skipped.parentRequired');

    const reason = one(dialog, `${BAR}-reason`) as HTMLTextAreaElement;
    expect(reason.maxLength).toBe(1000);
    expect(reason.required).toBe(false);
    const label = dialog.querySelector(`label[for="${reason.id}"]`);
    expect(textOf(label)).toBe('adminApp.pendingTasks.bulk.reason');
    reason.value = 'Not a party';
    reason.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();

    await press(target, `${BAR}-confirm`);
    const plan = onApply.mock.calls[0][0];
    expect(plan.rowIdOfAction).toEqual(['g1', 'p1', 'r1']);
    expect(plan.actions).toEqual([
      expect.objectContaining({ action: 'reject', reason: 'Not a party' }),
      { action: 'delete', id: 'p1', version: V1, reason: 'Not a party' },
      expect.objectContaining({ action: 'reject-name', reason: 'Not a party' })
    ]);
  });

  it('leaves out a selected row of a kind the user may not resolve', async () => {
    const rows = [provisionalRow('p1'), nameChangeRow('r1')];
    const namesOnly = renderBar(rows, ['p1', 'r1'], { nominations: false, names: true });
    expect(textOf(one(namesOnly.target, `${BAR}-count`))).toBe('adminApp.pendingTasks.bulk.selected{"count":1}');
    await press(namesOnly.target, `${BAR}-accept`);
    await press(namesOnly.target, `${BAR}-confirm`);
    expect(namesOnly.onApply.mock.calls[0][0].rowIdOfAction).toEqual(['r1']);

    const nominationsOnly = renderBar(rows, ['p1', 'r1'], { nominations: true, names: false });
    await press(nominationsOnly.target, `${BAR}-accept`);
    await press(nominationsOnly.target, `${BAR}-confirm`);
    expect(nominationsOnly.onApply.mock.calls[0][0].rowIdOfAction).toEqual(['p1']);
  });

  it('sends nothing when the confirmation is cancelled', async () => {
    const { target, onApply } = renderBar([provisionalRow('p1')], ['p1']);
    await press(target, `${BAR}-accept`);
    await press(target, `${BAR}-cancel`);
    expect(onApply).not.toHaveBeenCalled();
  });
});

const REPORT = 'admin-pending-tasks-result';

describe('ActionResultReport', () => {
  const rows = [groupRow('g1'), provisionalRow('p1'), nameChangeRow('r1'), unconfirmedRow('u1')];

  it('lists each affected row with its outcome, and the rows left out with why', () => {
    const target = render(ActionResultReport, {
      results: [
        { index: 0, outcome: 'done' },
        { index: 1, outcome: 'parent-required' },
        { index: 2, outcome: 'changed' }
      ],
      rowIdOfAction: ['g1', 'p1', 'r1'],
      skipped: [{ rowId: 'u1', why: 'not-applicable' }],
      rows,
      noticeFailed: false
    });
    const lines = [...target.querySelectorAll(`[data-testid="${REPORT}-row"]`)].map(textOf);
    expect(lines).toEqual([
      'Uusi Puolue · Election adminApp.pendingTasks.outcomes.done',
      'Provisional Party adminApp.pendingTasks.outcomes.parentRequired',
      'Old Name adminApp.pendingTasks.outcomes.changed',
      'Carl C adminApp.pendingTasks.bulk.skipped.notApplicable'
    ]);
    expect(target.querySelector(`[data-testid="${REPORT}-notice-failed"]`)).toBeNull();
  });

  it('moves focus to its heading', async () => {
    const target = render(ActionResultReport, {
      results: [{ index: 0, outcome: 'done' }],
      rowIdOfAction: ['p1'],
      rows,
      noticeFailed: false
    });
    await tick();
    const heading = one(target, `${REPORT}-heading`);
    expect(document.activeElement).toBe(heading);
    expect(heading.getAttribute('tabindex')).toBe('-1');
    expect(one(target, REPORT).getAttribute('aria-labelledby')).toBe(heading.id);
  });

  it('says when the mail to the contestants failed', () => {
    const target = render(ActionResultReport, {
      results: [{ index: 0, outcome: 'done' }],
      rowIdOfAction: ['r1'],
      rows,
      noticeFailed: true
    });
    expect(textOf(one(target, `${REPORT}-notice-failed`))).toBe('adminApp.pendingTasks.result.noticeFailed');
  });

  it('names a row it no longer has by the no-name text, and an unknown outcome as a failure', () => {
    const target = render(ActionResultReport, {
      results: [{ index: 0, outcome: 'bogus' }],
      rowIdOfAction: ['gone'],
      rows,
      noticeFailed: false
    });
    expect(textOf(one(target, `${REPORT}-row`))).toBe(
      'adminApp.pendingTasks.noName adminApp.pendingTasks.outcomes.failed'
    );
  });
});

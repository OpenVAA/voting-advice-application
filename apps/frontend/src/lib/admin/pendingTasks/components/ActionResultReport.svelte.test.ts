/**
 * `ActionResultReport.svelte`, mounted for real against a fake context whose `t` returns its key with its parameters.
 *
 * Assertions are on the DOM and on where focus lands.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { groupRow, nameChangeRow, provisionalRow, unconfirmedRow } from '../testRows.testUtils';
import type { Component } from 'svelte';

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

vi.mock('#lib/i18n/wrapper.ts', () => ({ t }));

const { ActionResultReport } = await import('./index');

let teardown: Array<() => void> = [];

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
      'adminApp.pendingTasks.subject.group{"name":"Uusi Puolue","election":"Election"} adminApp.pendingTasks.outcomes.done',
      'Provisional Party adminApp.pendingTasks.outcomes.parentRequired.party',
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

  describe('dismissal', () => {
    const props = { results: [{ index: 0, outcome: 'done' }], rowIdOfAction: ['r1'], rows, noticeFailed: false };

    it('has no Dismiss message without onDismiss', () => {
      const target = render(ActionResultReport, props);
      expect(target.querySelector(`[data-testid="${REPORT}-dismiss"]`)).toBeNull();
    });

    it('ends its heading row with a plain Dismiss message button that calls onDismiss', () => {
      const onDismiss = vi.fn();
      const target = render(ActionResultReport, { ...props, onDismiss });
      const button = one(target, `${REPORT}-dismiss`);
      expect(button.tagName).toBe('BUTTON');
      expect(button.getAttribute('type')).toBe('button');
      expect(button.getAttribute('aria-label')).toBe('adminApp.components.statusBanner.dismiss');
      expect(button.parentElement?.contains(one(target, `${REPORT}-heading`))).toBe(true);
      button.click();
      flushSync();
      expect(onDismiss).toHaveBeenCalledTimes(1);
    });
  });
});

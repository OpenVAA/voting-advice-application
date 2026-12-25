/**
 * `RowActions.svelte`, mounted for real against a fake context whose `t` returns its key with its parameters: the controls of each kind of row, the action each sends, the delete a parent-required provisional party is not offered, and nothing for a user who may not resolve.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { groupRow, nameChangeRow, provisionalRow, unconfirmedRow, V1, V2 } from '../testRows.testUtils';
import type { NominationAction, NominationActionResult, PendingTask } from '@openvaa/app-shared';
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

const { RowActions } = await import('./index');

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

const ID = 'admin-pending-tasks-row';
const PARENTS = {
  organization: [
    { id: 'o-1', name: { en: 'Provisional Party' } },
    { id: 'o-2', name: { en: 'Green Party' } }
  ],
  alliance: []
};

function one(root: ParentNode, testId: string): HTMLElement {
  const element = root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  if (!element) throw new Error(`No element has the test id ${testId}`);
  return element;
}

function has(root: ParentNode, testId: string): boolean {
  return root.querySelector(`[data-testid="${testId}"]`) !== null;
}

async function press(root: ParentNode, testId: string): Promise<void> {
  one(root, testId).click();
  for (let i = 0; i < 3; i++) {
    flushSync();
    await tick();
  }
}

function type(root: ParentNode, testId: string, value: string): void {
  const field = one(root, testId) as HTMLTextAreaElement;
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}

function renderActions(row: PendingTask, mayResolve = true) {
  const onSubmit = vi.fn<(action: NominationAction) => Promise<NominationActionResult | undefined>>(async () => ({
    index: 0,
    outcome: 'done'
  }));
  const onResolve = vi.fn();
  const target = document.body.appendChild(document.createElement('div'));
  const instance = mount(RowActions as Component<never>, {
    target,
    props: { row, parents: PARENTS, mayResolve, onSubmit, onResolve } as never
  });
  flushSync();
  teardown.push(() => {
    unmount(instance);
    target.remove();
  });
  return { target, onSubmit, onResolve };
}

describe('RowActions', () => {
  it('renders nothing for a user who may not resolve', () => {
    for (const row of [groupRow('g1'), provisionalRow('p1'), unconfirmedRow('u1'), nameChangeRow('r1')]) {
      const { target } = renderActions(row, false);
      expect(target.querySelector('button')).toBeNull();
    }
  });

  it('opens the resolve dialog for a requested-parent group', async () => {
    const row = groupRow('g1');
    const { target, onResolve, onSubmit } = renderActions(row);
    await press(target, `${ID}-resolve`);
    expect(onResolve).toHaveBeenCalledWith(row);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('confirms a provisional party after asking', async () => {
    const { target, onSubmit } = renderActions(provisionalRow('p1'));
    await press(target, `${ID}-confirm`);
    expect(onSubmit).not.toHaveBeenCalled();
    await press(target, `${ID}-confirm-confirm`);
    expect(onSubmit).toHaveBeenCalledWith({ action: 'confirm', id: 'p1', version: V1 });
  });

  it('merges a provisional party into the party chosen from the others', async () => {
    const { target, onSubmit } = renderActions(provisionalRow('p1'));
    await press(target, `${ID}-merge`);
    const select = one(target, `${ID}-merge-parent`) as HTMLSelectElement;
    expect([...select.options].map((option) => option.value)).toEqual(['', 'o-2']);
    const confirm = one(target, `${ID}-merge-confirm`) as HTMLButtonElement;
    expect(confirm.getAttribute('aria-disabled')).toBe('true');
    expect(confirm.getAttribute('aria-describedby')).toBe(one(target, `${ID}-merge-reason`).id);
    confirm.click();
    flushSync();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(select);
    select.value = 'o-2';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    await press(target, `${ID}-merge-confirm`);
    expect(onSubmit).toHaveBeenCalledWith({ action: 'merge', id: 'p1', version: V1, parent_entity_id: 'o-2' });
  });

  it('deletes a provisional party with the trimmed reason after asking', async () => {
    const { target, onSubmit } = renderActions(provisionalRow('p1'));
    await press(target, `${ID}-delete`);
    type(target, `${ID}-delete-reason`, ' Duplicate ');
    await press(target, `${ID}-delete-confirm`);
    expect(onSubmit).toHaveBeenCalledWith({ action: 'delete', id: 'p1', version: V1, reason: 'Duplicate' });
  });

  it('offers no delete for a provisional party a child needs as its parent, but merge still', () => {
    const { target } = renderActions(provisionalRow('p1', true));
    expect(has(target, `${ID}-delete`)).toBe(false);
    expect(has(target, `${ID}-merge`)).toBe(true);
    expect(has(target, `${ID}-confirm`)).toBe(true);
  });

  it('confirms an unconfirmed nomination, saying when voters see it', async () => {
    const { target, onSubmit } = renderActions(unconfirmedRow('u1'));
    expect(has(target, `${ID}-merge`)).toBe(false);
    expect(has(target, `${ID}-delete`)).toBe(false);
    await press(target, `${ID}-confirm`);
    expect(one(target, `${ID}-confirm-prompt`).textContent).toContain(
      'adminApp.pendingTasks.row.confirmNominationBody'
    );
    await press(target, `${ID}-confirm-confirm`);
    expect(onSubmit).toHaveBeenCalledWith({ action: 'confirm', id: 'u1', version: V2 });
  });

  it('confirms what a nomination is under with it, and says so', async () => {
    const { target, onSubmit } = renderActions({ ...unconfirmedRow('u1'), parent_confirmed: false });
    await press(target, `${ID}-confirm`);
    expect(has(target, `${ID}-also-confirms`)).toBe(true);
    await press(target, `${ID}-confirm-confirm`);
    expect(onSubmit).toHaveBeenCalledWith({ action: 'confirm', id: 'u1', version: V2, with_parents: true });
  });

  it('approves a name change showing the current and requested names', async () => {
    const { target, onSubmit } = renderActions(nameChangeRow('r1'));
    await press(target, `${ID}-approve`);
    const prompt = one(target, `${ID}-approve-prompt`).textContent ?? '';
    expect(prompt).toContain('Old Name');
    expect(prompt).toContain('New Name');
    await press(target, `${ID}-approve-confirm`);
    expect(onSubmit).toHaveBeenCalledWith({
      action: 'approve-name',
      request_id: 'r1',
      request_version: V1,
      entity_version: V2
    });
  });

  it('rejects a name change with an optional reason', async () => {
    const { target, onSubmit } = renderActions(nameChangeRow('r1'));
    await press(target, `${ID}-reject-name`);
    await press(target, `${ID}-reject-name-confirm`);
    expect(onSubmit).toHaveBeenCalledWith({ action: 'reject-name', request_id: 'r1', request_version: V1 });
  });
});

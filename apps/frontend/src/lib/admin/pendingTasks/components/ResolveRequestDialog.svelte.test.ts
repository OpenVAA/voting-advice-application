/**
 * `ResolveRequestDialog.svelte`, mounted for real against a fake context whose `t` returns its key with its parameters: member deselection, the link to a chosen party, the one reason that describes Link, Create and Reject while the checked members block them, the reject a parent-required group is not offered, and the create dialog it opens with the requested name under the default locale.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { groupRow, V1, V2 } from '../testRows.testUtils';
import type { NominationAction, NominationActionResult } from '@openvaa/app-shared';
import type { Component } from 'svelte';
import type { RequestGroupRow } from './ResolveRequestDialog.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

/** The default locale of the project under test, which is not the UI locale. */
const DEFAULT_LOCALE = 'sv';

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t,
    get locale() {
      return 'en';
    }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    t,
    locale: 'en',
    locales: ['en', 'fi', 'sv'],
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

vi.mock('#lib/i18n/index.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getDefaultLocale: () => DEFAULT_LOCALE
}));

const { ResolveRequestDialog } = await import('./index');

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

const ID = 'admin-pending-tasks-resolve';
const PARTIES = [
  { id: 'p1', name: { en: 'Green Party' } },
  { id: 'p2', name: { en: 'Blue Party' } }
];

function one(root: ParentNode, testId: string): HTMLElement {
  const element = root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  if (!element) throw new Error(`No element has the test id ${testId}`);
  return element;
}

async function settle(): Promise<void> {
  flushSync();
  await tick();
  flushSync();
}

function renderDialog(row: RequestGroupRow, parentsAvailable = true) {
  const onSubmit = vi.fn<(action: NominationAction) => Promise<NominationActionResult | undefined>>(async () => ({
    index: 0,
    outcome: 'done'
  }));
  const onUploadImage = vi.fn(async () => 'saved' as const);
  const onCreated = vi.fn();
  const target = document.body.appendChild(document.createElement('div'));
  const instance = mount(ResolveRequestDialog as Component<never, { open: (row: RequestGroupRow) => void }>, {
    target,
    props: {
      parents: parentsAvailable ? { organization: PARTIES, alliance: [] } : null,
      defaultLocale: DEFAULT_LOCALE,
      onSubmit,
      onUploadImage,
      partyHref: (id: string) => `/admin/contestants/organization/${id}`,
      onCreated
    } as never
  });
  flushSync();
  instance.open(row);
  flushSync();
  teardown.push(() => {
    unmount(instance);
    target.remove();
  });
  return { target, onSubmit, onCreated };
}

function memberBoxes(target: ParentNode): Array<HTMLInputElement> {
  return [...target.querySelectorAll<HTMLInputElement>(`[data-testid="${ID}-member"] input[type="checkbox"]`)];
}

function chooseParent(target: ParentNode, id: string): void {
  const select = one(target, `${ID}-parent`) as HTMLSelectElement;
  select.value = id;
  select.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
}

describe('ResolveRequestDialog', () => {
  it('lists every member checked, labelled by contestant and constituency', () => {
    const { target } = renderDialog(groupRow('g1'));
    const boxes = memberBoxes(target);
    expect(boxes.length).toBe(2);
    expect(boxes.every((box) => box.checked)).toBe(true);
    const labels = [...target.querySelectorAll(`[data-testid="${ID}-member"]`)].map((label) =>
      label.textContent?.replace(/\s+/g, ' ').trim()
    );
    expect(labels).toEqual(['Anna A Helsinki', 'Bertil B Helsinki']);
  });

  it('links only the members left checked to the chosen party', async () => {
    const { target, onSubmit } = renderDialog(groupRow('g1'));
    memberBoxes(target)[1].click();
    flushSync();
    expect(one(target, `${ID}-link`).getAttribute('aria-disabled')).toBe('true');
    expect(one(target, `${ID}-link`).getAttribute('aria-describedby')).toBe(one(target, `${ID}-link-reason`).id);
    chooseParent(target, 'p2');
    expect(one(target, `${ID}-link`).hasAttribute('aria-disabled')).toBe(false);
    one(target, `${ID}-link`).click();
    await settle();
    expect(onSubmit).toHaveBeenCalledWith({
      action: 'link',
      members: [{ id: 'g1-n1', version: V1 }],
      parent_entity_id: 'p2'
    });
  });

  // Renders 1001 checkbox rows, which takes seconds on a loaded host: hence the longer timeout.
  it('checks at most one action’s members of a larger group, says so, and sends no more than that', async () => {
    const members = Array.from({ length: 1001 }, (_, i) => ({
      ...groupRow('big').members[0],
      nomination_id: `big-n${i}`,
      entity_id: `c-${i}`
    }));
    const { target, onSubmit } = renderDialog(groupRow('big', { members }));
    const boxes = memberBoxes(target);
    expect(boxes.filter((box) => box.checked).length).toBe(1000);
    expect(boxes[1000].checked).toBe(false);
    expect(one(target, `${ID}-limit`).textContent?.trim()).toBe('adminApp.pendingTasks.resolve.limit{"max":1000}');

    chooseParent(target, 'p1');
    boxes[1000].click();
    flushSync();
    const reason = one(target, `${ID}-blocked-reason`);
    expect(reason.textContent?.trim()).toBe('adminApp.pendingTasks.resolve.limit{"max":1000}');
    expect(target.querySelector(`[data-testid="${ID}-limit"]`)).toBeNull();
    for (const part of ['link', 'create', 'reject']) {
      expect(one(target, `${ID}-${part}`).getAttribute('aria-disabled')).toBe('true');
      expect(one(target, `${ID}-${part}`).getAttribute('aria-describedby')).toBe(reason.id);
    }

    boxes[1000].click();
    flushSync();
    one(target, `${ID}-link`).click();
    await settle();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    const sent = onSubmit.mock.calls[0][0];
    expect(sent.action === 'link' && sent.members.length).toBe(1000);
  }, 30_000);

  it('says nothing of a limit for a group within it', () => {
    const { target } = renderDialog(groupRow('g1'));
    expect(target.querySelector(`[data-testid="${ID}-limit"]`)).toBeNull();
  });

  it('names the parties in the current locale', () => {
    const { target } = renderDialog(groupRow('g1'));
    const options = [...(one(target, `${ID}-parent`) as HTMLSelectElement).options].map((option) => option.text);
    expect(options).toContain('Green Party');
    expect(options).toContain('Blue Party');
  });

  it('keeps every submit in the Tab order, described by why, when no member is checked, and moves focus to the first checkbox on a press', async () => {
    const { target, onSubmit } = renderDialog(groupRow('g1'));
    chooseParent(target, 'p1');
    expect(target.querySelector(`[data-testid="${ID}-blocked-reason"]`)).toBeNull();
    for (const box of memberBoxes(target)) box.click();
    flushSync();
    const reason = one(target, `${ID}-blocked-reason`);
    expect(reason.textContent?.trim()).toBe('adminApp.pendingTasks.resolve.noneSelected');
    for (const part of ['link', 'create', 'reject']) {
      const button = one(target, `${ID}-${part}`) as HTMLButtonElement;
      expect(button.disabled).toBe(false);
      expect(button.getAttribute('aria-disabled')).toBe('true');
      expect(button.getAttribute('aria-describedby')).toBe(reason.id);
      (document.activeElement as HTMLElement | null)?.blur();
      button.click();
      await settle();
      expect(document.activeElement).toBe(memberBoxes(target)[0]);
    }
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('moves focus to the party list on a press of Link while no party is chosen', async () => {
    const { target } = renderDialog(groupRow('g1'));
    one(target, `${ID}-link`).click();
    await settle();
    expect(document.activeElement).toBe(one(target, `${ID}-parent`));
  });

  it('rejects the checked members with the trimmed reason', async () => {
    const { target, onSubmit } = renderDialog(groupRow('g1'));
    const reason = one(target, `${ID}-reason`) as HTMLTextAreaElement;
    reason.value = '  Not a registered party ';
    reason.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    one(target, `${ID}-reject`).click();
    await settle();
    expect(onSubmit).toHaveBeenCalledWith({
      action: 'reject',
      members: [
        { id: 'g1-n1', version: V1 },
        { id: 'g1-n2', version: V2 }
      ],
      reason: 'Not a registered party'
    });
  });

  it('offers no reject for a group the election requires a party for', () => {
    const { target } = renderDialog(groupRow('g1', { parent_required: true }));
    expect(target.querySelector(`[data-testid="${ID}-reject"]`)).toBeNull();
    expect(target.querySelector(`[data-testid="${ID}-reason"]`)).toBeNull();
    expect(target.querySelector(`[data-testid="${ID}-link"]`)).not.toBeNull();
  });

  it('says so when the parties could not be read, and offers no link', () => {
    const { target } = renderDialog(groupRow('g1'), false);
    expect(target.querySelector(`[data-testid="${ID}-parent"]`)).toBeNull();
    expect(one(target, `${ID}-no-parents`).textContent).toContain('adminApp.pendingTasks.resolve.parentsFailed');
  });

  it('opens the create dialog with the requested name under the default locale, creates for the checked members and says so once the dialog has closed', async () => {
    const { target, onSubmit, onCreated } = renderDialog(groupRow('g1'));
    memberBoxes(target)[0].click();
    flushSync();
    one(target, `${ID}-create`).click();
    await settle();
    const dialog = one(target, 'admin-create-party');
    expect(dialog.hasAttribute('open')).toBe(true);
    const nameField = one(dialog, 'admin-create-party-profile-name');
    const inputs = [...nameField.querySelectorAll<HTMLInputElement>('input')];
    expect(inputs.map((input) => input.value)).toContain('Uusi Puolue');
    const prefilled = inputs.find((input) => input.value === 'Uusi Puolue');
    expect(prefilled?.getAttribute('lang')).toBe(DEFAULT_LOCALE);

    one(dialog, 'admin-create-party-submit').click();
    await settle();
    expect(onSubmit).toHaveBeenCalledWith({
      action: 'create',
      members: [{ id: 'g1-n2', version: V2 }],
      entity: { name: { [DEFAULT_LOCALE]: 'Uusi Puolue' } }
    });
    expect(dialog.hasAttribute('open')).toBe(false);
    expect(onCreated).toHaveBeenCalledOnce();
  });
});

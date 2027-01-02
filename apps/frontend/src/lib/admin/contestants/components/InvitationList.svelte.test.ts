/**
 * `InvitationList.svelte`: the table of the invitations and the actions of each, a reissue that is posted only once its dialog is confirmed, and a registration code a reissue made stays shown, with a copy button, until it is dismissed.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { chooseAction, mockLayout, openActions, settle } from '#lib/admin/components/popup/popup.testUtils.ts';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import type { ContestantInvitationDetail } from '@openvaa/app-shared';
import type { CommandFormOptions } from '#lib/commands/index.ts';
import type { ContestantWrite } from '../contestantWrite.type';
import type { InvitationMode } from '../invitationModes';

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

const runCommand = vi.fn();
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({
    commands: fakeAdminCommands((name, payload) => runCommand(name, payload)),
    t,
    locale: 'en',
    track: vi.fn()
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t })
}));

vi.mock('$app/navigation', () => ({ refreshAll: vi.fn() }));

const { InvitationList } = await import('./index');

/** Sends each form's Command and leaves the outcome alone. */
function send<TSuccess, TFailure>(
  _write: ContestantWrite,
  run: CommandFormOptions<TSuccess, TFailure>['run']
): CommandFormOptions<TSuccess, TFailure> {
  return { run, submit: () => () => undefined };
}

const CONTESTANT = { type: 'candidate', id: '00000000-0000-4000-8000-0000000000c1' } as const;

function invitation(overrides: Partial<ContestantInvitationDetail> = {}): ContestantInvitationDetail {
  return {
    id: '00000000-0000-4000-8000-0000000000b1',
    kind: 'email',
    email: 'anna@example.org',
    state: 'open',
    created_at: '2026-11-30T10:00:00.000Z',
    expires_at: null,
    ...overrides
  };
}

let component: ReturnType<typeof mount> | undefined;
let target: HTMLElement;
let restoreDialogs: () => void;

beforeAll(() => {
  mockLayout();
  restoreDialogs = polyfillDialogs();
});

afterAll(() => restoreDialogs());

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
  runCommand.mockReset();
  vi.restoreAllMocks();
});

function render(
  invitations: Array<ContestantInvitationDetail>,
  issuedCode: string | null = null,
  modes: Array<InvitationMode> = ['email', 'code'],
  noLinkReason?: string
): HTMLElement {
  target = document.body.appendChild(document.createElement('div'));
  component = mount(InvitationList, {
    target,
    props: {
      contestant: CONTESTANT,
      invitations,
      issuedCode,
      modes,
      contestantName: 'Anna Aalto',
      inviteInputId: 'invite',
      issuedCodeInputId: 'issued-code',
      noLinkReason,
      send
    }
  });
  flushSync();
  return target;
}

function byTestId<TElement extends HTMLElement = HTMLElement>(target: HTMLElement, testId: string): TElement | null {
  return target.querySelector<TElement>(`[data-testid="${testId}"]`);
}

function press(target: HTMLElement, testId: string): void {
  byTestId<HTMLButtonElement>(target, testId)!.click();
  flushSync();
}

/** The menus of the rows, in order. */
function menus(target: HTMLElement): Array<HTMLElement> {
  return [...target.querySelectorAll<HTMLElement>('[data-testid="admin-contestant-invitation-actions"]')];
}

/** The test ids of the actions of the open menu. */
function actionIds(): Array<string | undefined> {
  return [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].map(({ dataset }) => dataset.testid);
}

describe('InvitationList', () => {
  it('lists the invitations in a table and says so when there are none', async () => {
    const list = render([invitation(), invitation({ id: 'code', kind: 'code', email: null, state: 'claimed' })]);
    const rows = [...list.querySelectorAll('[data-testid="admin-contestant-invitation"]')];
    const cells = rows.map((row) => [...row.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim()));
    expect(cells[0].slice(0, 3)).toEqual([
      'adminApp.contestants.invitation.kinds.email',
      'anna@example.org',
      'adminApp.contestants.invitation.states.open'
    ]);
    expect(cells[0][4]).toBe('adminApp.contestants.invitation.noExpiry');
    expect(cells[1][1]).toBe('');
    expect(menus(list)).toHaveLength(1);
    expect(menus(list)[0].getAttribute('aria-label')).toContain('anna@example.org');
    await expectNoAxeViolations(list);
    unmount(component!);
    list.remove();
    expect(byTestId(render([]), 'admin-contestant-no-invitations')).not.toBeNull();
  });

  it.each([
    [
      'an open email invitation',
      { kind: 'email', state: 'open' },
      [
        'admin-contestant-invitation-send-link',
        'admin-contestant-invitation-copy-link',
        'admin-contestant-replace-invitation'
      ]
    ],
    ['a suspended one', { kind: 'email', state: 'suspended' }, ['admin-contestant-replace-invitation']],
    ['a code', { kind: 'code', state: 'open', email: null }, ['admin-contestant-replace-invitation']]
  ] as const)('offers the actions of %s', async (_, overrides, expected) => {
    await openActions(menus(render([invitation(overrides)]))[0]);
    expect(actionIds()).toEqual(expected);
  });

  it('sends the link of the invitation whose action was chosen, and asks before it copies one', async () => {
    const list = render([invitation({ id: 'first' }), invitation({ id: 'second', email: 'second@example.org' })]);
    runCommand.mockResolvedValue({ type: 'success', status: 200, data: { type: 'done', mail: 'sign-in' } });
    await chooseAction(menus(list)[1], 'admin-contestant-invitation-send-link');
    expect(runCommand).toHaveBeenCalledExactlyOnceWith('sendLink', {
      contestant: CONTESTANT,
      target: { invitationId: 'second' }
    });
    await chooseAction(menus(list)[0], 'admin-contestant-invitation-copy-link');
    expect(byTestId<HTMLDialogElement>(list, 'admin-contestant-invitation-copy-link-dialog')!.open).toBe(true);
    expect(runCommand).toHaveBeenCalledOnce();
    press(list, 'admin-contestant-invitation-copy-link-show');
    expect(runCommand).toHaveBeenLastCalledWith('copyLink', {
      contestant: CONTESTANT,
      target: { invitationId: 'first' }
    });
  });

  it('says why no link can be made, and still reissues', async () => {
    await openActions(menus(render([invitation()], null, ['email'], 'No address'))[0]);
    const items = [...document.querySelectorAll('[role="menuitem"]')];
    expect(items.map((item) => item.getAttribute('aria-disabled'))).toEqual(['true', 'true', null]);
    expect(items[0].textContent).toContain('No address');
  });

  it.each<{ modes: Array<InvitationMode>; shown: Array<string> }>([
    { modes: ['email', 'code'], shown: ['#invite', '[data-testid="admin-contestant-create-code"]'] },
    { modes: ['email'], shown: ['#invite'] },
    { modes: ['code'], shown: ['[data-testid="admin-contestant-create-code"]'] },
    { modes: [], shown: ['[data-testid="admin-contestant-no-invitation-modes"]'] }
  ])('offers only the allowed ways of inviting: $modes', ({ modes, shown }) => {
    const list = render([], null, modes);
    const all = [
      '#invite',
      '[data-testid="admin-contestant-create-code"]',
      '[data-testid="admin-contestant-no-invitation-modes"]'
    ];
    expect(all.filter((selector) => list.querySelector(selector))).toEqual(shown);
  });

  it.each(['email', 'code'] as const)('reissues a %s invitation only once the dialog is confirmed', async (kind) => {
    const target = render([invitation({ kind, email: kind === 'email' ? 'anna@example.org' : null })]);
    const prompt = byTestId<HTMLDialogElement>(target, 'admin-contestant-replace-invitation-prompt')!;
    expect(prompt.open).toBe(false);

    await chooseAction(menus(target)[0], 'admin-contestant-replace-invitation');
    expect(prompt.open).toBe(true);
    expect(prompt.textContent).toContain('adminApp.contestants.dialogs.replaceInvitation.title');
    expect(prompt.textContent).toContain('adminApp.contestants.dialogs.replaceInvitation.body');
    expect(runCommand).not.toHaveBeenCalled();

    press(target, 'admin-contestant-replace-invitation-cancel');
    expect(runCommand).not.toHaveBeenCalled();

    await chooseAction(menus(target)[0], 'admin-contestant-replace-invitation');
    press(target, 'admin-contestant-replace-invitation-confirm');
    await vi.waitFor(() =>
      expect(runCommand).toHaveBeenCalledExactlyOnceWith('replaceInvitation', {
        contestant: CONTESTANT,
        invitationId: invitation().id,
        email: undefined
      })
    );
    expect(prompt.open).toBe(false);
  });

  it('reissues to the changed address, and not to one that is not valid', async () => {
    const list = render([invitation()]);
    await chooseAction(menus(list)[0], 'admin-contestant-replace-invitation');
    const input = byTestId<HTMLInputElement>(list, 'admin-contestant-replace-invitation-input')!;
    input.value = 'not an address';
    press(list, 'admin-contestant-replace-invitation-confirm');
    await settle();
    expect(runCommand).not.toHaveBeenCalled();
    expect(byTestId<HTMLDialogElement>(list, 'admin-contestant-replace-invitation-prompt')!.open).toBe(true);
    input.value = 'new@example.org';
    press(list, 'admin-contestant-replace-invitation-confirm');
    expect(runCommand).toHaveBeenCalledExactlyOnceWith(
      'replaceInvitation',
      expect.objectContaining({ email: 'new@example.org' })
    );
  });

  it('invites the address that is given, and makes a code', () => {
    const target = render([]);
    byTestId<HTMLInputElement>(target, 'admin-contestant-create-invitation-input')!.value = 'new@example.org';
    press(target, 'admin-contestant-create-invitation');
    expect(runCommand).toHaveBeenLastCalledWith('createInvitation', {
      contestant: CONTESTANT,
      email: 'new@example.org'
    });
    press(target, 'admin-contestant-create-code');
    expect(runCommand).toHaveBeenLastCalledWith('createCodes', {
      entityType: 'candidate',
      ids: [CONTESTANT.id],
      existing: 'add'
    });
  });

  it('keeps Enter in the new-address field from reissuing', async () => {
    const target = render([invitation()]);
    await chooseAction(menus(target)[0], 'admin-contestant-replace-invitation');
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    byTestId(target, 'admin-contestant-replace-invitation-input')!.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(true);
  });

  it('shows no code block without an issued code', () => {
    const target = render([invitation()]);
    expect(byTestId(target, 'admin-contestant-issued-code')).toBeNull();
  });

  it('shows an issued code in a read-only field, copies it, and drops it only when dismissed', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    const target = render([invitation({ kind: 'code', email: null })], 'ABCD-1234');
    const block = byTestId(target, 'admin-contestant-issued-code')!;
    expect(block.textContent).toContain('adminApp.contestants.notices.codeShown');
    const field = byTestId<HTMLInputElement>(target, 'admin-contestant-issued-code-value')!;
    expect(field.value).toBe('ABCD-1234');
    expect(field.readOnly).toBe(true);
    expect(field.id).toBe('issued-code');
    const description = document.getElementById(field.getAttribute('aria-describedby')!);
    expect(description?.textContent).toContain('adminApp.contestants.notices.codeShown');
    expect(byTestId(target, 'admin-contestant-issued-code-dismiss')?.textContent).toContain('common.dismiss');

    press(target, 'admin-contestant-issued-code-copy');
    await vi.waitFor(() =>
      expect(byTestId(target, 'admin-contestant-issued-code-status')?.textContent).toContain(
        'adminApp.contestants.notices.codeCopied'
      )
    );
    expect(writeText).toHaveBeenCalledWith('ABCD-1234');

    press(target, 'admin-contestant-issued-code-dismiss');
    expect(byTestId(target, 'admin-contestant-issued-code')).toBeNull();
    vi.unstubAllGlobals();
  });

  it('says so when the code cannot be copied', async () => {
    vi.stubGlobal('navigator', {
      ...navigator,
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) }
    });
    const target = render([], 'ABCD-1234');
    press(target, 'admin-contestant-issued-code-copy');
    await vi.waitFor(() =>
      expect(byTestId(target, 'admin-contestant-issued-code-status')?.textContent).toContain(
        'adminApp.contestants.refusals.failure'
      )
    );
    vi.unstubAllGlobals();
  });
});

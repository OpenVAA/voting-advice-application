/**
 * `InvitationList.svelte`: a reissue is posted only once its prompt is confirmed, and a registration code a reissue made stays shown, with a copy button, until it is dismissed.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
  modes: Array<InvitationMode> = ['email', 'code']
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

describe('InvitationList', () => {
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

  it.each(['email', 'code'] as const)('reissues a %s invitation only once the prompt is confirmed', async (kind) => {
    const target = render([invitation({ kind, email: kind === 'email' ? 'anna@example.org' : null })]);
    expect(target.textContent).not.toContain('adminApp.contestants.dialogs.replaceInvitation.body');

    press(target, 'admin-contestant-replace-invitation');
    const prompt = byTestId(target, 'admin-contestant-replace-invitation-prompt');
    expect(prompt?.textContent).toContain('adminApp.contestants.dialogs.replaceInvitation.title');
    expect(prompt?.textContent).toContain('adminApp.contestants.dialogs.replaceInvitation.body');
    expect(runCommand).not.toHaveBeenCalled();

    press(target, 'admin-contestant-replace-invitation-cancel');
    expect(runCommand).not.toHaveBeenCalled();

    press(target, 'admin-contestant-replace-invitation');
    press(target, 'admin-contestant-replace-invitation-confirm');
    await vi.waitFor(() =>
      expect(runCommand).toHaveBeenCalledExactlyOnceWith('replaceInvitation', {
        contestant: CONTESTANT,
        invitationId: invitation().id,
        email: undefined
      })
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

  it('keeps Enter in the new-address field from reissuing', () => {
    const target = render([invitation()]);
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

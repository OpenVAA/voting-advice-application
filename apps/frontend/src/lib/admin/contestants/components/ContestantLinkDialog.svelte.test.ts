/**
 * `ContestantLinkDialog.svelte`: whom a link can be made for, each link named by what its recipient gets, a sent link and a copied one.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { fakeAdminCommands, UNANSWERED } from '#lib/testing/fakeCommands.testUtils.ts';
import type { ContestantLinkChoices } from '../contestantLinks';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}
const track = vi.fn();
vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({ t, track: (...args: Array<unknown>) => track(...args) })
}));
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({
    commands: fakeAdminCommands((name, payload) => runCommand(name, payload)),
    t,
    track: (...args: Array<unknown>) => track(...args)
  })
}));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t }) }));

const runCommand = vi.fn();

const ContestantLinkDialog = (await import('./ContestantLinkDialog.svelte')).default;

const PREFIX = 'admin-contestants-links';
const CHOICES: ContestantLinkChoices = {
  accounts: [
    { userId: 'u1', email: 'anna@example.test', privileged: false },
    { userId: 'u2', email: 'admin@example.test', privileged: true },
    { userId: 'u3', email: null, privileged: false }
  ],
  invitations: [{ id: 'i1', email: 'invited@example.test' }],
  contestantApp: true
};

let restoreDialogs: () => void;
let teardown: () => void;
const onSent = vi.fn();

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});
afterAll(() => restoreDialogs());
beforeEach(() => {
  runCommand.mockReset();
  onSent.mockReset();
  track.mockReset();
});
afterEach(() => teardown());

async function settle(): Promise<void> {
  for (let i = 0; i < 5; i += 1) await tick();
  await new Promise((resolve) => setTimeout(resolve, 0));
  flushSync();
}

async function open(answer: unknown): Promise<HTMLElement> {
  runCommand.mockResolvedValueOnce(answer);
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(ContestantLinkDialog, { target, props: { type: 'candidate', onSent } });
  teardown = () => {
    unmount(component);
    target.remove();
  };
  flushSync();
  component.open('c1', 'Anna Aalto');
  await settle();
  return target;
}

function choices(value: Partial<ContestantLinkChoices> = {}) {
  return { type: 'success', status: 200, data: { type: 'choices', choices: { ...CHOICES, ...value } } };
}

function all(target: HTMLElement, name: string): Array<HTMLElement> {
  return [...target.querySelectorAll<HTMLElement>(`[data-testid="${PREFIX}-${name}"]`)];
}

async function press(element: HTMLElement): Promise<void> {
  element.click();
  await settle();
}

describe('ContestantLinkDialog', () => {
  it('offers both links to an account, a sign-in link to an invitation and none to a privileged account', async () => {
    const target = await open(choices());
    expect(runCommand).toHaveBeenCalledWith('getLinkChoices', { contestant: { type: 'candidate', id: 'c1' } });
    const [account, privileged, invitation, ...others] = all(target, 'recipient');
    expect(others).toEqual([]);
    expect([...account.querySelectorAll('button')].map(({ textContent }) => textContent?.trim())).toEqual([
      'adminApp.contestants.actions.sendReset',
      'adminApp.contestants.actions.copyReset',
      'adminApp.contestants.actions.sendLink',
      'adminApp.contestants.actions.copyLink'
    ]);
    expect(privileged.querySelector('button')).toBeNull();
    expect(privileged.textContent).toContain('adminApp.contestants.account.privileged');
    expect(invitation.querySelectorAll('button')).toHaveLength(2);
    expect(invitation.textContent).not.toContain('Reset');
    await expectNoAxeViolations(document.body);
  });

  it('closes and says what was sent', async () => {
    const target = await open(choices());
    runCommand.mockResolvedValueOnce({ type: 'success', status: 200, data: { type: 'done' } });
    await press(all(target, 'send-recovery')[0]);
    expect(runCommand).toHaveBeenLastCalledWith('sendLink', {
      contestant: { type: 'candidate', id: 'c1' },
      target: { userId: 'u1', mail: 'recovery' }
    });
    expect(onSent).toHaveBeenCalledWith('adminApp.contestants.links.resetSentTo{"name":"Anna Aalto"}');
    expect(target.querySelector('dialog')?.open).toBe(false);
    expect(track.mock.calls).toEqual([
      ['adminContestants_linkMade', { entityType: 'candidate', mail: 'recovery', action: 'send' }]
    ]);
  });

  it('warns before it makes a link, moves focus to the link, and drops it when the dialog closes', async () => {
    const target = await open(choices());
    runCommand.mockResolvedValueOnce({
      type: 'success',
      status: 200,
      data: { type: 'link', link: 'https://a.test/l' }
    });
    await press(all(target, 'copy-sign-in')[1]);
    expect(runCommand).toHaveBeenCalledTimes(1);
    expect(target.textContent).toContain('dialogs.copyLink.body');
    const [show] = all(target, 'show');
    expect(document.activeElement).toBe(show);
    await press(show);
    expect(runCommand).toHaveBeenLastCalledWith('copyLink', {
      contestant: { type: 'candidate', id: 'c1' },
      target: { invitationId: 'i1' }
    });
    const field = all(target, 'copied-value')[0] as HTMLInputElement;
    expect(field.value).toBe('https://a.test/l');
    await expectNoAxeViolations(document.body);
    expect(track.mock.calls).toEqual([
      ['adminContestants_linkMade', { entityType: 'candidate', mail: 'sign-in', action: 'copy' }]
    ]);
    expect(document.activeElement).toBe(field);
    expect(document.getElementById(field.getAttribute('aria-describedby')!)?.textContent).toContain(
      'dialogs.copyLink.body'
    );
    await press(all(target, 'close')[0]);
    expect(all(target, 'copied-value')).toEqual([]);
    expect(onSent).not.toHaveBeenCalled();
  });

  it('stays open and says why a link was refused', async () => {
    const target = await open(choices());
    runCommand.mockResolvedValueOnce({ type: 'failure', status: 422, data: { type: 'refused', reason: 'throttled' } });
    await press(all(target, 'send-sign-in')[0]);
    expect(target.textContent).toContain('adminApp.contestants.refusals.throttled');
    expect(target.querySelector('dialog')?.open).toBe(true);
  });

  it('says that it waits for the recipients, and moves focus from Close to the first button among them', async () => {
    const { promise, resolve } = Promise.withResolvers<unknown>();
    const target = await open(promise);
    const status = target.querySelector('[role="status"]')!;
    expect(status.textContent).toContain('common.loading');
    all(target, 'close')[0].focus();
    resolve(choices());
    await settle();
    expect(status.isConnected).toBe(true);
    expect(status.textContent?.trim()).toBe('');
    expect(document.activeElement).toBe(all(target, 'send-recovery')[0]);
  });

  it('says so when there is no one to send to, no Contestant App or no answer', async () => {
    const [none] = all(await open(choices({ accounts: [], invitations: [] })), 'none');
    expect(none.parentElement?.getAttribute('role')).toBe('status');
    teardown();
    const noApp = await open(choices({ contestantApp: false }));
    expect(all(noApp, 'no-app')).toHaveLength(1);
    expect(all(noApp, 'recipient')).toEqual([]);
    teardown();
    expect((await open(UNANSWERED)).textContent).toContain('adminApp.contestants.refusals.failure');
  });
});

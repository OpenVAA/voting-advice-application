/**
 * `ContestantLinkDialog.svelte`: whom a link can be made for, each link named by what its recipient gets, a sent link and a copied one.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import type { ContestantLinkChoices } from '../contestantLinks';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t }) }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t }) }));

const postAction = vi.fn();
vi.mock('#lib/admin/utils/postAction.ts', () => ({
  postAction: (action: string, fields: Record<string, string>) => postAction(action, fields)
}));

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
  postAction.mockReset();
  onSent.mockReset();
});
afterEach(() => teardown());

async function settle(): Promise<void> {
  for (let i = 0; i < 5; i += 1) await tick();
  await new Promise((resolve) => setTimeout(resolve, 0));
  flushSync();
}

async function open(answer: unknown): Promise<HTMLElement> {
  postAction.mockResolvedValueOnce(answer);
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
    expect(postAction).toHaveBeenCalledWith('getLinkChoices', { entityType: 'candidate', entityId: 'c1' });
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
  });

  it('closes and says what was sent', async () => {
    const target = await open(choices());
    postAction.mockResolvedValueOnce({ type: 'success', status: 200, data: { type: 'done' } });
    await press(all(target, 'send-recovery')[0]);
    expect(postAction).toHaveBeenLastCalledWith('sendLink', {
      entityType: 'candidate',
      entityId: 'c1',
      userId: 'u1',
      mail: 'recovery'
    });
    expect(onSent).toHaveBeenCalledWith('Anna Aalto: adminApp.contestants.notices.resetSent');
    expect(target.querySelector('dialog')?.open).toBe(false);
  });

  it('shows a copied link under the warning, and drops it when the dialog closes', async () => {
    const target = await open(choices());
    postAction.mockResolvedValueOnce({
      type: 'success',
      status: 200,
      data: { type: 'link', link: 'https://a.test/l' }
    });
    await press(all(target, 'copy-sign-in')[1]);
    expect(postAction).toHaveBeenLastCalledWith('copyLink', {
      entityType: 'candidate',
      entityId: 'c1',
      invitationId: 'i1'
    });
    expect((all(target, 'copied-value')[0] as HTMLInputElement).value).toBe('https://a.test/l');
    expect(target.textContent).toContain('dialogs.copyLink.body');
    await press(all(target, 'close')[0]);
    expect(all(target, 'copied-value')).toEqual([]);
    expect(onSent).not.toHaveBeenCalled();
  });

  it('stays open and says why a link was refused', async () => {
    const target = await open(choices());
    postAction.mockResolvedValueOnce({ type: 'failure', status: 422, data: { type: 'refused', reason: 'throttled' } });
    await press(all(target, 'send-sign-in')[0]);
    expect(target.textContent).toContain('adminApp.contestants.refusals.throttled');
    expect(target.querySelector('dialog')?.open).toBe(true);
  });

  it('says so when there is no one to send to, no Contestant App or no answer', async () => {
    expect(all(await open(choices({ accounts: [], invitations: [] })), 'none')).toHaveLength(1);
    teardown();
    const noApp = await open(choices({ contestantApp: false }));
    expect(all(noApp, 'no-app')).toHaveLength(1);
    expect(all(noApp, 'recipient')).toEqual([]);
    teardown();
    expect((await open(null)).textContent).toContain('adminApp.contestants.refusals.failure');
  });
});

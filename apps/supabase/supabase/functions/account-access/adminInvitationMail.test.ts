/**
 * The mail of an invitation to the Admin App: whom it goes to, where its link points, and what is refused.
 */

import { describe, expect, it, vi } from 'vitest';
import { mailAdminInvitation } from './adminInvitationMail.ts';
import type { AdminInvitationMailDeps } from './adminInvitationMail.ts';

const REQUEST = {
  operation: 'mail-admin-invitation',
  invitationId: 'aaaaaaaa-0000-4000-8000-000000000001',
  locale: 'fi'
} as const;

function harness(overrides: Partial<AdminInvitationMailDeps> = {}) {
  return {
    adminOrigin: 'https://admin.example.org',
    invitation: vi.fn(async (): Promise<unknown> => ({ email: 'invited@example.org', name: 'Exampleton' })),
    sendMail: vi.fn(async () => {}),
    countMail: vi.fn(async () => {}),
    log: vi.fn(),
    ...overrides
  };
}

describe('mailAdminInvitation', () => {
  it('mails the invited address the page where a sign-in link is asked for, in the locale asked for', async () => {
    const deps = harness();
    await expect(mailAdminInvitation(REQUEST, deps)).resolves.toBe('sent');
    expect(deps.invitation).toHaveBeenCalledWith(REQUEST.invitationId);
    expect(deps.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'invited@example.org',
        locale: 'fi',
        subject: 'Exampleton: Sinut on kutsuttu ylläpitoon',
        text: expect.stringContaining('https://admin.example.org/fi/admin/forgot-password\n')
      }),
      expect.objectContaining({ senderName: null })
    );
    expect(deps.countMail).toHaveBeenCalledWith('adminAppInvitation', 'sent');
  });

  it('mails nothing when a limit holds the mail back, and says so', async () => {
    const deps = harness({ invitation: async () => null });
    await expect(mailAdminInvitation(REQUEST, deps)).resolves.toBe('limited');
    expect(deps.sendMail).not.toHaveBeenCalled();
    expect(deps.log).toHaveBeenCalledExactlyOnceWith('an invitation was not mailed: a limit held it back');
  });

  it('mails nothing while the account is suspended, and says so', async () => {
    const deps = harness({ invitation: async () => ({ refused: 'inactive' }) });
    await expect(mailAdminInvitation(REQUEST, deps)).resolves.toBe('inactive');
    expect(deps.sendMail).not.toHaveBeenCalled();
    expect(deps.log).toHaveBeenCalledExactlyOnceWith('an invitation was not mailed: the account is suspended');
  });

  it('answers the refusal to an invitation of another shape', async () => {
    const deps = harness({ invitation: async () => ({ email: 'invited@example.org' }) });
    await expect(mailAdminInvitation(REQUEST, deps)).resolves.toBe('refused');
    expect(deps.sendMail).not.toHaveBeenCalled();
  });

  it.each([
    ['the database refuses the caller', 'invitation'],
    ['the transport fails', 'sendMail']
  ] as const)('answers the refusal when %s, and logs neither the address nor the name', async (_case, effect) => {
    const deps = harness({
      [effect]: async () => {
        throw new Error('failed for invited@example.org');
      }
    });
    await expect(mailAdminInvitation(REQUEST, deps)).resolves.toBe('refused');
    expect(JSON.stringify(deps.log.mock.calls)).not.toMatch(/invited@|Exampleton/);
  });
});

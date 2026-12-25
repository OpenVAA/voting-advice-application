/**
 * The contestant list's `getLinkChoices`: whom of a contestant's people a password reset or a sign-in link is offered to.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  writer: { getContestantAccount: vi.fn(), getPrimaryHost: vi.fn() },
  contestantAppOrigin: vi.fn()
}));
vi.mock('#lib/api/adminWriter.ts', () => ({ createAdminWriter: () => mocks.writer }));
vi.mock('#lib/server/admin/requireAdminIdentity.ts', () => ({
  requireAdminIdentity: async () => ({ outcome: 'allowed' })
}));
vi.mock('#lib/server/project/appOrigins.ts', () => ({ contestantAppOrigin: mocks.contestantAppOrigin }));

const { actions } = await import('./+page.server');

const ENTITY_ID = '11111111-1111-4111-8111-111111111111';
const CONTESTANT = { entityType: 'candidate', entityId: ENTITY_ID };

function post(fields: Record<string, string>) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  const event = {
    fetch,
    locals: {},
    url: new URL('https://admin.zone.example/admin/contestants'),
    request: { formData: async () => form }
  };
  return actions.getLinkChoices(event as unknown as Parameters<typeof actions.getLinkChoices>[0]);
}

function invitation(id: string, kind: 'email' | 'code', state: string) {
  return { id, kind, state, email: kind === 'email' ? `${id}@example.test` : null };
}

beforeEach(() => {
  mocks.contestantAppOrigin.mockReset().mockResolvedValue('https://app.zone.example');
  mocks.writer.getContestantAccount.mockReset().mockResolvedValue({
    type: 'success',
    summary: {
      accounts: [
        { user_id: 'u1', email: 'anna@example.test', privileged: false },
        { user_id: 'u2', email: 'admin@example.test', privileged: true }
      ],
      invitations: [
        invitation('open', 'email', 'open'),
        invitation('code', 'code', 'open'),
        invitation('claimed', 'email', 'claimed'),
        invitation('expired', 'email', 'expired'),
        invitation('suspended', 'email', 'suspended')
      ],
      history: []
    }
  });
});

describe('getLinkChoices', () => {
  it('offers every account, marked when privileged, and the open invitations by email alone', async () => {
    expect(await post(CONTESTANT)).toEqual({
      type: 'choices',
      choices: {
        accounts: [
          { userId: 'u1', email: 'anna@example.test', privileged: false },
          { userId: 'u2', email: 'admin@example.test', privileged: true }
        ],
        invitations: [{ id: 'open', email: 'open@example.test' }],
        contestantApp: true
      }
    });
    expect(mocks.writer.getContestantAccount).toHaveBeenCalledWith('candidate', ENTITY_ID);
  });

  it('says when the Contestant App has no address', async () => {
    mocks.contestantAppOrigin.mockResolvedValue(null);
    expect(await post(CONTESTANT)).toMatchObject({ choices: { contestantApp: false } });
  });

  it('refuses a form that names no contestant before any read', async () => {
    for (const fields of [{}, { ...CONTESTANT, entityType: 'alliance' }, { ...CONTESTANT, entityId: 'x' }])
      expect(await post(fields)).toMatchObject({ status: 400 });
    expect(mocks.writer.getContestantAccount).not.toHaveBeenCalled();
  });

  it('passes a refusal on with its reason', async () => {
    mocks.writer.getContestantAccount.mockResolvedValue({ type: 'refused', reason: 'not-found' });
    expect(await post(CONTESTANT)).toMatchObject({ status: 422, data: { type: 'refused', reason: 'not-found' } });
  });
});

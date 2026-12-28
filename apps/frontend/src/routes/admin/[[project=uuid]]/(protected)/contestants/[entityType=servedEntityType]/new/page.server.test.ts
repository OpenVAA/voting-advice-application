/**
 * The page a contestant is created on: what its load answers of the nomination's choices, and its `save` with a nomination and an invitation, a registration code of which is told on the page and any other create opens the editor.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireAdminIdentity: vi.fn(),
  writer: {
    callerMayOnProject: vi.fn(),
    listCollectionRows: vi.fn(),
    getVoterVisibility: vi.fn(),
    storedImageUrl: vi.fn(),
    createContestant: vi.fn()
  }
}));
vi.mock('#lib/api/adminWriter.ts', () => ({
  createAdminWriter: () => mocks.writer
}));
vi.mock('#lib/server/admin/requireAdminIdentity.ts', () => ({
  requireAdminIdentity: mocks.requireAdminIdentity
}));

const { actions, load } = await import('./+page.server');

const ID = '11111111-1111-4111-8111-111111111111';
const NOMINATION = {
  election_id: '22222222-2222-4222-8222-222222222222',
  constituency_id: '33333333-3333-4333-8333-333333333333',
  election_symbol: '7',
  parent: { kind: 'none' }
};

beforeEach(() => {
  mocks.requireAdminIdentity.mockReset().mockResolvedValue({ outcome: 'allowed' });
  mocks.writer.callerMayOnProject.mockReset().mockResolvedValue(true);
  mocks.writer.listCollectionRows.mockReset().mockResolvedValue({ type: 'success', rows: [] });
  mocks.writer.getVoterVisibility
    .mockReset()
    .mockResolvedValue({ type: 'success', visibility: { open: true, nomination: 'none' } });
  mocks.writer.createContestant.mockReset().mockResolvedValue({ type: 'created', id: ID, code: null });
});

describe('the load', () => {
  function run(admitted = true) {
    const event = {
      fetch,
      locals: {},
      params: { entityType: 'candidate' },
      parent: async () => ({ admitted })
    };
    return load(event as unknown as Parameters<typeof load>[0]);
  }

  it('answers the choices to a caller who may nominate', async () => {
    expect(await run()).toMatchObject({
      choices: { elections: [], constituencies: {}, parents: [] },
      choicesFailed: false,
      mayConfirm: true
    });
  });

  it('tells a failed read of the choices from a caller who may not nominate', async () => {
    mocks.writer.listCollectionRows.mockImplementation(async (table: string) =>
      table === 'elections' ? { type: 'failure' } : { type: 'success', rows: [] }
    );
    expect(await run()).toMatchObject({ choices: null, choicesFailed: true });
    mocks.writer.callerMayOnProject.mockResolvedValue(false);
    expect(await run()).toMatchObject({ choices: null, choicesFailed: false });
  });
});

describe('save', () => {
  function save(fields: Record<string, string> = {}) {
    const form = new FormData();
    for (const [key, value] of Object.entries({
      first_name: 'Aino',
      last_name: 'Example',
      ...fields
    }))
      form.set(key, value);
    const event = {
      fetch,
      locals: {},
      params: { entityType: 'candidate' },
      request: { formData: async () => form }
    };
    return actions.save(event as unknown as Parameters<typeof actions.save>[0]);
  }
  const OPENS_EDITOR = {
    status: 303,
    location: expect.stringMatching(new RegExp(`/contestants/candidate/${ID}/edit\\?created$`))
  };

  it('answers the registration code on the page, and does not redirect', async () => {
    mocks.writer.createContestant.mockResolvedValue({
      type: 'created',
      id: ID,
      code: 'ABCD'
    });
    expect(await save({ nomination: JSON.stringify(NOMINATION), invitation: 'code' })).toEqual({
      type: 'created',
      id: ID,
      code: 'ABCD'
    });
    expect(mocks.writer.createContestant).toHaveBeenCalledExactlyOnceWith(
      'candidates',
      expect.objectContaining({ first_name: 'Aino', last_name: 'Example' }),
      NOMINATION,
      { mode: 'code' }
    );
  });

  it.each([
    ['no invitation', {}, null],
    [
      'an invitation by email',
      { invitation: 'email', invitation_email: ' Anna@example.org ' },
      { mode: 'email', email: 'anna@example.org' }
    ]
  ])('opens the editor after a create with %s', async (_, fields, invitation) => {
    await expect(save(fields)).rejects.toMatchObject(OPENS_EDITOR);
    expect(mocks.writer.createContestant).toHaveBeenCalledExactlyOnceWith(
      'candidates',
      expect.anything(),
      null,
      invitation
    );
  });

  it.each([
    ['a nomination that is not JSON', { nomination: '{' }],
    ['a nomination of another shape', { nomination: JSON.stringify({ ...NOMINATION, election_id: 'e1' }) }],
    ['an unknown invitation', { invitation: 'letter' }],
    ['a bad address', { invitation: 'email', invitation_email: 'anna' }]
  ])('refuses %s and writes nothing', async (_, fields) => {
    expect(await save(fields)).toMatchObject({ status: 400 });
    expect(mocks.writer.createContestant).not.toHaveBeenCalled();
  });

  it.each(['parent-required', 'parent-unconfirmed', 'shape', 'mode', 'contestant-limit'])(
    'answers the refusal %s with its reason',
    async (type) => {
      mocks.writer.createContestant.mockResolvedValue({ type });
      expect(await save({ nomination: JSON.stringify(NOMINATION) })).toMatchObject({
        status: 422,
        data: { type: 'refused', reason: type }
      });
    }
  );
});

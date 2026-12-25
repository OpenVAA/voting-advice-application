/**
 * The contestant list's actions on many contestants: every match of a search is found, codes are made for the posted ones and told once, and an announcement answers its counts.
 *
 * @vitest-environment node
 */
import { MAX_ANNOUNCED_ENTITIES } from '@openvaa/app-shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CODES_BATCH_SIZE } from '#lib/admin/contestants/contestantTargets.ts';
import { contestantSelectionActions as actions } from './contestantSelection';
import type { RequestEvent } from '@sveltejs/kit';

const writer = {
  listContestantIds: vi.fn(),
  listContestantNames: vi.fn(),
  createCodes: vi.fn(),
  getProjectName: vi.fn(),
  getInvitationAudience: vi.fn(),
  announceInvitations: vi.fn(),
  createMailing: vi.fn()
};
vi.mock('#lib/api/adminWriter.ts', () => ({ createAdminWriter: () => writer }));
vi.mock('#lib/server/admin/requireAdminIdentity.ts', () => ({
  requireAdminIdentity: async () => ({ outcome: 'allowed' })
}));

function idOf(index: number): string {
  return `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
}
const REQUEST = idOf(999);

function post(action: keyof typeof actions, fields: Record<string, string>) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return actions[action]({ fetch, locals: {}, request: { formData: async () => form } } as unknown as RequestEvent);
}

beforeEach(() => {
  for (const mock of Object.values(writer)) mock.mockReset();
  writer.getProjectName.mockResolvedValue('Example election');
  writer.listContestantNames.mockResolvedValue({ type: 'success', contestants: [] });
});

describe('collectContestants', () => {
  it('answers the id of everyone the search finds, from one call', async () => {
    writer.listContestantIds.mockResolvedValue({ type: 'success', ids: [idOf(1), idOf(2)] });
    expect(await post('collectContestants', { query: '?tab=candidate&q=oak&page=3' })).toEqual({
      type: 'collected',
      ids: [idOf(1), idOf(2)]
    });
    expect(writer.listContestantIds).toHaveBeenCalledOnce();
    expect(writer.listContestantIds).toHaveBeenCalledWith(expect.objectContaining({ q: 'oak', tab: 'candidate' }));
  });

  it('takes as many as an announcement can name, refuses more, and answers 500 for a failed call', async () => {
    const ids = Array.from({ length: MAX_ANNOUNCED_ENTITIES }, (_, index) => idOf(index));
    writer.listContestantIds.mockResolvedValueOnce({ type: 'success', ids });
    expect(await post('collectContestants', { query: '' })).toMatchObject({ type: 'collected' });
    writer.listContestantIds.mockResolvedValueOnce({ type: 'success', ids: [...ids, idOf(ids.length)] });
    expect(await post('collectContestants', { query: '' })).toMatchObject({
      status: 422,
      data: { reason: 'too-many' }
    });
    writer.listContestantIds.mockResolvedValueOnce({ type: 'failure' });
    expect(await post('collectContestants', { query: '' })).toMatchObject({ status: 500 });
  });
});

describe('createCodes', () => {
  const ids = JSON.stringify([idOf(1), idOf(2), idOf(1)]);

  it('makes one for each different contestant and answers them with who each is for and the project', async () => {
    const codes = [{ id: idOf(1), outcome: 'created', code: 'A' }];
    const contestants = [{ id: idOf(1), first_name: 'F', last_name: 'L', name: null, external_id: 'candidate-1' }];
    writer.createCodes.mockResolvedValue({ type: 'success', codes });
    writer.listContestantNames.mockResolvedValue({ type: 'success', contestants });
    expect(await post('createCodes', { entityType: 'candidate', ids, existing: 'skip' })).toEqual({
      type: 'codes',
      codes,
      contestants,
      projectName: 'Example election'
    });
    expect(writer.createCodes).toHaveBeenCalledWith('candidate', [idOf(1), idOf(2)], 'skip');
    expect(writer.listContestantNames).toHaveBeenCalledWith('candidate', [idOf(1), idOf(2)]);
  });

  it('makes no code when it cannot tell whom each would be for', async () => {
    writer.listContestantNames.mockResolvedValue({ type: 'failure' });
    expect(await post('createCodes', { entityType: 'candidate', ids, existing: 'skip' })).toMatchObject({
      status: 500
    });
    expect(writer.createCodes).not.toHaveBeenCalled();
  });

  it('names a refused way of registering, and refuses a malformed or an overfull form before any write', async () => {
    writer.createCodes.mockResolvedValue({ type: 'mode' });
    expect(await post('createCodes', { entityType: 'candidate', ids, existing: 'skip' })).toMatchObject({
      status: 422,
      data: { reason: 'mode' }
    });
    writer.createCodes.mockClear();
    const tooMany = JSON.stringify(Array.from({ length: CODES_BATCH_SIZE + 1 }, (_, index) => idOf(index)));
    for (const fields of [
      { entityType: 'candidate', ids, existing: 'other' },
      { entityType: 'alliance', ids, existing: 'skip' },
      { entityType: 'candidate', ids: '["x"]', existing: 'skip' },
      { entityType: 'candidate', ids: '[]', existing: 'skip' },
      { entityType: 'candidate', ids: tooMany, existing: 'skip' }
    ])
      expect(await post('createCodes', fields)).toMatchObject({ status: 400 });
    expect(writer.createCodes).not.toHaveBeenCalled();
  });
});

describe('getAudience and announce', () => {
  const fields = { entityType: 'organization', ids: JSON.stringify([idOf(1)]), requestId: REQUEST };

  it('answers whom an announcement reaches', async () => {
    const audience = { entities: 1, accounts: 0, codes: 0, emails: 1, addresses: 2 };
    writer.getInvitationAudience.mockResolvedValue({ type: 'success', audience });
    expect(await post('getAudience', fields)).toEqual({ type: 'audience', audience });
  });

  it('announces under the posted request and says to how many addresses, or why not', async () => {
    writer.announceInvitations.mockResolvedValue({ type: 'success', recipients: 26 });
    expect(await post('announce', fields)).toEqual({ type: 'announced', recipients: 26 });
    expect(writer.announceInvitations).toHaveBeenCalledWith('organization', [idOf(1)], REQUEST);
    expect(await post('announce', { ...fields, requestId: 'x' })).toMatchObject({ status: 400 });
    writer.announceInvitations.mockResolvedValue({ type: 'refused', reason: 'limit' });
    expect(await post('announce', fields)).toMatchObject({ status: 422, data: { type: 'refused', reason: 'limit' } });
    writer.announceInvitations.mockResolvedValue({ type: 'failure', status: 403 });
    expect(await post('announce', fields)).toMatchObject({ status: 403 });
  });
});

describe('writeMail', () => {
  it('starts a draft to the posted contestants, or to everyone the search finds', async () => {
    writer.createMailing.mockResolvedValue({ type: 'success', id: 'm' });
    expect(await post('writeMail', { entityType: 'candidate', ids: JSON.stringify([idOf(1)]) })).toEqual({
      type: 'created',
      id: 'm'
    });
    expect(writer.createMailing).toHaveBeenLastCalledWith('candidate', { type: 'candidate', ids: [idOf(1)] });
    await post('writeMail', { query: '?tab=organization&q=oak&unanswered=all' });
    expect(writer.createMailing).toHaveBeenLastCalledWith(
      'organization',
      expect.objectContaining({ q: 'oak', filters: { unanswered: 'all' } })
    );
  });

  it('refuses a malformed form before any write', async () => {
    expect(await post('writeMail', { entityType: 'candidate', ids: '[]' })).toMatchObject({ status: 400 });
    expect(writer.createMailing).not.toHaveBeenCalled();
  });
});

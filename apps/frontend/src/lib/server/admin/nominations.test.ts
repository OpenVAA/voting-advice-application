/**
 * What an entity's page reads of its nominations, and the two actions that write one: the entity comes from the address alone, a stored nomination is written over the version it was read at, and each refusal keeps its reason and status.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nominationActions, readEntityNominations } from './nominations';
import type { RequestEvent } from '@sveltejs/kit';
import type { AdminWriter } from '#lib/api/adminWriter.ts';

const writer = {
  getNominationPanel: vi.fn(),
  callerMayOnProject: vi.fn(),
  listCollectionRows: vi.fn(),
  saveNomination: vi.fn(),
  deleteNomination: vi.fn()
};
vi.mock('#lib/api/adminWriter.ts', () => ({ createAdminWriter: () => writer }));
vi.mock('#lib/server/admin/requireAdminIdentity.ts', () => ({
  requireAdminIdentity: async () => ({ outcome: 'allowed' })
}));

const ENTITY = '11111111-1111-4111-8111-111111111111';
const STORED = '22222222-2222-4222-8222-222222222222';
const VERSION = '2026-12-05T10:00:00.123456+00:00';
const NOMINATION = {
  election_id: ENTITY,
  constituency_id: STORED,
  election_symbol: null,
  parent: { kind: 'none' }
};

const TABLES: Record<string, Array<Record<string, unknown>>> = {
  elections: [
    {
      id: 'e1',
      name: { en: 'Lists' },
      nomination_shape: 'organization_list',
      constituency_group_ids: ['g1', 'g2'],
      multiple_rounds: true,
      current_round: 2
    },
    {
      id: 'e2',
      name: { en: 'Parties' },
      nomination_shape: 'organization_only',
      constituency_group_ids: ['g1'],
      multiple_rounds: null,
      current_round: null
    }
  ],
  constituency_groups: [
    { id: 'g1', constituency_ids: ['c1', 'c2'] },
    { id: 'g2', constituency_ids: ['c2'] }
  ],
  constituencies: [
    { id: 'c1', name: { en: 'North' } },
    { id: 'c2', name: null }
  ],
  organizations: [{ id: 'o1', name: { en: 'Oak' } }],
  factions: [{ id: 'f1', name: { en: 'Acorns' }, organization_id: 'o1' }],
  alliances: [{ id: 'a1', name: { en: 'Trees' } }]
};

beforeEach(() => {
  for (const mock of Object.values(writer)) mock.mockReset();
  writer.getNominationPanel.mockResolvedValue({ type: 'success', nominations: [] });
  writer.callerMayOnProject.mockImplementation(async (permission: string) => permission === 'project.edit_nominations');
  writer.listCollectionRows.mockImplementation(async (table: string) => ({ type: 'success', rows: TABLES[table] }));
});

describe('readEntityNominations', () => {
  function read(type: 'candidate' | 'alliance') {
    return readEntityNominations(writer as unknown as AdminWriter, type, ENTITY);
  }

  it("answers a candidate's elections, each constituency once, and the parties and factions to be under", async () => {
    expect(await read('candidate')).toEqual({
      nominations: [],
      mayEdit: true,
      mayConfirm: false,
      choices: {
        elections: [
          {
            id: 'e1',
            name: { en: 'Lists' },
            shape: 'organization_list',
            constituencies: ['c1', 'c2'],
            round: 2,
            multipleRounds: true
          }
        ],
        constituencies: { c1: { en: 'North' }, c2: null },
        parents: [
          { type: 'organization', id: 'o1', name: { en: 'Oak' } },
          { type: 'faction', id: 'f1', name: { en: 'Acorns' }, of: { en: 'Oak' } }
        ]
      }
    });
  });

  it('offers an alliance no parent and reads none', async () => {
    expect((await read('alliance')).choices?.parents).toEqual([]);
    expect(writer.listCollectionRows.mock.calls.map(([table]) => table)).not.toContain('organizations');
  });

  it('answers null for what could not be read', async () => {
    writer.getNominationPanel.mockResolvedValue({ type: 'failure' });
    writer.listCollectionRows.mockResolvedValue({ type: 'failure' });
    expect(await read('candidate')).toMatchObject({ nominations: null, choices: null });
  });
});

describe('nominationActions', () => {
  const actions = nominationActions(() => ({ type: 'candidate', id: ENTITY }));

  function post(action: keyof typeof actions, fields: Record<string, string>) {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) form.set(key, value);
    return actions[action]({ fetch, locals: {}, request: { formData: async () => form } } as unknown as RequestEvent);
  }
  const nomination = JSON.stringify(NOMINATION);

  it('adds a nomination, and saves a stored one over its version', async () => {
    writer.saveNomination.mockResolvedValue({ type: 'saved', id: STORED, parentsCreated: 1 });
    expect(await post('saveNomination', { nomination })).toEqual({ type: 'saved', parentsCreated: 1 });
    expect(writer.saveNomination).toHaveBeenLastCalledWith('candidate', ENTITY, NOMINATION, undefined);
    await post('saveNomination', { nomination, nominationId: STORED, version: VERSION });
    expect(writer.saveNomination).toHaveBeenLastCalledWith('candidate', ENTITY, NOMINATION, {
      id: STORED,
      version: VERSION
    });
  });

  it('refuses a malformed form before any write', async () => {
    const malformed = [
      post('saveNomination', { nomination: '{' }),
      post('saveNomination', { nomination: JSON.stringify({ ...NOMINATION, extra: 1 }) }),
      post('saveNomination', { nomination, nominationId: STORED }),
      post('deleteNomination', { nominationId: 'x', version: VERSION })
    ];
    for (const answer of await Promise.all(malformed)) expect(answer).toMatchObject({ status: 400 });
    expect(writer.saveNomination).not.toHaveBeenCalled();
    expect(writer.deleteNomination).not.toHaveBeenCalled();
  });

  it.each([
    ['changed', 409],
    ['not-found', 404],
    ['shape', 422],
    ['parent-required', 422],
    ['parent-unconfirmed', 422],
    ['listed', 422],
    ['confirmed-under', 422],
    ['duplicate', 422]
  ])('answers %s with status %i', async (reason, status) => {
    writer.saveNomination.mockResolvedValue({ type: reason });
    expect(await post('saveNomination', { nomination })).toMatchObject({ status, data: { type: 'refused', reason } });
  });

  it('answers a delete, a refused caller and a failure', async () => {
    const stored = { nominationId: STORED, version: VERSION };
    writer.deleteNomination.mockResolvedValueOnce({ type: 'deleted' });
    expect(await post('deleteNomination', stored)).toEqual({ type: 'deleted' });
    writer.deleteNomination.mockResolvedValueOnce({ type: 'forbidden' });
    expect(await post('deleteNomination', stored)).toMatchObject({ status: 403 });
    writer.deleteNomination.mockResolvedValueOnce({ type: 'failure' });
    expect(await post('deleteNomination', stored)).toMatchObject({ status: 500 });
  });
});

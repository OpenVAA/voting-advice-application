/**
 * What an entity's page reads of its nominations.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readEntityNominations } from './nominations';
import type { AdminWriter } from '#lib/api/adminWriter.ts';

const writer = {
  getNominationPanel: vi.fn(),
  callerMayOnProject: vi.fn(),
  listCollectionRows: vi.fn()
};

const ENTITY = '11111111-1111-4111-8111-111111111111';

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

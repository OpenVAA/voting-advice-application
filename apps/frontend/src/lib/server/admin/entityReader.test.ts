/**
 * What an export and an import read of the stored entities: the export holds only the kinds, answers and addresses it was asked for and names every row by external id; the import's context names who can be reached and never an address.
 */
import { ENTITY_FORMAT } from '@openvaa/app-shared';
import { describe, expect, it, vi } from 'vitest';
import { nominationKey } from '#lib/admin/entities/import/mergeNominations.ts';
import { entityReader } from './entityReader';
import type { AnyImportPatch } from '@openvaa/app-shared';
import type { CollectionRow, NominationRow } from '#lib/api/adminWriter.ts';
import type { EntityReadWriter } from './entityReader';

const VERSION = '2026-12-24T10:00:00+00:00';
const ADDRESS = 'aino@example.test';

function row(external_id: string, values: Record<string, unknown> = {}): CollectionRow {
  return { id: `id-${external_id}`, external_id, updated_at: VERSION, ...values };
}

function nomination(id: string, values: Partial<NominationRow>): NominationRow {
  return {
    id,
    updated_at: VERSION,
    candidate_id: null,
    organization_id: null,
    faction_id: null,
    alliance_id: null,
    election_id: 'id-council',
    constituency_id: 'id-north',
    election_round: 1,
    election_symbol: null,
    confirmed: true,
    parent_nomination_id: null,
    requests_parent: null,
    ...values
  };
}

const ROWS: Record<string, Array<CollectionRow>> = {
  elections: [row('council', { name: { en: 'Council' }, constituency_group_ids: ['id-towns'] })],
  constituency_groups: [row('towns', { name: { en: 'Towns' }, constituency_ids: ['id-north'] })],
  constituencies: [row('north', { name: { en: 'North' } })],
  organizations: [row('green', { name: { en: 'Greens' }, confirmed: true })],
  candidates: [
    row('aino', {
      first_name: 'Aino',
      last_name: 'Virtanen',
      confirmed: true,
      answers: {
        'id-q1': { value: '2', info: { en: 'Yes', de: 'Ja' } },
        'id-draft': { value: 'Not shown' },
        'id-gone': { value: '1' }
      }
    })
  ],
  factions: [],
  alliances: []
};
const NOMINATIONS = [
  nomination('n-green', { organization_id: 'id-green' }),
  nomination('n-aino', { candidate_id: 'id-aino', parent_nomination_id: 'n-green', election_symbol: '2' }),
  nomination('n-asks', { candidate_id: 'id-aino', election_round: 2, requests_parent: 'Blues' })
];

const QUESTION = {
  external_id: 'q1',
  category_id: 'cat',
  type: 'text',
  choices: null,
  custom_data: null,
  draft: false
};
const WRITER = {
  listCollectionRows: async (table: string, columns: ReadonlyArray<string>) => ({
    type: 'success',
    rows: structuredClone(ROWS[table]).map(({ answers, ...rest }) =>
      columns.includes('answers') ? { answers, ...rest } : rest
    )
  }),
  listNominationRows: async () => ({ type: 'success', rows: NOMINATIONS }),
  listQuestionInterchangeRows: async () => ({
    type: 'success',
    categories: [{ id: 'cat', draft: false }],
    questions: [
      { ...QUESTION, id: 'id-q1' },
      { ...QUESTION, id: 'id-draft', external_id: 'draft', draft: true }
    ]
  }),
  getEntityReach: async () => ({
    type: 'success',
    reach: {
      modes: { candidate: ['email', 'code'], organization: [] },
      reached: [{ type: 'candidate', external_id: 'aino', account: false, email: ADDRESS }]
    }
  }),
  callerMayOnProject: async (permission: string) => permission === 'entity.confirm'
} as unknown as EntityReadWriter;

const read = entityReader(WRITER, ['en', 'fi']);

async function exported(options: Array<string>) {
  const result = await read({ options });
  if (result.type !== 'success') throw new Error(result.type);
  return result;
}

describe('an export of entities', () => {
  it('holds no answer and no address that was not asked for, and no identifier', async () => {
    const { document, pendingParents } = await exported([]);
    expect(document.candidates).toEqual([
      expect.objectContaining({
        external_id: 'aino',
        nominations: [
          {
            election: 'council',
            constituency: 'north',
            organization: 'green',
            election_round: 1,
            election_symbol: '2',
            confirmed: true
          }
        ]
      })
    ]);
    expect(pendingParents).toBe(1);
    const text = JSON.stringify(document);
    for (const hidden of ['id-', 'n-aino', ADDRESS, 'answers', 'Blues']) expect(text).not.toContain(hidden);
  });

  it('holds the answers in the served languages, and the addresses, when asked', async () => {
    const [aino] = (await exported(['answers', 'addresses'])).document.candidates as Array<Record<string, unknown>>;
    expect(aino).toMatchObject({ answers: { q1: { value: '2', info: { en: 'Yes' } } }, invitation: ADDRESS });
    expect(Object.keys(aino.answers as object)).toEqual(['q1']);
  });

  it('names the languages it leaves out of the answers it was asked for', async () => {
    expect((await exported([])).stored.unservedLocales).toEqual([]);
    expect((await exported(['answers'])).stored.unservedLocales).toEqual(['de']);
  });

  it('counts the answers to drafts and to questions without an external id that it leaves out', async () => {
    expect((await exported([])).answersOmitted).toBe(0);
    expect((await exported(['answers'])).answersOmitted).toBe(1);
  });

  it('asks who can be reached only for the addresses, and never what the caller may confirm', async () => {
    const getEntityReach = vi.fn(WRITER.getEntityReach);
    const callerMayOnProject = vi.fn(WRITER.callerMayOnProject);
    const spied = entityReader({ ...WRITER, getEntityReach, callerMayOnProject }, ['en', 'fi']);
    await spied({ options: ['answers'] });
    expect(getEntityReach).not.toHaveBeenCalled();
    await spied({ options: ['addresses'] });
    expect(getEntityReach).toHaveBeenCalledOnce();
    expect(callerMayOnProject).not.toHaveBeenCalled();
  });

  it('leaves out the test contestants with their nominations and answers', async () => {
    const rows: typeof ROWS = {
      ...ROWS,
      organizations: [...ROWS.organizations, row('test-party', { name: { en: 'Test party' }, is_test: true })],
      candidates: [
        { ...ROWS.candidates[0], is_test: false },
        row('test-candidate', {
          first_name: 'Test',
          last_name: 'One',
          is_test: true,
          answers: { 'id-draft': { value: 'x' } }
        })
      ]
    };
    const nominations = [
      ...NOMINATIONS,
      nomination('n-test-party', { organization_id: 'id-test-party' }),
      nomination('n-test', { candidate_id: 'id-test-candidate', parent_nomination_id: 'n-test-party' }),
      nomination('n-test-asks', { candidate_id: 'id-test-candidate', election_round: 2, requests_parent: 'Blues' })
    ];
    const listCollectionRows = vi.fn(async (table: string, _: ReadonlyArray<string>) => ({
      type: 'success',
      rows: structuredClone(rows[table])
    }));
    const writer = {
      ...WRITER,
      listCollectionRows,
      listNominationRows: async () => ({ type: 'success', rows: nominations })
    };
    const result = await entityReader(writer as unknown as EntityReadWriter, ['en', 'fi'])({ options: ['answers'] });
    if (result.type !== 'success') throw new Error(result.type);
    expect(result.document.candidates).toMatchObject([{ external_id: 'aino' }]);
    expect(result.document.organizations).toMatchObject([{ external_id: 'green' }]);
    expect(JSON.stringify(result.document)).not.toMatch(/test/);
    expect([result.pendingParents, result.answersOmitted]).toEqual([1, 1]);
    for (const [table, columns] of listCollectionRows.mock.calls)
      expect(columns.includes('is_test'), table).toBe(table === 'candidates' || table === 'organizations');
  });

  it('holds only the kinds that were chosen', async () => {
    const { document } = await exported(['organizations']);
    expect(document.organizations).toHaveLength(1);
    expect(document.candidates).toEqual([]);
  });
});

describe('a read for an import', () => {
  it('gives every nomination with its row, and says who can be reached but not where', async () => {
    const patch = { format_version: ENTITY_FORMAT.version, candidates: [], organizations: [] };
    const result = await read({ patch: patch as unknown as AnyImportPatch });
    if (result.type !== 'success') throw new Error(result.type);
    const [aino] = result.stored.items.candidates;
    expect(aino.records!.nominations).toEqual([
      { id: 'n-aino', updated_at: VERSION },
      { id: 'n-asks', updated_at: VERSION, requestsParent: true }
    ]);
    expect(result.stored.context).toMatchObject({
      elections: { council: { constituencies: ['north'], round: 1 } },
      reached: { candidate: ['aino'], organization: [] },
      modes: { candidate: ['email', 'code'], organization: [] },
      mayConfirm: { entities: true, nominations: false },
      nominated: [nominationKey('organization', 'green', { election: 'council', constituency: 'north' })],
      parties: {}
    });
    expect(JSON.stringify(result.stored)).not.toContain(ADDRESS);
  });
});

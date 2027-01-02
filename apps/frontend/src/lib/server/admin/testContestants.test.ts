/**
 * Adding and removing test candidates and parties on the server: what is read to invent them, what is sent to the writer, and what is answered when there is no room, no contest, no right or a failed read.
 */
import { log } from '@openvaa/app-shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_TEST_CONTESTANTS } from '#lib/admin/testContestants/testContestants.ts';
import { addManyTestContestants, addOneTestContestant, removeTestContestants } from './testContestants';

vi.mock('#lib/i18n/wrapper.ts', () => ({
  catalogMessageIn: (key: string, _params: Record<string, unknown>, locale: string) =>
    `${locale}:${key.split('.').pop()}1|${locale}:${key.split('.').pop()}2`,
  catalogMessageInEach: (key: string, params: Record<string, unknown>, locales: ReadonlyArray<string>) =>
    Object.fromEntries(locales.map((locale) => [locale, `${locale}:${key.split('.').pop()}${params.letter ?? ''}`]))
}));

const LOCALES = ['en', 'fi'];

let held: { organizations: Array<{ id: string; name: null }>; candidates: Array<unknown> };
let rows: Record<string, Array<Record<string, unknown>>>;

const writer = {
  listCollectionRows: vi.fn(async (table: string) => ({ type: 'success', rows: rows[table] })),
  listQuestionInterchangeRows: vi.fn(async () => ({
    type: 'success',
    categories: [{ id: 'k1', category_type: 'opinion' }],
    questions: [
      { id: 'q1', type: 'text', category_id: 'k1', choices: null, custom_data: null, entity_type: null, draft: false },
      { id: 'q2', type: 'text', category_id: 'k1', choices: null, custom_data: null, entity_type: null, draft: true }
    ]
  })),
  listTestContestants: vi.fn(async () => ({ type: 'success', ...held })),
  addTestContestants: vi.fn(async (): Promise<Record<string, unknown>> => ({
    type: 'success',
    organizations: 2,
    candidates: 4
  })),
  removeTestContestants: vi.fn(async (): Promise<Record<string, unknown>> => ({ type: 'success', removed: 6 }))
};
const asWriter = writer as never;

beforeEach(() => {
  vi.clearAllMocks();
  held = { organizations: [], candidates: [] };
  rows = {
    elections: [{ id: 'e1', constituency_group_ids: ['g1'] }],
    constituency_groups: [{ id: 'g1', constituency_ids: ['c1', 'c2'] }]
  };
  vi.spyOn(log, 'error').mockImplementation(() => undefined);
});

describe('addManyTestContestants', () => {
  it('sends parties named in every language of the project, with candidates in every constituency', async () => {
    expect(await addManyTestContestants(asWriter, LOCALES, { organizations: 2, listSize: 1 })).toEqual({
      type: 'added',
      organizations: 2,
      candidates: 4
    });
    const [sent] = writer.addTestContestants.mock.calls[0] as unknown as [
      {
        organizations: Array<Record<string, unknown>>;
        candidates: Array<{ last_name: string; answers?: Record<string, unknown> }>;
      }
    ];
    expect(sent.organizations.map(({ name }) => name)).toEqual([
      { en: 'en:partyNameA', fi: 'fi:partyNameA' },
      { en: 'en:partyNameB', fi: 'fi:partyNameB' }
    ]);
    expect(sent.candidates).toHaveLength(4);
    expect(sent.candidates.every(({ last_name }) => /^en:lastNames[12]$/.test(last_name))).toBe(true);
    expect(Object.keys(sent.candidates[0].answers ?? {})).toEqual(['q1']);
  });

  it('answers 422 when there is no room and 409 when no election has a constituency, and sends nothing', async () => {
    rows.constituency_groups = [];
    expect(await addManyTestContestants(asWriter, LOCALES, { organizations: 1, listSize: 1 })).toMatchObject({
      status: 409,
      data: { type: 'no-contests' }
    });
    held.candidates = Array.from({ length: MAX_TEST_CONTESTANTS });
    expect(await addManyTestContestants(asWriter, LOCALES, { organizations: 1, listSize: 1 })).toMatchObject({
      status: 422,
      data: { type: 'test-contestant-limit' }
    });
    expect(writer.addTestContestants).not.toHaveBeenCalled();
  });

  it('answers 500 for a failed read and what the writer refuses', async () => {
    writer.listTestContestants.mockResolvedValueOnce({ type: 'failure' } as never);
    expect(await addManyTestContestants(asWriter, LOCALES, { organizations: 1, listSize: 1 })).toMatchObject({
      status: 500
    });
    writer.addTestContestants.mockResolvedValueOnce({ type: 'test-contestant-limit' });
    expect(await addManyTestContestants(asWriter, LOCALES, { organizations: 1, listSize: 1 })).toMatchObject({
      status: 422,
      data: { type: 'test-contestant-limit' }
    });
    writer.addTestContestants.mockResolvedValueOnce({ type: 'forbidden' });
    expect(await addManyTestContestants(asWriter, LOCALES, { organizations: 1, listSize: 1 })).toMatchObject({
      status: 403
    });
  });
});

describe('addOneTestContestant', () => {
  it('puts a candidate under the first test party the project holds', async () => {
    held.organizations = [{ id: 'o1', name: null }];
    await addOneTestContestant(asWriter, LOCALES, { entityType: 'candidate', level: 'nominations' });
    expect(writer.addTestContestants).toHaveBeenCalledWith({
      organizations: [],
      candidates: [expect.objectContaining({ organization_id: 'o1' })]
    });
  });

  it('sends one party for a party', async () => {
    await addOneTestContestant(asWriter, LOCALES, { entityType: 'organization', level: 'name' });
    const [sent] = writer.addTestContestants.mock.calls[0] as unknown as [
      { organizations: Array<unknown>; candidates: Array<unknown> }
    ];
    expect([sent.organizations.length, sent.candidates.length]).toEqual([1, 0]);
  });
});

describe('removeTestContestants', () => {
  it('answers how many were removed, or the refusal', async () => {
    expect(await removeTestContestants(asWriter)).toEqual({ type: 'removed', removed: 6 });
    writer.removeTestContestants.mockResolvedValueOnce({ type: 'forbidden' });
    expect(await removeTestContestants(asWriter)).toMatchObject({ status: 403 });
  });
});

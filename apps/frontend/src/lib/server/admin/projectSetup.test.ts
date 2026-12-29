/**
 * The setup wizard on the server, against a writer that records: who may take it and when, the order of the writes, what is removed of an earlier setup, and that nothing is written for refused answers or a project with content.
 */
import { describe, expect, it, vi } from 'vitest';
import { emptyElection } from '#lib/admin/setup/projectSetup.ts';
import { loadProjectSetup, saveProjectSetup, setupOffer } from './projectSetup';
import type { GrantPermission } from '@openvaa/app-shared';
import type { SetupAnswers } from '#lib/admin/setup/projectSetup.ts';

const ACCESS = { admitted: true, permissions: null };
const OPTIONS = { pool: ['en', 'fi', 'sv'], modes: ['email', 'code'] as const };

const ANSWERS: SetupAnswers = {
  locales: ['en', 'fi'],
  defaultLocale: 'fi',
  elections: [{ ...emptyElection(1), name: { fi: 'Valtuusto' } }],
  arrangement: 'shared',
  groupNames: { districts: { fi: 'Piirit' } },
  registration: { candidate: { registrationModes: ['email'] } },
  privacy: { controllerName: 'Oak', contactEmail: '' }
};

type Rows = Record<string, Array<{ id: string; external_id: string | null; [column: string]: unknown }>>;

function writerOf(rows: Rows = {}, filled: Array<string> = []) {
  const calls: Array<string> = [];
  function recorded<TResult>(name: string, result: TResult) {
    return vi.fn(async (..._args: Array<unknown>) => {
      calls.push(name);
      return result;
    });
  }
  return {
    calls,
    listCollectionRows: vi.fn(async (table: string) => ({
      type: 'success',
      rows: (rows[table] ?? []).map((row) => ({ name: {}, image: null, ...row }))
    })),
    hasRows: vi.fn(async (table: string) => ({ type: 'success', any: filled.includes(table) })),
    getProjectSettings: vi.fn(async () => ({
      type: 'success',
      project: { name: 'Vote', default_locale: 'en', locales: null, open_for_voters: false }
    })),
    getStoredSettings: vi.fn(async () => ({ type: 'success', settings: {} })),
    saveProjectSettings: recorded('languages', { type: 'saved' }),
    saveAppSettings: recorded('settings', { type: 'saved' }),
    getRowDeletion: vi.fn(async () => ({ type: 'success', deletion: {} })),
    deleteCollectionRow: recorded('delete', { type: 'deleted' }),
    callerMayOnProject: vi.fn(async () => true),
    listNominationRows: vi.fn(async () => ({ type: 'success', rows: [] })),
    listQuestionInterchangeRows: vi.fn(async () => ({ type: 'success', categories: [], questions: [] })),
    listScopeExternalIds: vi.fn(async () => ({ type: 'success', elections: [], constituencies: [] })),
    getQuestionAnswerCounts: vi.fn(async () => ({ type: 'success', counts: {} })),
    questionAnswersFit: vi.fn(async () => ({ type: 'success', fits: {} })),
    getEntityReach: vi.fn(async () => ({
      type: 'success',
      reach: { modes: { candidate: [], organization: [] }, reached: [] }
    })),
    importProject: recorded('structure', { type: 'imported', created: 2, updated: 0, codes: [] })
  };
}

function formOf(answers: unknown): FormData {
  const form = new FormData();
  form.set('answers', JSON.stringify(answers));
  return form;
}

describe('the state of a project', () => {
  it.each<[string, Rows, Array<string>, string]>([
    ['an empty project', {}, [], 'new'],
    ["the wizard's own rows", { elections: [{ id: '1', external_id: 'election-1' }] }, [], 'again'],
    ['an election made by other means', { elections: [{ id: '1', external_id: null }] }, [], 'closed'],
    ['questions', {}, ['question_categories'], 'closed'],
    ['candidates', { elections: [{ id: '1', external_id: 'election-1' }] }, ['candidates'], 'closed']
  ])('of %s', async (_, rows, filled, state) => {
    const writer = writerOf(rows, filled);
    expect(await setupOffer(writer as never, ACCESS)).toBe(state);
    expect(await loadProjectSetup(writer as never, ACCESS, OPTIONS)).toMatchObject({ state });
  });

  it('is not offered, and not opened, without the permissions', async () => {
    const access = { admitted: true, permissions: ['project.edit_structure'] as Array<GrantPermission> };
    const writer = writerOf();
    expect(await setupOffer(writer as never, access)).toBe('closed');
    await expect(loadProjectSetup(writer as never, access, OPTIONS)).rejects.toMatchObject({ status: 403 });
    expect(writer.listCollectionRows).not.toHaveBeenCalled();
  });

  it('starts an empty project with only its default language', async () => {
    const setup = await loadProjectSetup(writerOf() as never, ACCESS, OPTIONS);
    expect(setup).toMatchObject({ answers: { locales: ['en'], defaultLocale: 'en' }, openForVoters: false });
  });
});

describe('saveProjectSetup', () => {
  it('writes the languages, the settings and the structure, in that order', async () => {
    const writer = writerOf();
    const onLocalesSaved = vi.fn();
    const reply = await saveProjectSetup(writer as never, formOf(ANSWERS), { ...OPTIONS, onLocalesSaved });
    expect(reply).toEqual({ type: 'created', locales: ['fi', 'en'] });
    expect(writer.calls).toEqual(['languages', 'settings', 'structure']);
    expect(writer.saveProjectSettings.mock.calls[0][1]).toEqual({ locales: ['en', 'fi'], default_locale: 'fi' });
    expect(onLocalesSaved).toHaveBeenCalledOnce();
  });

  it("removes an earlier setup's rows that the answers no longer make, and only those", async () => {
    const writer = writerOf({
      elections: [
        { id: 'e1', external_id: 'election-1' },
        { id: 'e2', external_id: 'election-2' }
      ],
      constituency_groups: [{ id: 'g1', external_id: 'whole-area' }],
      constituencies: [
        { id: 'c1', external_id: 'whole-area' },
        { id: 'c2', external_id: 'north' }
      ]
    });
    expect(await saveProjectSetup(writer as never, formOf(ANSWERS), OPTIONS)).toMatchObject({ type: 'created' });
    expect(writer.deleteCollectionRow.mock.calls.map(([table, id]) => [table, id])).toEqual([
      ['elections', 'e2'],
      ['constituency_groups', 'g1'],
      ['constituencies', 'c1']
    ]);
    expect(writer.calls).toEqual(['languages', 'settings', 'structure', 'delete', 'delete', 'delete']);
  });

  it.each<[string, Rows, boolean]>([
    ['writes what the results list for a project without elections', {}, true],
    [
      'writes what the results list when who is nominated changes',
      { elections: [{ id: 'e1', external_id: 'election-1', nomination_shape: 'candidate_only' }] },
      true
    ],
    [
      'keeps what the results were set to list when the same are nominated',
      { elections: [{ id: 'e1', external_id: 'election-1', nomination_shape: ANSWERS.elections[0].shape }] },
      false
    ]
  ])('%s', async (_, rows, written) => {
    const writer = writerOf(rows);
    writer.getStoredSettings.mockResolvedValue({ type: 'success', settings: { results: { sections: ['candidate'] } } });
    expect(await saveProjectSetup(writer as never, formOf(ANSWERS), OPTIONS)).toMatchObject({ type: 'created' });
    const changes = writer.saveAppSettings.mock.calls[0][1] as Array<{ path: Array<string> }>;
    expect(changes.some(({ path }) => path.join('.') === 'results.sections')).toBe(written);
  });

  it('removes nothing when the structure is not stored', async () => {
    const writer = writerOf({ constituency_groups: [{ id: 'g1', external_id: 'whole-area' }] });
    writer.importProject.mockResolvedValueOnce({ type: 'failure' } as never);
    expect(await saveProjectSetup(writer as never, formOf(ANSWERS), OPTIONS)).toMatchObject({ status: 500 });
    expect(writer.deleteCollectionRow).not.toHaveBeenCalled();
  });

  it.each<[string, unknown, number, string]>([
    ['answers of another form', { locales: 'fi' }, 400, 'error'],
    ['incomplete answers', { ...ANSWERS, arrangement: null }, 422, 'invalid']
  ])('writes nothing for %s', async (_, answers, status, type) => {
    const writer = writerOf();
    const reply = await saveProjectSetup(writer as never, formOf(answers), OPTIONS);
    expect(reply).toMatchObject({ status, data: { type } });
    expect(writer.calls).toEqual([]);
  });

  it('writes nothing over a project with content of its own', async () => {
    const writer = writerOf({}, ['organizations']);
    const reply = await saveProjectSetup(writer as never, formOf(ANSWERS), OPTIONS);
    expect(reply).toMatchObject({ status: 409, data: { type: 'closed' } });
    expect(writer.calls).toEqual([]);
  });

  it('stops at the first refused write', async () => {
    const writer = writerOf();
    writer.saveAppSettings.mockResolvedValueOnce({ type: 'forbidden' });
    expect(await saveProjectSetup(writer as never, formOf(ANSWERS), OPTIONS)).toMatchObject({ status: 403 });
    expect(writer.importProject).not.toHaveBeenCalled();
  });
});

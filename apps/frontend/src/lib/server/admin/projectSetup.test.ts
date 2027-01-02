/**
 * The setup and the list of getting started on the server, against a writer that records: who may answer the setup and when, what each step writes and in which order, what is removed of an earlier save, and that nothing is written for refused answers or a project with content.
 */
import { describe, expect, it, vi } from 'vitest';
import { isHandMarked } from '#lib/admin/setup/gettingStarted.ts';
import { emptyElection } from '#lib/admin/setup/projectSetup.ts';
import { loadGettingStarted, markStep, saveSetupStep, setupOffer, setupPending } from './projectSetup';
import type { GrantPermission } from '@openvaa/app-shared';
import type { SetupAnswers } from '#lib/admin/setup/projectSetup.ts';

const ACCESS = { admitted: true, permissions: null };
const OPTIONS = { pool: ['en', 'fi', 'sv'] };

const ANSWERS: SetupAnswers = {
  locales: ['en', 'fi'],
  defaultLocale: 'fi',
  elections: [{ ...emptyElection(1), name: { fi: 'Valtuusto' } }],
  arrangement: 'shared',
  groupNames: { districts: { fi: 'Piirit' } }
};

type Rows = Record<string, Array<{ id: string; external_id: string | null; [column: string]: unknown }>>;

/** An election and the whole area it is held in, as the setup stores them. */
const ARRANGED: Rows = {
  elections: [{ id: 'e1', external_id: 'election-1', constituency_group_ids: ['g1'] }],
  constituency_groups: [{ id: 'g1', external_id: 'whole-area', name: { en: 'Area' }, constituency_ids: ['c1'] }]
};

function writerOf(
  rows: Rows = {},
  { filled = [], marks = [] }: { filled?: Array<string>; marks?: Array<string> } = {}
) {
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
    getMarkedSteps: vi.fn(async () => ({ type: 'success', steps: marks })),
    markStep: recorded('mark', { type: 'saved' }),
    saveProjectSettings: recorded('languages', { type: 'saved' }),
    saveAppSettings: recorded('settings', { type: 'saved' }),
    getRowDeletion: vi.fn(async () => ({ type: 'success', deletion: {} })),
    deleteCollectionRow: recorded('delete', { type: 'deleted' }),
    callerMayOnProject: vi.fn(async () => true),
    listNominationRows: vi.fn(async () => ({ type: 'success', rows: [] })),
    listQuestionInterchangeRows: vi.fn(async () => ({ type: 'success', categories: [], questions: [] })),
    listQuestionsAndCategories: vi.fn(async () => ({ type: 'success', categories: [], questions: [] })),
    getNominatedTypes: vi.fn(async () => ({ type: 'success', nominated: { candidate: false, organization: false } })),
    listScopeExternalIds: vi.fn(async () => ({ type: 'success', elections: [], constituencies: [] })),
    getQuestionAnswerCounts: vi.fn(async () => ({ type: 'success', counts: new Map() })),
    questionAnswersFit: vi.fn(async () => ({ type: 'success', fits: {} })),
    getEntityReach: vi.fn(async () => ({
      type: 'success',
      reach: { modes: { candidate: [], organization: [] }, reached: [] }
    })),
    importProject: recorded('structure', { type: 'imported', created: 2, updated: 0, codes: [] })
  };
}

describe('the state of a project', () => {
  it.each<[string, Rows, Array<string>, string, boolean]>([
    ['an empty project', {}, [], 'new', true],
    ["the setup's own election", { elections: [{ id: '1', external_id: 'election-1' }] }, [], 'again', true],
    ["the setup's rows, all steps saved", ARRANGED, [], 'again', false],
    ['an election made by other means', { elections: [{ id: '1', external_id: null }] }, [], 'closed', false],
    ['questions', {}, ['question_categories'], 'closed', false],
    ['candidates', ARRANGED, ['candidates'], 'closed', false]
  ])('of %s', async (_, rows, filled, state, pending) => {
    const writer = writerOf(rows, { filled });
    expect(await setupOffer(writer as never, ACCESS)).toBe(state);
    expect(await setupPending(writer as never, ACCESS, OPTIONS)).toBe(pending);
    const started = await loadGettingStarted(writer as never, ACCESS, OPTIONS);
    expect(started).toMatchObject({ closed: state === 'closed' });
    expect(started?.setup === null).toBe(state === 'closed');
  });

  it('is not offered, and not answered on the list, without the permissions', async () => {
    const access = { admitted: true, permissions: ['project.edit_structure'] as Array<GrantPermission> };
    const writer = writerOf();
    expect(await setupOffer(writer as never, access)).toBe('closed');
    expect(await setupPending(writer as never, access, OPTIONS)).toBe(false);
    expect(await loadGettingStarted(writer as never, access, OPTIONS)).toMatchObject({ setup: null, closed: false });
  });

  it('gives no list to a user who is not admitted', async () => {
    expect(await loadGettingStarted(writerOf() as never, { admitted: false, permissions: [] }, OPTIONS)).toBeNull();
  });
});

describe('loadGettingStarted', () => {
  it('starts an empty project with only its default language and no step done', async () => {
    const started = await loadGettingStarted(writerOf() as never, ACCESS, OPTIONS);
    expect(started?.setup).toMatchObject({
      answers: { locales: ['en'], defaultLocale: 'en' },
      saved: { languages: false, elections: false, constituencies: false }
    });
    expect(started?.steps.map(({ step }) => step)).toEqual([
      'languages',
      'elections',
      'constituencies',
      'districts',
      'questions',
      'contestants',
      'answers',
      'look',
      'try',
      'open'
    ]);
    expect(started?.steps.some(({ done }) => done)).toBe(false);
  });

  it('counts the languages as chosen once they are marked, and then offers every language', async () => {
    const started = await loadGettingStarted(writerOf({}, { marks: ['languages'] }) as never, ACCESS, OPTIONS);
    expect(started?.setup).toMatchObject({ answers: { locales: OPTIONS.pool }, saved: { languages: true } });
    expect(started?.steps[0]).toMatchObject({ step: 'languages', done: true });
  });

  it('ticks the steps that the project holds something of, and those marked by hand', async () => {
    const writer = writerOf(
      {
        elections: [{ id: 'e1', external_id: null, constituency_group_ids: ['g1'] }],
        constituency_groups: [{ id: 'g1', external_id: null, constituency_ids: ['c1'] }]
      },
      { marks: ['look', 'try'] }
    );
    writer.listQuestionsAndCategories.mockResolvedValue({
      type: 'success',
      categories: [{ id: 'k1', category_type: 'opinion', draft: false }],
      questions: [{ id: 'q1', category_id: 'k1', draft: false }]
    } as never);
    writer.getNominatedTypes.mockResolvedValue({
      type: 'success',
      nominated: { candidate: true, organization: false }
    });
    writer.getQuestionAnswerCounts.mockResolvedValue({
      type: 'success',
      counts: new Map([['q1', { candidates: 1, organizations: 0 }]])
    });
    const started = await loadGettingStarted(writer as never, ACCESS, OPTIONS);
    expect(started?.steps.filter(({ done }) => !done).map(({ step }) => step)).toEqual(['open']);
    expect(started?.steps.map(({ step }) => step).filter(isHandMarked)).toEqual(['look', 'try']);
  });

  it('answers 500 for a failed read', async () => {
    const writer = writerOf();
    writer.getMarkedSteps.mockResolvedValue({ type: 'failure' } as never);
    await expect(loadGettingStarted(writer as never, ACCESS, OPTIONS)).rejects.toMatchObject({ status: 500 });
  });
});

describe('saveSetupStep', () => {
  it('writes the languages and marks them chosen, and nothing else', async () => {
    const writer = writerOf();
    const onLocalesSaved = vi.fn();
    const reply = await saveSetupStep(writer as never, 'languages', ANSWERS, { ...OPTIONS, onLocalesSaved });
    expect(reply).toEqual({ type: 'saved', routing: { defaultLocale: 'fi', locales: ['fi', 'en'] } });
    expect(writer.calls).toEqual(['languages', 'mark']);
    expect(writer.saveProjectSettings.mock.calls[0][1]).toEqual({ locales: ['en', 'fi'], default_locale: 'fi' });
    expect(writer.markStep).toHaveBeenCalledWith('languages', true);
    expect(onLocalesSaved).toHaveBeenCalledOnce();
  });

  it('only marks the languages that are stored as they are answered', async () => {
    const writer = writerOf();
    const answers = { ...ANSWERS, locales: OPTIONS.pool, defaultLocale: 'en' };
    expect(await saveSetupStep(writer as never, 'languages', answers, OPTIONS)).toMatchObject({ type: 'saved' });
    expect(writer.calls).toEqual(['mark']);
  });

  it('saves the languages whatever the later answers are', async () => {
    const writer = writerOf();
    const answers = { ...ANSWERS, elections: [emptyElection(1)], arrangement: null };
    expect(await saveSetupStep(writer as never, 'languages', answers, OPTIONS)).toMatchObject({ type: 'saved' });
  });

  it.each(['elections', 'constituencies'] as const)(
    'writes the structure for the step %s, not the languages',
    async (step) => {
      const writer = writerOf();
      expect(await saveSetupStep(writer as never, step, ANSWERS, OPTIONS)).toMatchObject({ type: 'saved' });
      expect(writer.calls).toEqual(['structure']);
    }
  );

  it('saves the elections before the constituencies are arranged, held in no group', async () => {
    const writer = writerOf();
    const answers = { ...ANSWERS, arrangement: null, groupNames: {} };
    expect(await saveSetupStep(writer as never, 'elections', answers, OPTIONS)).toMatchObject({ type: 'saved' });
    expect(await saveSetupStep(writer as never, 'constituencies', answers, OPTIONS)).toMatchObject({
      status: 422,
      data: { type: 'invalid' }
    });
    expect(writer.importProject).toHaveBeenCalledOnce();
  });

  it("removes an earlier save's rows that the answers no longer make, and only those", async () => {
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
    expect(await saveSetupStep(writer as never, 'constituencies', ANSWERS, OPTIONS)).toMatchObject({ type: 'saved' });
    expect(writer.deleteCollectionRow.mock.calls.map(([table, id]) => [table, id])).toEqual([
      ['elections', 'e2'],
      ['constituency_groups', 'g1'],
      ['constituencies', 'c1']
    ]);
    expect(writer.calls).toEqual(['structure', 'delete', 'delete', 'delete']);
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
    expect(await saveSetupStep(writer as never, 'elections', ANSWERS, OPTIONS)).toMatchObject({ type: 'saved' });
    expect(writer.saveAppSettings.mock.calls.length > 0).toBe(written);
  });

  it('removes nothing when the structure is not stored', async () => {
    const writer = writerOf({ constituency_groups: [{ id: 'g1', external_id: 'whole-area' }] });
    writer.importProject.mockResolvedValueOnce({ type: 'failure' } as never);
    expect(await saveSetupStep(writer as never, 'constituencies', ANSWERS, OPTIONS)).toMatchObject({ status: 500 });
    expect(writer.deleteCollectionRow).not.toHaveBeenCalled();
  });

  it('writes nothing for answers with errors in the step or before it', async () => {
    const writer = writerOf();
    const reply = await saveSetupStep(writer as never, 'elections', { ...ANSWERS, locales: [] }, OPTIONS);
    expect(reply).toMatchObject({ status: 422, data: { type: 'invalid' } });
    expect(writer.calls).toEqual([]);
  });

  it.each(['languages', 'elections'] as const)(
    'writes nothing of the step %s over a project with content of its own',
    async (step) => {
      const writer = writerOf({}, { filled: ['organizations'] });
      const reply = await saveSetupStep(writer as never, step, ANSWERS, OPTIONS);
      expect(reply).toMatchObject({ status: 409, data: { type: 'closed' } });
      expect(writer.calls).toEqual([]);
    }
  );

  it('stops at the first refused write', async () => {
    const writer = writerOf();
    writer.getStoredSettings.mockResolvedValue({ type: 'success', settings: { results: { sections: ['candidate'] } } });
    writer.saveAppSettings.mockResolvedValueOnce({ type: 'forbidden' });
    expect(await saveSetupStep(writer as never, 'elections', ANSWERS, OPTIONS)).toMatchObject({ status: 403 });
    expect(writer.importProject).not.toHaveBeenCalled();
  });
});

describe('markStep', () => {
  it('marks a step and answers a refusal', async () => {
    const writer = writerOf();
    expect(await markStep(writer as never, 'look', true)).toEqual({ type: 'saved' });
    expect(writer.markStep).toHaveBeenCalledWith('look', true);
    writer.markStep.mockResolvedValueOnce({ type: 'forbidden' } as never);
    expect(await markStep(writer as never, 'look', false)).toMatchObject({ status: 403 });
  });
});

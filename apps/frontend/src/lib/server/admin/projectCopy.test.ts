import { describe, expect, it, vi } from 'vitest';
import { copyProject } from './projectCopy';
import type { AdminWriter, CollectionRow } from '#lib/api/adminWriter.ts';
import type { ProjectCopyPart } from './projectCopy';

const VERSION = '2026-12-24T10:00:00+00:00';

type Content = {
  locales?: Array<string>;
  rows?: Record<string, Array<CollectionRow>>;
  questions?: Array<Record<string, unknown> & { id: string; external_id: string | null }>;
  settings?: Record<string, unknown>;
  texts?: Record<string, Record<string, string>>;
};

/** A writer of a project with the content given. */
function projectWriter({ locales = ['en', 'fi'], rows = {}, questions = [], settings = {}, texts = {} }: Content) {
  function scope(table: string) {
    return (rows[table] ?? []).map(({ id, external_id }) => ({ id, external_id }));
  }
  return {
    getProjectSettings: vi.fn(async () => ({ type: 'success', project: { locales, default_locale: locales[0] } })),
    getStoredSettings: vi.fn(async () => ({ type: 'success', settings })),
    getStoredCustomization: vi.fn(async () => ({
      type: 'success',
      customization: { translationOverrides: texts },
      version: VERSION
    })),
    listCollectionRows: vi.fn(async (table: string) => ({ type: 'success', rows: structuredClone(rows[table] ?? []) })),
    listNominationRows: vi.fn(async () => ({ type: 'success', rows: [] })),
    listQuestionInterchangeRows: vi.fn(async () => ({ type: 'success', categories: [], questions, imageCount: 0 })),
    listScopeExternalIds: vi.fn(async () => ({
      type: 'success',
      elections: scope('elections'),
      constituencies: scope('constituencies')
    })),
    getQuestionAnswerCounts: vi.fn(async () => ({ type: 'success', counts: new Map() })),
    questionAnswersFit: vi.fn(async () => ({ type: 'success', fits: {} })),
    getEntityReach: vi.fn(async () => ({
      type: 'success',
      reach: { modes: { candidate: [], organization: [] }, reached: [] }
    })),
    callerMayOnProject: vi.fn(async () => true),
    importProject: vi.fn(async () => ({ type: 'imported', created: 1, updated: 0, codes: [] })),
    saveAppSettings: vi.fn(async () => ({ type: 'saved' })),
    saveTextOverrides: vi.fn(async () => ({ type: 'saved' }))
  };
}

function row(prefix: string, external_id: string | null, values: Record<string, unknown> = {}): CollectionRow {
  return { id: `${prefix}-${external_id}`, external_id, updated_at: VERSION, ...values };
}

const GROUPS = { constituency_groups: [row('from', 'towns', { name: { en: 'Towns' }, constituency_ids: [] })] };

function copy(source: object, target: object, ...parts: Array<ProjectCopyPart>) {
  return copyProject({ source: source as AdminWriter, target: target as AdminWriter, parts });
}

describe('copyProject', () => {
  it('copies the parts in their own order and leaves the source alone', async () => {
    const source = projectWriter({ rows: GROUPS, texts: { 'a.b': { en: 'Hello' } } });
    const target = projectWriter({});
    const result = await copy(source, target, 'texts', 'structure');
    expect(result.map(({ part, outcome }) => [part, outcome.type])).toEqual([
      ['structure', 'copied'],
      ['texts', 'copied']
    ]);
    const [[commit]] = target.importProject.mock.calls as unknown as Array<[{ data: Record<string, unknown> }]>;
    expect(JSON.stringify(commit)).toContain('towns');
    for (const write of ['importProject', 'saveAppSettings', 'saveTextOverrides'] as const)
      expect(source[write]).not.toHaveBeenCalled();
  });

  it('stops at the part that fails and names those it did not try', async () => {
    const source = projectWriter({ rows: GROUPS, settings: { header: { showHelp: true } } });
    const target = projectWriter({});
    target.importProject.mockResolvedValue({ type: 'changed' } as never);
    expect(await copy(source, target, 'structure', 'settings')).toEqual([
      { part: 'structure', outcome: { type: 'failed', reason: 'changed' } },
      { part: 'settings', outcome: { type: 'skipped' } }
    ]);
    expect(target.saveAppSettings).not.toHaveBeenCalled();
  });

  it('writes nothing when the target already has the rows', async () => {
    const target = projectWriter({ rows: structuredClone(GROUPS) });
    const [{ outcome }] = await copy(projectWriter({ rows: GROUPS }), target, 'structure');
    expect(outcome.type).toBe('unchanged');
    expect(target.importProject).not.toHaveBeenCalled();
  });

  it('refuses a row that has no external id', async () => {
    const source = projectWriter({ rows: { constituencies: [row('from', null, { name: { en: 'X' } })] } });
    const [{ outcome }] = await copy(source, projectWriter({}), 'structure');
    expect(outcome).toEqual({ type: 'failed', reason: 'unfit' });
  });

  it('refuses projects without a common language', async () => {
    const target = projectWriter({ locales: ['sv'] });
    const [{ outcome }] = await copy(projectWriter({}), target, 'texts');
    expect(outcome).toEqual({ type: 'failed', reason: 'languages' });
  });
});

describe('the settings', () => {
  function rows(prefix: string) {
    return {
      elections: [row(prefix, 'council')],
      constituency_groups: [row(prefix, 'towns')]
    };
  }

  it('name the target’s rows, and leave out what it does not have and what is the source’s own', async () => {
    const source = projectWriter({
      rows: rows('from'),
      questions: [{ id: 'from-taxes', external_id: 'taxes' }],
      settings: {
        access: { underMaintenance: true },
        admin: { email: 'other@example.org' },
        elections: { startFromConstituencyGroup: 'from-towns', showElectionTags: true },
        questions: { resultsPreview: { electionId: 'from-council', enabled: true } },
        results: { cardContents: { candidate: ['submatches', { question: 'from-taxes', format: 'tag' }] } }
      }
    });
    const target = projectWriter({ rows: rows('to'), settings: { elections: { disallowSelection: true } } });
    const [{ outcome }] = await copy(source, target, 'settings');
    expect(outcome).toMatchObject({ type: 'copied', references: 1 });
    expect(target.saveAppSettings).toHaveBeenCalledExactlyOnceWith(
      [{ path: ['elections'], value: { disallowSelection: true } }, { path: ['questions'] }, { path: ['results'] }],
      [
        { path: ['elections'], value: { startFromConstituencyGroup: 'to-towns', showElectionTags: true } },
        { path: ['questions'], value: { resultsPreview: { electionId: 'to-council', enabled: true } } },
        { path: ['results'], value: { cardContents: { candidate: ['submatches'] } } }
      ]
    );
  });

  it('are not saved when they are the same', async () => {
    const settings = { header: { showHelp: false } };
    const target = projectWriter({ settings });
    const [{ outcome }] = await copy(projectWriter({ settings }), target, 'settings');
    expect(outcome.type).toBe('unchanged');
    expect(target.saveAppSettings).not.toHaveBeenCalled();
  });
});

describe('the texts', () => {
  it('are copied in the target’s languages alone, and those that stay out are named', async () => {
    const source = projectWriter({
      texts: { 'a.b': { en: 'New', fi: 'Uusi' }, 'a.c': { en: 'Same' } }
    });
    const target = projectWriter({ locales: ['en'], texts: { 'a.b': { en: 'Old' }, 'a.c': { en: 'Same' } } });
    const [{ outcome }] = await copy(source, target, 'texts');
    expect(outcome).toEqual({ type: 'copied', drafts: 0, images: 0, locales: ['fi'], references: 0 });
    expect(target.saveTextOverrides).toHaveBeenCalledExactlyOnceWith(
      { 'a.b': { en: 'Old' } },
      { 'a.b': { en: 'New' } }
    );
  });

  it('are not written over a change made meanwhile', async () => {
    const target = projectWriter({});
    target.saveTextOverrides.mockResolvedValue({ type: 'changed' });
    const [{ outcome }] = await copy(projectWriter({ texts: { a: { en: 'x' } } }), target, 'texts');
    expect(outcome).toEqual({ type: 'failed', reason: 'changed' });
  });
});

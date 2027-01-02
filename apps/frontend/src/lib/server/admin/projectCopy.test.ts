import { describe, expect, it } from 'vitest';
import { categoryRow, copy, GROUPS, projectWriter, questionRow, row } from './projectCopy.testUtils';

describe('copyProject', () => {
  it('copies the parts in their own order and leaves the source alone', async () => {
    const source = projectWriter({ rows: GROUPS, texts: { 'a.b': { en: 'Hello' } } });
    const target = projectWriter({});
    const result = await copy(source, target, 'texts', 'structure');
    expect(result.map(({ part, outcome }) => [part, outcome.type])).toEqual([
      ['structure', 'copied'],
      ['texts', 'copied']
    ]);
    const [[commit]] = target.importProject.mock.calls;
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

  it('writes the settings before the organizations, which they may make contestants', async () => {
    const source = projectWriter({
      rows: { organizations: [row('from', 'greens', { name: { en: 'Greens' } })] },
      settings: { header: { showHelp: true } }
    });
    const target = projectWriter({});
    const result = await copy(source, target, 'organizations', 'settings');
    expect(result.map(({ part, outcome }) => [part, outcome.type])).toEqual([
      ['settings', 'copied'],
      ['organizations', 'copied']
    ]);
  });

  it('leaves the test parties out', async () => {
    const source = projectWriter({
      rows: {
        organizations: [
          row('from', 'greens', { name: { en: 'Greens' }, is_test: false }),
          row('from', 'invented', { name: { en: 'Invented' }, is_test: true })
        ]
      }
    });
    const target = projectWriter({});
    const [{ outcome }] = await copy(source, target, 'organizations');
    expect(outcome.type).toBe('copied');
    const [[commit]] = target.importProject.mock.calls;
    expect(commit.items.organizations).toMatchObject([{ external_id: 'greens' }]);
    expect(JSON.stringify(commit)).not.toContain('is_test');
  });

  it.each([
    ['changed', 'changed'],
    ['forbidden', 'forbidden'],
    ['contestant-limit', 'contestant-limit'],
    ['answersInvalidated', 'answered']
  ])('answers a write refused as %s by %s', async (type, reason) => {
    const target = projectWriter({});
    target.importProject.mockResolvedValue({ type } as never);
    const [{ outcome }] = await copy(projectWriter({ rows: GROUPS }), target, 'structure');
    expect(outcome).toEqual({ type: 'failed', reason });
  });

  it('answers unfit without a row for a write refused for a value', async () => {
    const target = projectWriter({});
    target.importProject.mockResolvedValue({ type: 'invalid' } as never);
    const [{ outcome }] = await copy(projectWriter({ rows: GROUPS }), target, 'structure');
    expect(outcome).toEqual({ type: 'failed', reason: 'unfit', items: [], issues: [] });
  });

  it('tells what the target cannot take', async () => {
    const source = projectWriter({
      rows: { elections: [row('from', 'council', { election_start_date: '2027-05-01' })] }
    });
    const target = projectWriter({ rows: { elections: [row('to', 'council', { election_date: '2027-04-18' })] } });
    const [{ outcome }] = await copy(source, target, 'structure');
    expect(outcome).toMatchObject({
      type: 'failed',
      reason: 'unfit',
      items: [],
      issues: [{ code: 'out_of_range', path: ['elections', 0, 'election_start_date'] }]
    });
  });

  it('refuses a row that has no external id, and names it', async () => {
    const source = projectWriter({ rows: { constituencies: [row('from', null, { name: { en: 'X' } })] } });
    const [{ outcome }] = await copy(source, projectWriter({}), 'structure');
    expect(outcome).toEqual({
      type: 'failed',
      reason: 'unfit',
      items: [{ kind: 'constituency', id: 'from-null', code: 'missing_external_id' }],
      issues: []
    });
  });

  it('refuses projects without a common language', async () => {
    const target = projectWriter({ locales: ['sv'] });
    const [{ outcome }] = await copy(projectWriter({}), target, 'texts');
    expect(outcome).toEqual({ type: 'failed', reason: 'languages' });
  });
});

describe('the questions', () => {
  function sourceOf(election_ids: Array<string>) {
    return projectWriter({
      rows: { elections: [row('from', 'council'), row('from', 'county')] },
      categories: [categoryRow('from', 'economy')],
      questions: [questionRow('from', 'taxes', 'economy', { election_ids }), questionRow('from', 'roads', 'economy')]
    });
  }
  const TARGET_ROWS = { elections: [row('to', 'council')] };

  it('stay published when one of their elections is missing', async () => {
    const target = projectWriter({ rows: TARGET_ROWS });
    const [{ outcome }] = await copy(sourceOf(['from-council', 'from-county']), target, 'questions');
    expect(outcome).toMatchObject({ type: 'copied', drafts: 0, references: 1 });
    expect(target.importProject.mock.calls[0][0].items.questions).toMatchObject([
      { external_id: 'taxes', draft: false },
      { external_id: 'roads', draft: false }
    ]);
  });

  it('arrive as drafts when all of their elections are missing', async () => {
    const target = projectWriter({ rows: TARGET_ROWS });
    const [{ outcome }] = await copy(sourceOf(['from-county']), target, 'questions');
    expect(outcome).toMatchObject({ type: 'copied', drafts: 1, references: 1 });
    expect(target.importProject.mock.calls[0][0].items.questions).toMatchObject([
      { external_id: 'taxes', draft: true },
      { external_id: 'roads', draft: false }
    ]);
  });

  it('are not counted as drafts when the target already has them', async () => {
    const target = projectWriter({
      rows: TARGET_ROWS,
      categories: [categoryRow('to', 'economy')],
      questions: [
        questionRow('to', 'taxes', 'economy', { election_ids: ['to-council'] }),
        questionRow('to', 'roads', 'economy')
      ]
    });
    const [{ outcome }] = await copy(sourceOf(['from-county']), target, 'questions');
    expect(outcome).toMatchObject({ type: 'unchanged', drafts: 0, references: 1 });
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
        analytics: { consentMode: 'required' },
        notifications: { voterApp: { show: true } },
        survey: { linkTemplate: 'https://example.org/survey', showIn: ['frontpage'] },
        testConditions: { conditions: [] },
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

  it('hold texts in the target’s languages alone, and those that stay out are named', async () => {
    const options = [
      { weight: 1, label: { en: 'Normal', fi: 'Tavallinen' } },
      { weight: 2, label: { fi: 'Tärkeä' } }
    ];
    const source = projectWriter({ settings: { matching: { questionWeights: options } } });
    const target = projectWriter({ locales: ['en'] });
    const [{ outcome }] = await copy(source, target, 'settings');
    expect(outcome).toEqual({
      type: 'copied',
      drafts: 0,
      imageCount: 0,
      unservedLocales: ['fi'],
      references: 0
    });
    expect(target.saveAppSettings).toHaveBeenCalledExactlyOnceWith(
      [{ path: ['matching'] }],
      [{ path: ['matching'], value: { questionWeights: [{ weight: 1, label: { en: 'Normal' } }, { weight: 2 }] } }]
    );
  });

  it.each([
    ['a retired setting', { retired: { enabled: true } }, undefined],
    ['a setting with a retired member', { footer: { showCredit: true, retired: true } }, undefined],
    [
      'an invalid member',
      { matching: { minimumAnswers: 3, questionWeights: [{ weight: 2 }, { weight: 3 }] } },
      { path: ['matching'], value: { minimumAnswers: 3 } }
    ]
  ])('leave out %s, which the source’s app ignores, and copy the rest', async (_, ignored, kept) => {
    const source = projectWriter({ settings: { ...ignored, header: { showHelp: true } } });
    const target = projectWriter({});
    const [{ outcome }] = await copy(source, target, 'settings');
    expect(outcome).toMatchObject({ type: 'copied', references: 0 });
    const changes = [...(kept ? [kept] : []), { path: ['header'], value: { showHelp: true } }];
    expect(target.saveAppSettings).toHaveBeenCalledExactlyOnceWith(
      changes.map(({ path }) => ({ path })),
      changes
    );
  });

  it('name the contestant limit when it refuses them', async () => {
    const target = projectWriter({});
    target.saveAppSettings.mockResolvedValue({ type: 'contestant-limit' } as never);
    const [{ outcome }] = await copy(projectWriter({ settings: { header: { showHelp: false } } }), target, 'settings');
    expect(outcome).toEqual({ type: 'failed', reason: 'contestant-limit' });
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
    expect(outcome).toEqual({ type: 'copied', drafts: 0, imageCount: 0, unservedLocales: ['fi'], references: 0 });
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

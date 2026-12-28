import { IMPORT_MAX_ITEMS, PROJECT_FORMAT } from '@openvaa/app-shared';
import { describe, expect, it, vi } from 'vitest';
import { previewCommandForProgram } from '#lib/server/commands/admin/index.ts';
import { exportProject, importProject, previewProjectImport } from './projectContent';
import type { CollectionRow } from '#lib/api/adminWriter.ts';
import type { AdminCommandContext } from '#lib/server/commands/admin/adminCommandContext.type.ts';

/** A writer whose every read or write would be a mistake. */
const untouched = new Proxy({}, { get: (_, name) => vi.fn(() => Promise.reject(new Error(String(name)))) }) as never;

describe('importProject refuses before it reads the project', () => {
  it('a document of another format', async () => {
    const outcome = await importProject(untouched, { format: 'other', version: 1 }, { locales: ['en'] });
    expect(outcome.type).toBe('invalid');
  });

  it('a document of more items than an import takes', async () => {
    const { format, version } = PROJECT_FORMAT;
    const organizations = Array.from({ length: IMPORT_MAX_ITEMS + 1 }, (_, i) => ({ external_id: `o-${i}` }));
    const outcome = await importProject(untouched, { format, version, organizations }, { locales: ['en'] });
    expect(outcome).toMatchObject({ type: 'invalid', issues: [{ code: 'out_of_range' }] });
  });

  it('a document that is no object', async () => {
    expect((await importProject(untouched, 'text', { locales: ['en'] })).type).toBe('invalid');
  });
});

const VERSION = '2026-12-24T10:00:00+00:00';

function row(external_id: string, values: Record<string, unknown> = {}): CollectionRow {
  return { id: `id-${external_id}`, external_id, updated_at: VERSION, ...values };
}

const ROWS: Record<string, Array<CollectionRow>> = {
  constituency_groups: [
    row('towns', { name: { en: 'Towns', sv: 'Städer' }, constituency_ids: ['id-north', 'id-south'] })
  ],
  constituencies: [row('north', { name: { en: 'North' } }), row('south', { name: { en: 'South' } })]
};

/** A writer of a project with one group of two constituencies and no questions or entities. */
function projectWriter() {
  return {
    listCollectionRows: vi.fn(async (table: string) => ({ type: 'success', rows: structuredClone(ROWS[table] ?? []) })),
    listNominationRows: vi.fn(async () => ({ type: 'success', rows: [] })),
    listQuestionInterchangeRows: vi.fn(async () => ({ type: 'success', categories: [], questions: [] })),
    listScopeExternalIds: vi.fn(async () => ({ type: 'success', elections: [], constituencies: [] })),
    getQuestionAnswerCounts: vi.fn(async () => ({ type: 'success', counts: {} })),
    questionAnswersFit: vi.fn(async () => ({ type: 'success', fits: {} })),
    getEntityReach: vi.fn(async () => ({
      type: 'success',
      reach: { modes: { candidate: [], organization: [] }, reached: [] }
    })),
    callerMayOnProject: vi.fn(async () => true),
    importProject: vi.fn(async () => ({ type: 'imported', created: 0, updated: 1, codes: [] }))
  };
}

const ONE_LINK = {
  format: PROJECT_FORMAT.format,
  version: PROJECT_FORMAT.version,
  constituency_groups: [{ external_id: 'towns', constituencies: ['north'] }]
};

describe('importProject over a stored project', () => {
  it('reports the links it keeps and the languages it does not show, and writes nothing', async () => {
    const writer = projectWriter();
    const outcome = await importProject(writer as never, ONE_LINK, { locales: ['en'] });
    expect(outcome).toMatchObject({ type: 'unchanged', leftOutLinks: 1 });
    const { notices } = outcome as Extract<typeof outcome, { type: 'unchanged' }>;
    expect(notices).toContainEqual({ code: 'storedUnservedLocales', params: { languages: ['sv'] } });
    expect(notices).toContainEqual(
      expect.objectContaining({ code: 'linksKept', kind: 'constituencyGroup', external_id: 'towns' })
    );
    expect(writer.importProject).not.toHaveBeenCalled();
  });

  it('removes the links when told so, and still reports how many', async () => {
    const writer = projectWriter();
    const outcome = await importProject(writer as never, ONE_LINK, { locales: ['en'], removeLinks: true });
    expect(outcome).toMatchObject({ type: 'imported', updated: 1, leftOutLinks: 1 });
    expect(writer.importProject).toHaveBeenCalledOnce();
  });

  it('reads the questions once', async () => {
    const writer = projectWriter();
    await importProject(writer as never, ONE_LINK, { locales: ['en'] });
    expect(writer.listQuestionInterchangeRows).toHaveBeenCalledOnce();
  });
});

describe('previewProjectImport', () => {
  const RENAMED = {
    format: PROJECT_FORMAT.format,
    version: PROJECT_FORMAT.version,
    constituencies: [
      { external_id: 'north', name: { en: 'Far north' } },
      { external_id: 'west', name: { en: 'West' } }
    ]
  };

  it('says what would become of each row, and writes nothing', async () => {
    const writer = projectWriter();
    const outcome = await previewProjectImport(writer as never, RENAMED, { locales: ['en'] });
    expect(outcome).toMatchObject({
      type: 'preview',
      personOnlyQuestions: [],
      answeredQuestions: [],
      leftOutLinks: 0,
      rows: [
        { kind: 'constituency', external_id: 'north', outcome: 'update' },
        { kind: 'constituency', external_id: 'west', outcome: 'create' }
      ]
    });
    expect((outcome as Extract<typeof outcome, { type: 'preview' }>).rows[0].changes).toHaveLength(1);
    expect(writer.importProject).not.toHaveBeenCalled();
  });

  it('names a category whose new type changes what stored answers mean, and does not confirm it', async () => {
    const shared = { short_name: null, info: null, election_ids: null, constituency_ids: null, entity_type: null };
    const common = { ...shared, color: null, subtype: null, custom_data: null, election_rounds: null, draft: true };
    const writer = projectWriter();
    writer.listQuestionInterchangeRows.mockResolvedValue({
      type: 'success',
      categories: [{ ...common, ...row('taxes', { name: { en: 'Taxes' }, sort_order: 0, category_type: 'opinion' }) }],
      questions: [
        {
          ...common,
          ...row('raise', { name: { en: 'Raise taxes' }, sort_order: 0, category_id: 'id-taxes', type: 'text' }),
          choices: null,
          allow_open: null,
          required: null,
          settings: null
        }
      ]
    } as never);
    writer.getQuestionAnswerCounts.mockResolvedValue({
      type: 'success',
      counts: new Map([['id-raise', { candidates: 2, organizations: 0 }]])
    } as never);
    const { format, version } = PROJECT_FORMAT;
    const retyped = { format, version, question_categories: [{ external_id: 'taxes', category_type: 'info' }] };
    expect(await previewProjectImport(writer as never, retyped, { locales: ['en'] })).toMatchObject({
      type: 'preview',
      personOnlyQuestions: ['taxes'],
      answeredQuestions: [{ kind: 'category', external_id: 'taxes', personOnly: true }],
      command: { confirmed: [] }
    });
  });

  it('gives the Command that makes the import', async () => {
    const writer = projectWriter();
    const outcome = await previewProjectImport(writer as never, RENAMED, { locales: ['en'] });
    const { command } = outcome as Extract<typeof outcome, { type: 'preview' }>;
    const context = { writer, locales: ['en'] } as unknown as AdminCommandContext;
    expect(await previewCommandForProgram('commitImport', command, context)).toMatchObject({
      type: 'success',
      data: { type: 'imported' }
    });
    expect(writer.importProject).toHaveBeenCalledOnce();
  });

  it('gives no Command when nothing would change', async () => {
    const same = { ...ONE_LINK, constituency_groups: [] };
    expect(await previewProjectImport(projectWriter() as never, same, { locales: ['en'] })).toMatchObject({
      type: 'preview',
      command: null
    });
  });

  it('answers what cannot be imported as the import does', async () => {
    const broken = { ...RENAMED, constituencies: [{ external_id: 'north', name: 5 }] };
    const writer = projectWriter() as never;
    const preview = await previewProjectImport(writer, broken, { locales: ['en'] });
    expect(preview.type).toBe('invalid');
    expect(preview).toEqual(await importProject(writer, broken, { locales: ['en'] }));
  });
});

describe('exportProject', () => {
  it('names the languages it leaves out and counts the answers it omits', async () => {
    const outcome = await exportProject(projectWriter() as never, { locales: ['en'] });
    expect(outcome).toMatchObject({ type: 'exported', unservedLocales: ['sv'], answersOmitted: 0 });
  });
});

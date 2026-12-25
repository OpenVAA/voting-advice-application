/**
 * The question reader behind the export and import actions of the Questions page: each runs the admin gate before the form is read; the export answers the whole project's canonical document or names the rows that refuse it; the check re-parses the posted patch, reads the stored rows and asks the answer-fit check only for answered questions whose type, choices or bounds change; the commit plans again on a fresh read, refuses a stale or unconfirmed plan, and sends only its own plan's items to the import RPC, answering every refusal as a code.
 *
 * @vitest-environment node
 */
import { parseImportJson, QUESTION_FORMAT } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { QuestionImportPatch, QuestionInterchange } from '@openvaa/app-shared';
import type { CheckedReply } from '#lib/admin/collections/import/importPlan.type.ts';
import type { QuestionImportContext } from '#lib/admin/questions/import/importPlan.type.ts';

const mocks = vi.hoisted(() => {
  const writer = {
    listQuestionInterchangeRows: vi.fn(),
    listScopeExternalIds: vi.fn(),
    getProjectName: vi.fn(),
    getQuestionAnswerCounts: vi.fn(),
    questionAnswersFit: vi.fn(),
    importQuestions: vi.fn()
  };
  return { writer, createAdminWriter: vi.fn(() => writer), requireAdminIdentity: vi.fn() };
});

vi.mock('#lib/api/adminWriter.ts', () => ({ createAdminWriter: mocks.createAdminWriter }));
vi.mock('#lib/server/admin/requireAdminIdentity.ts', () => ({ requireAdminIdentity: mocks.requireAdminIdentity }));

const { QUESTION_TRANSFER } = await import('#lib/admin/questions/import/questionTransfer.ts');
const { transferActions } = await import('./collectionRoutes');
const { questionReader } = await import('./questionReader');
const { getDefaultLocale, locales, setDefaultLocale } = await import('#lib/i18n/index.ts');

const ACTIONS = transferActions(
  QUESTION_TRANSFER,
  (writer, { items, versions }) => writer.importQuestions(items, versions),
  questionReader
);
type ActionName = keyof typeof ACTIONS;

const CATEGORY_ID = '11111111-1111-4111-8111-111111111111';
const LIKERT_ID = '22222222-2222-4222-8222-222222222221';
const TEXT_ID = '22222222-2222-4222-8222-222222222222';
const DRAFT_ID = '22222222-2222-4222-8222-222222222223';
const ELECTION_ID = '33333333-3333-4333-8333-333333333333';
/** Versions with microseconds, which a pass through `Date` would truncate. */
const CATEGORY_VERSION = '2026-12-15T10:00:00.100001+00:00';
const LIKERT_VERSION = '2026-12-15T10:00:00.200002+00:00';
const TEXT_VERSION = '2026-12-15T10:00:00.300003+00:00';
const DRAFT_VERSION = '2026-12-15T10:00:00.400004+00:00';

const NAME = { en: 'Economy', fi: 'Talous', sv: 'Ekonomi' };

const CATEGORY = {
  id: CATEGORY_ID,
  external_id: 'cat-economy',
  name: NAME,
  short_name: null,
  info: null,
  election_ids: [ELECTION_ID],
  constituency_ids: null,
  entity_type: null,
  sort_order: 0,
  draft: false,
  updated_at: CATEGORY_VERSION,
  category_type: 'opinion' as const,
  color: null,
  subtype: null,
  custom_data: null,
  election_rounds: null
};

function question(overrides: Record<string, unknown>) {
  return {
    short_name: null,
    info: null,
    election_ids: null,
    constituency_ids: null,
    entity_type: null,
    draft: false,
    category_id: CATEGORY_ID,
    choices: null,
    custom_data: null,
    allow_open: null,
    required: null,
    color: null,
    subtype: null,
    settings: null,
    election_rounds: null,
    ...overrides
  };
}

const LIKERT_CHOICES = [
  { id: 'c1', label: { en: 'No', fi: 'Ei', sv: 'Nej' }, normalizableValue: 1 },
  { id: 'c2', label: { en: 'Yes', fi: 'Kyllä', sv: 'Ja' }, normalizableValue: 2 }
];
const LIKERT = question({
  id: LIKERT_ID,
  external_id: 'q-likert',
  name: { en: 'Taxes should rise', fi: 'Veroja pitää nostaa', sv: 'Skatterna ska höjas' },
  sort_order: 1,
  updated_at: LIKERT_VERSION,
  type: 'singleChoiceOrdinal',
  choices: LIKERT_CHOICES
});
const TEXT = question({
  id: TEXT_ID,
  external_id: 'q-text',
  name: { en: 'Describe yourself', fi: 'Kuvaile itseäsi', sv: 'Beskriv dig' },
  sort_order: 0,
  updated_at: TEXT_VERSION,
  type: 'text'
});
const DRAFT = question({
  id: DRAFT_ID,
  external_id: 'q-draft',
  name: { en: 'Roads', fi: 'Tiet', sv: 'Vägar' },
  sort_order: 2,
  draft: true,
  updated_at: DRAFT_VERSION,
  type: 'text'
});

/** Stored as the writer reads them: questions in global key order, not grouped by category. */
const QUESTIONS = [TEXT, LIKERT, DRAFT];

function rowsRead(questions: Array<Record<string, unknown>> = QUESTIONS, categories = [CATEGORY], imageCount = 0) {
  return { type: 'success', categories, questions, imageCount };
}

/** Post an action with the given fields, recording when the gate runs and when the form is read. */
async function post(name: ActionName, fields: Record<string, string> = {}, order: Array<string> = []) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  const event = {
    fetch,
    locals: {},
    request: {
      formData: async () => {
        order.push('formData');
        return form;
      }
    }
  };
  return ACTIONS[name](event as unknown as Parameters<(typeof ACTIONS)[ActionName]>[0]);
}

/** The document the export answers for the stored rows. */
async function exported(): Promise<QuestionInterchange> {
  const reply = (await post('exportRows')) as unknown as { type: string; document: QuestionInterchange };
  if (reply.type !== 'exported') throw new Error(`Expected an export, got ${JSON.stringify(reply)}`);
  return reply.document;
}

/** The patch the browser's parse gives for a document. */
function patchOf(document: unknown): QuestionImportPatch {
  const parsed = parseImportJson(QUESTION_FORMAT, JSON.parse(JSON.stringify(document)), {
    locales: ['en', 'fi', 'sv']
  });
  if (!parsed.success) throw new Error(JSON.stringify(parsed.issues));
  return parsed.patch;
}

/** The exported document with one question's keys changed. */
async function editedPatch(externalId: string, changes: Record<string, unknown>): Promise<QuestionImportPatch> {
  const document = await exported();
  return patchOf({
    ...document,
    questions: document.questions.map((item) => (item.external_id === externalId ? { ...item, ...changes } : item))
  });
}

afterEach(() => {
  setDefaultLocale(null);
});

beforeEach(() => {
  vi.clearAllMocks();
  for (const mock of Object.values(mocks.writer)) mock.mockReset();
  mocks.requireAdminIdentity.mockReset();
  mocks.requireAdminIdentity.mockResolvedValue({ outcome: 'allowed' });
  mocks.writer.listQuestionInterchangeRows.mockResolvedValue(rowsRead());
  mocks.writer.listScopeExternalIds.mockResolvedValue({
    type: 'success',
    elections: [{ id: ELECTION_ID, external_id: 'el-2027' }],
    constituencies: []
  });
  mocks.writer.getProjectName.mockResolvedValue('Municipal election');
  mocks.writer.getQuestionAnswerCounts.mockResolvedValue({
    type: 'success',
    counts: new Map([
      [LIKERT_ID, { candidates: 3, organizations: 1 }],
      [TEXT_ID, { candidates: 0, organizations: 0 }]
    ])
  });
});

describe('the admin gate', () => {
  it.each<[ActionName, string]>([
    ['exportRows', 'unauthenticated'],
    ['checkImport', 'unauthenticated'],
    ['commitImport', 'unauthenticated'],
    ['exportRows', 'forbidden'],
    ['checkImport', 'forbidden'],
    ['commitImport', 'forbidden']
  ])('%s runs the gate before the form is read and leaves the writer uncalled when %s', async (name, outcome) => {
    const order: Array<string> = [];
    mocks.requireAdminIdentity.mockImplementation(async () => {
      order.push('gate');
      return { outcome };
    });
    expect(await post(name, { payload: '{}' }, order)).toMatchObject({
      status: outcome === 'unauthenticated' ? 401 : 403
    });
    expect(order).toEqual(['gate']);
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
  });
});

describe('exportRows', () => {
  it('answers the whole project, drafts included and grouped by category, with the image count and the project name', async () => {
    mocks.writer.listQuestionInterchangeRows.mockResolvedValue(rowsRead(QUESTIONS, [CATEGORY], 2));
    const reply = await post('exportRows');
    expect(reply).toMatchObject({
      type: 'exported',
      imageCount: 2,
      projectName: 'Municipal election'
    });
    const { document } = reply as unknown as { document: QuestionInterchange };
    expect(document.questions.map(({ external_id }) => external_id)).toEqual(['q-text', 'q-likert', 'q-draft']);
    expect(document.questions.find(({ external_id }) => external_id === 'q-draft')?.draft).toBe(true);
    expect(document.question_categories[0]).toMatchObject({ external_id: 'cat-economy', elections: ['el-2027'] });
    expect(JSON.stringify(document)).not.toContain(CATEGORY_ID);
    expect(mocks.writer.importQuestions).not.toHaveBeenCalled();
  });

  it('keeps each category together, whatever the global key order', async () => {
    const second = { ...CATEGORY, id: '11111111-1111-4111-8111-111111111112', external_id: 'cat-b', sort_order: 1 };
    const moved = { ...TEXT, category_id: second.id };
    mocks.writer.listQuestionInterchangeRows.mockResolvedValue(rowsRead([moved, LIKERT, DRAFT], [CATEGORY, second]));
    const document = await exported();
    expect(document.questions.map(({ external_id }) => external_id)).toEqual(['q-likert', 'q-draft', 'q-text']);
  });

  it('answers the project name as null when it cannot be read', async () => {
    mocks.writer.getProjectName.mockResolvedValue(null);
    expect(await post('exportRows')).toMatchObject({ type: 'exported', projectName: null });
  });

  it('names a category that refuses the export', async () => {
    const category = { ...CATEGORY, election_ids: ['x'] };
    mocks.writer.listQuestionInterchangeRows.mockResolvedValue(rowsRead(QUESTIONS, [category as typeof CATEGORY]));
    expect(await post('exportRows')).toMatchObject({
      status: 422,
      data: { type: 'refusedRows', items: [{ kind: 'category', id: CATEGORY_ID, code: 'unresolved_reference' }] }
    });
  });

  it('refuses the whole export, naming the rows, when a row has no external id or an unmapped scope id', async () => {
    mocks.writer.listQuestionInterchangeRows.mockResolvedValue(
      rowsRead([TEXT, { ...LIKERT, external_id: null }, { ...DRAFT, constituency_ids: ['x'] }])
    );
    const reply = await post('exportRows');
    expect(reply).toMatchObject({ status: 422, data: { type: 'refusedRows' } });
    expect((reply as { data: { items: unknown } }).data.items).toEqual([
      { kind: 'question', id: LIKERT_ID, code: 'missing_external_id' },
      { kind: 'question', id: DRAFT_ID, code: 'unresolved_reference' }
    ]);
    expect(reply).not.toHaveProperty('document');
  });

  it.each([
    ['rows', () => mocks.writer.listQuestionInterchangeRows.mockResolvedValue({ type: 'failure' })],
    ['scope', () => mocks.writer.listScopeExternalIds.mockResolvedValue({ type: 'failure' })]
  ])('answers 500 failed for a failed %s read', async (_label, arrange) => {
    arrange();
    expect(await post('exportRows')).toMatchObject({ status: 500, data: { type: 'failed' } });
  });
});

describe('checkImport', () => {
  it.each<[string, (patch: QuestionImportPatch) => Record<string, string>]>([
    ['no payload', () => ({})],
    ['a payload that is not JSON', () => ({ payload: '{"patch":' })],
    ['a payload without a patch', () => ({ payload: '{}' })],
    ['an extra top-level key', (patch) => ({ payload: JSON.stringify({ patch, items: {} }) })],
    [
      '5,001 items',
      (patch) => ({
        payload: JSON.stringify({
          patch: { ...patch, questions: Array.from({ length: 5001 }, () => patch.questions[0]) }
        })
      })
    ],
    [
      'a project_id key',
      (patch) => ({
        payload: JSON.stringify({
          patch: {
            ...patch,
            questions: [{ ...patch.questions[0], item: { ...patch.questions[0].item, project_id: 'x' } }]
          }
        })
      })
    ],
    [
      'a uuid reference',
      (patch) => ({
        payload: JSON.stringify({
          patch: {
            ...patch,
            questions: [{ ...patch.questions[0], item: { ...patch.questions[0].item, category: CATEGORY_ID } }]
          }
        })
      })
    ]
  ])('refuses %s with 400 invalid and reads nothing', async (_label, fields) => {
    const patch = patchOf(await exported());
    vi.clearAllMocks();
    expect(await post('checkImport', fields(patch))).toMatchObject({ status: 400, data: { type: 'invalid' } });
    expect(mocks.writer.listQuestionInterchangeRows).not.toHaveBeenCalled();
    expect(mocks.writer.questionAnswersFit).not.toHaveBeenCalled();
    expect(mocks.writer.importQuestions).not.toHaveBeenCalled();
  });

  it('answers the snapshot and the counts by external id, and asks no fits check for an unchanged file', async () => {
    const patch = patchOf(await exported());
    const reply = (await post('checkImport', { payload: JSON.stringify({ patch }) })) as Record<string, unknown>;
    expect(Object.keys(reply).sort()).toEqual(['stored', 'type']);
    const { items, context } = reply.stored as CheckedReply['stored'] & { context: QuestionImportContext };
    expect(context).toMatchObject({
      counts: {
        'q-text': { candidates: 0, organizations: 0 },
        'q-likert': { candidates: 3, organizations: 1 },
        'q-draft': null
      },
      answersFit: {},
      categories: [{ id: CATEGORY_ID, draft: false }],
      scope: { elections: { 'el-2027': ELECTION_ID }, constituencies: {} }
    });
    expect(items.question_categories).toMatchObject([{ updated_at: CATEGORY_VERSION }]);
    const position = items.questions.findIndex(({ item }) => item.external_id === 'q-likert');
    expect(items.questions[position].updated_at).toBe(LIKERT_VERSION);
    expect(Object.keys(context.editorRows[position]).sort()).toEqual(
      Object.keys(LIKERT)
        .filter((key) => !['color', 'subtype', 'settings', 'election_rounds'].includes(key))
        .sort()
    );
    expect(mocks.writer.questionAnswersFit).not.toHaveBeenCalled();
  });

  it('asks the fits check only for the answered question whose choices change, with only the changed values', async () => {
    const choices = [
      { id: 'c1', label: { en: 'No', fi: 'Ei', sv: 'Nej' }, normalizableValue: 1 },
      { id: 'c3', label: { en: 'Maybe', fi: 'Ehkä', sv: 'Kanske' }, normalizableValue: 2 }
    ];
    const document = await exported();
    const patch = patchOf({
      ...document,
      questions: document.questions.map((item) =>
        item.external_id === 'q-likert'
          ? { ...item, choices }
          : item.external_id === 'q-text'
            ? { ...item, type: 'singleChoiceCategorical', choices }
            : item.external_id === 'q-draft'
              ? { ...item, name: { en: 'Streets', fi: 'Kadut', sv: 'Gator' } }
              : item
      )
    });
    mocks.writer.questionAnswersFit.mockResolvedValue({
      type: 'success',
      fits: { 'q-likert': false, 'q-other': true }
    });
    const reply = await post('checkImport', { payload: JSON.stringify({ patch }) });
    expect(mocks.writer.questionAnswersFit).toHaveBeenCalledTimes(1);
    expect(mocks.writer.questionAnswersFit).toHaveBeenCalledWith([{ external_id: 'q-likert', choices }]);
    expect(reply).toMatchObject({ type: 'checked', stored: { context: { answersFit: { 'q-likert': false } } } });
    expect((reply as { stored: { context: QuestionImportContext } }).stored.context.answersFit).toEqual({
      'q-likert': false
    });
  });

  it('answers 500 failed when the counts or the fits check fail', async () => {
    const patch = await editedPatch('q-likert', {
      choices: [...LIKERT_CHOICES, { id: 'c3', label: { en: 'Maybe', fi: 'Ehkä', sv: 'Kanske' }, normalizableValue: 3 }]
    });
    mocks.writer.questionAnswersFit.mockResolvedValue({ type: 'failure' });
    expect(await post('checkImport', { payload: JSON.stringify({ patch }) })).toMatchObject({
      status: 500,
      data: { type: 'failed' }
    });
    mocks.writer.getQuestionAnswerCounts.mockResolvedValue({ type: 'failure' });
    expect(await post('checkImport', { payload: JSON.stringify({ patch }) })).toMatchObject({
      status: 500,
      data: { type: 'failed' }
    });
  });

  it('answers refusedRows when a stored row cannot be read in the format', async () => {
    const patch = patchOf(await exported());
    mocks.writer.listQuestionInterchangeRows.mockResolvedValue(rowsRead([{ ...TEXT, external_id: null }]));
    expect(await post('checkImport', { payload: JSON.stringify({ patch }) })).toMatchObject({
      status: 422,
      data: { type: 'refusedRows', items: [{ kind: 'question', id: TEXT_ID, code: 'missing_external_id' }] }
    });
  });
});

describe('commitImport', () => {
  const TEXT_ROW_VERSION = { kind: 'question', external_id: 'q-text', updated_at: TEXT_VERSION };
  const RENAMED = { en: 'About you', fi: 'Sinusta', sv: 'Om dig' };

  async function renamePayload(overrides: Record<string, unknown> = {}): Promise<Record<string, string>> {
    const patch = await editedPatch('q-text', { name: RENAMED });
    return { payload: JSON.stringify({ patch, versions: [TEXT_ROW_VERSION], confirmed: [], ...overrides }) };
  }

  it("sends the server plan's own items and row versions to the import RPC and answers the counts", async () => {
    const fields = await renamePayload();
    mocks.writer.importQuestions.mockResolvedValue({ type: 'imported', created: 0, updated: 1 });
    expect(await post('commitImport', fields)).toEqual({
      type: 'imported',
      created: 0,
      updated: 1
    });
    expect(mocks.writer.importQuestions).toHaveBeenCalledTimes(1);
    expect(mocks.writer.importQuestions).toHaveBeenCalledWith(
      { question_categories: [], questions: [{ external_id: 'q-text', name: RENAMED }] },
      [TEXT_ROW_VERSION]
    );
    expect(mocks.writer.questionAnswersFit).not.toHaveBeenCalled();
  });

  it('writes a new draft question and the draft category it names', async () => {
    const document = await exported();
    const patch = patchOf({
      ...document,
      questions: [
        ...document.questions,
        { external_id: 'q-new', type: 'text', category: 'cat-new', name: { en: 'New', fi: 'Uusi', sv: 'Ny' } }
      ]
    });
    const versions = [
      { kind: 'category', external_id: 'cat-new', updated_at: null },
      { kind: 'question', external_id: 'q-new', updated_at: null }
    ];
    mocks.writer.importQuestions.mockResolvedValue({ type: 'imported', created: 2, updated: 0 });
    expect(await post('commitImport', { payload: JSON.stringify({ patch, versions, confirmed: [] }) })).toEqual({
      type: 'imported',
      created: 2,
      updated: 0
    });
    const [items] = mocks.writer.importQuestions.mock.calls[0];
    expect(items.question_categories).toMatchObject([{ external_id: 'cat-new', draft: true }]);
    expect(items.questions).toMatchObject([{ external_id: 'q-new', draft: true }]);
  });

  it('never sends a tampered posted item: extra keys refuse the body before anything is read', async () => {
    const patch = await editedPatch('q-text', { name: RENAMED });
    const tampered = {
      ...patch,
      questions: patch.questions.map((entry) => ({
        ...entry,
        item: { ...entry.item, project_id: 'other', id: TEXT_ID }
      }))
    };
    for (const payload of [
      { patch: tampered, versions: [TEXT_ROW_VERSION], confirmed: [] },
      { patch, versions: [TEXT_ROW_VERSION], confirmed: [], items: { questions: [{ external_id: 'q-x' }] } },
      { patch, versions: [{ ...TEXT_ROW_VERSION, project_id: 'other' }], confirmed: [] }
    ])
      expect(await post('commitImport', { payload: JSON.stringify(payload) })).toMatchObject({
        status: 400,
        data: { type: 'invalid' }
      });
    expect(mocks.writer.importQuestions).not.toHaveBeenCalled();
  });

  it.each<[string, Record<string, unknown>]>([
    ['no payload', {}],
    ['not JSON', { payload: '[' }],
    [
      'no versions',
      { payload: JSON.stringify({ patch: { format_version: 1, question_categories: [], questions: [], notices: [] } }) }
    ],
    [
      'a confirmed id that is not text',
      {
        payload: JSON.stringify({
          patch: { format_version: 1, question_categories: [], questions: [], notices: [] },
          versions: [],
          confirmed: [1]
        })
      }
    ]
  ])('refuses %s with 400 invalid before any write', async (_label, fields) => {
    expect(await post('commitImport', fields as Record<string, string>)).toMatchObject({
      status: 400,
      data: { type: 'invalid' }
    });
    expect(mocks.writer.importQuestions).not.toHaveBeenCalled();
  });

  it.each<[string, Array<Record<string, unknown>>, number]>([
    [
      'a version differing from the stored one',
      [{ ...TEXT_ROW_VERSION, updated_at: '2026-12-15T10:00:00.3+00:00' }],
      1
    ],
    ['a missing version', [], 1],
    [
      'an extra version',
      [TEXT_ROW_VERSION, { kind: 'question', external_id: 'q-likert', updated_at: LIKERT_VERSION }],
      1
    ]
  ])('answers 409 stale for %s and makes no RPC call', async (_label, versions, count) => {
    const fields = await renamePayload({ versions });
    expect(await post('commitImport', fields)).toMatchObject({ status: 409, data: { type: 'stale', count } });
    expect(mocks.writer.importQuestions).not.toHaveBeenCalled();
  });

  it('answers 409 stale when the confirmed set differs from the semantic set, and commits when it matches', async () => {
    const patch = await editedPatch('q-likert', {
      choices: [
        { id: 'c1', label: { en: 'Never', fi: 'Ei koskaan', sv: 'Aldrig' }, normalizableValue: 1 },
        { id: 'c2', label: { en: 'Yes', fi: 'Kyllä', sv: 'Ja' }, normalizableValue: 2 }
      ]
    });
    const versions = [{ kind: 'question', external_id: 'q-likert', updated_at: LIKERT_VERSION }];
    mocks.writer.questionAnswersFit.mockResolvedValue({ type: 'success', fits: { 'q-likert': true } });
    for (const confirmed of [[], ['q-likert', 'q-text']])
      expect(await post('commitImport', { payload: JSON.stringify({ patch, versions, confirmed }) })).toMatchObject({
        status: 409,
        data: { type: 'stale' }
      });
    expect(mocks.writer.importQuestions).not.toHaveBeenCalled();
    mocks.writer.importQuestions.mockResolvedValue({ type: 'imported', created: 0, updated: 1 });
    expect(
      await post('commitImport', { payload: JSON.stringify({ patch, versions, confirmed: ['q-likert'] }) })
    ).toMatchObject({ type: 'imported' });
  });

  it('answers 422 invalid with the error row count when the fits check refuses a change', async () => {
    const patch = await editedPatch('q-likert', {
      choices: [...LIKERT_CHOICES, { id: 'c3', label: { en: 'Maybe', fi: 'Ehkä', sv: 'Kanske' }, normalizableValue: 3 }]
    });
    mocks.writer.questionAnswersFit.mockResolvedValue({ type: 'success', fits: { 'q-likert': false } });
    const payload = JSON.stringify({
      patch,
      versions: [{ kind: 'question', external_id: 'q-likert', updated_at: LIKERT_VERSION }],
      confirmed: ['q-likert']
    });
    expect(await post('commitImport', { payload })).toMatchObject({ status: 422, data: { type: 'invalid', rows: 1 } });
    expect(mocks.writer.importQuestions).not.toHaveBeenCalled();
    expect(mocks.writer.questionAnswersFit).toHaveBeenCalledTimes(1);
  });

  it('answers 400 nothing for a file that changes nothing', async () => {
    const patch = patchOf(await exported());
    expect(
      await post('commitImport', { payload: JSON.stringify({ patch, versions: [], confirmed: [] }) })
    ).toMatchObject({ status: 400, data: { type: 'nothing' } });
    expect(mocks.writer.importQuestions).not.toHaveBeenCalled();
  });

  it.each<[string, number, Record<string, unknown>]>([
    ['changed', 409, { type: 'stale' }],
    ['answersInvalidated', 422, { type: 'refusedAnswers' }],
    ['invalid', 422, { type: 'refusedInvalid' }],
    ['forbidden', 403, {}],
    ['failure', 500, { type: 'failed' }]
  ])('answers the RPC outcome %s with %d', async (type, status, data) => {
    const fields = await renamePayload();
    mocks.writer.importQuestions.mockResolvedValue({ type });
    expect(await post('commitImport', fields)).toMatchObject({ status, data });
  });

  it('answers 500 failed for a failed read', async () => {
    const fields = await renamePayload();
    mocks.writer.listScopeExternalIds.mockResolvedValue({ type: 'failure' });
    expect(await post('commitImport', fields)).toMatchObject({ status: 500, data: { type: 'failed' } });
    expect(mocks.writer.importQuestions).not.toHaveBeenCalled();
  });
});

describe('stored text in a locale the project does not serve', () => {
  const TEXT_NAME = { en: 'Describe yourself', fi: 'Kuvaile itseäsi', sv: 'Beskriv dig' };
  const DANISH_TEXT = {
    ...TEXT,
    name: { ...TEXT_NAME, da: 'Beskriv dig selv' },
    info: { en: 'Some info', da: 'Lidt info' }
  };

  beforeEach(() => {
    mocks.writer.listQuestionInterchangeRows.mockResolvedValue(rowsRead([DANISH_TEXT, LIKERT, DRAFT]));
  });

  it('exports without the unserved keys and names their locales', async () => {
    const reply = (await post('exportRows')) as unknown as {
      type: string;
      unservedLocales: unknown;
      document: QuestionInterchange;
    };
    expect(reply).toMatchObject({ type: 'exported', unservedLocales: ['da'] });
    const text = reply.document.questions.find(({ external_id }) => external_id === 'q-text');
    expect(text?.name).toEqual(TEXT_NAME);
    expect(text?.info).toEqual({ en: 'Some info' });
  });

  it('answers an empty unservedLocales list when every stored key is served', async () => {
    mocks.writer.listQuestionInterchangeRows.mockResolvedValue(rowsRead());
    expect(await post('exportRows')).toMatchObject({ type: 'exported', unservedLocales: [] });
  });

  it('still refuses a row without an external id', async () => {
    mocks.writer.listQuestionInterchangeRows.mockResolvedValue(
      rowsRead([DANISH_TEXT, { ...LIKERT, external_id: null }, DRAFT])
    );
    const reply = await post('exportRows');
    expect(reply).toMatchObject({
      status: 422,
      data: { type: 'refusedRows', items: [{ kind: 'question', id: LIKERT_ID, code: 'missing_external_id' }] }
    });
  });

  it('checks against a snapshot without the unserved keys and reports their locales', async () => {
    const patch = patchOf(await exported());
    const reply = (await post('checkImport', { payload: JSON.stringify({ patch }) })) as {
      type: string;
      stored: CheckedReply['stored'];
    };
    expect(reply.type).toBe('checked');
    expect(reply.stored.unservedLocales).toEqual(['da']);
    expect(JSON.stringify(reply.stored.items.questions.map(({ item }) => item))).not.toContain('"da"');
  });

  it('writes the stored unserved keys back into an edited name and a cleared info', async () => {
    mocks.writer.importQuestions.mockResolvedValue({ type: 'imported', created: 0, updated: 1 });
    const patch = await editedPatch('q-text', {
      name: { ...TEXT_NAME, en: 'About you' },
      info: { en: '#CLEAR' }
    });
    const versions = [{ kind: 'question', external_id: 'q-text', updated_at: TEXT_VERSION }];
    const reply = await post('commitImport', { payload: JSON.stringify({ patch, versions, confirmed: [] }) });
    expect(reply).toMatchObject({ type: 'imported', updated: 1 });
    expect(mocks.writer.importQuestions).toHaveBeenCalledWith(
      {
        question_categories: [],
        questions: [
          {
            external_id: 'q-text',
            name: { ...TEXT_NAME, en: 'About you', da: 'Beskriv dig selv' },
            info: { da: 'Lidt info' }
          }
        ]
      },
      versions
    );
  });
  it('writes a plain-string choice label back under the default locale of the request', async () => {
    const fallback = getDefaultLocale();
    const other = locales.find((locale) => locale !== fallback && ['en', 'fi', 'sv'].includes(locale));
    expect(other).toBeDefined();
    setDefaultLocale(other);
    const choices = [LIKERT_CHOICES[0], { ...LIKERT_CHOICES[1], label: { ...LIKERT_CHOICES[1].label, da: 'Ja da' } }];
    mocks.writer.listQuestionInterchangeRows.mockResolvedValue(rowsRead([TEXT, { ...LIKERT, choices }, DRAFT]));
    mocks.writer.questionAnswersFit.mockResolvedValue({ type: 'success', fits: { 'q-likert': true } });
    mocks.writer.importQuestions.mockResolvedValue({ type: 'imported', created: 0, updated: 1 });
    const patch = await editedPatch('q-likert', {
      choices: [LIKERT_CHOICES[0], { ...LIKERT_CHOICES[1], label: 'Joo' }]
    });
    const versions = [{ kind: 'question', external_id: 'q-likert', updated_at: LIKERT_VERSION }];
    const reply = await post('commitImport', {
      payload: JSON.stringify({ patch, versions, confirmed: ['q-likert'] })
    });
    expect(reply).toMatchObject({ type: 'imported' });
    const [items] = mocks.writer.importQuestions.mock.calls[0];
    expect(items.questions[0].choices[1].label).toEqual({ [other!]: 'Joo', da: 'Ja da' });
  });
});

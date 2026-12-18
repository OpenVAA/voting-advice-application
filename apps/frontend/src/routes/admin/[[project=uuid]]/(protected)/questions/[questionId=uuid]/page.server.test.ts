/**
 * The question editor page's load and `save` action: no read for a user the protected layout does not admit; the question, the categories, the answer counts and the scope choices as the editor's server logic and the scope read give them, or a 404 or a logged 500; a save that runs the admin gate before the form is read, hands the question id, the project locales and the scope choices to the editor's save, and answers its reply as the body or as a failure with that status, the body unchanged.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as AppShared from '@openvaa/app-shared';
import type * as QuestionEditor from '#lib/server/admin/questionEditor.ts';

const mocks = vi.hoisted(() => {
  const writer = {
    getQuestionForEditor: vi.fn(),
    listQuestionCategories: vi.fn(),
    questionAnswerCounts: vi.fn(),
    saveQuestion: vi.fn()
  };
  return {
    writer,
    createAdminWriter: vi.fn(() => writer),
    requireAdminIdentity: vi.fn(),
    loadQuestionEditor: vi.fn(),
    saveQuestionEdit: vi.fn(),
    readScopeChoices: vi.fn(),
    logError: vi.fn()
  };
});

vi.mock('#lib/api/adminWriter.ts', () => ({ createAdminWriter: mocks.createAdminWriter }));
vi.mock('#lib/server/admin/requireAdminIdentity.ts', () => ({ requireAdminIdentity: mocks.requireAdminIdentity }));
vi.mock('#lib/server/admin/questionEditor.ts', () => ({
  loadQuestionEditor: mocks.loadQuestionEditor,
  saveQuestionEdit: mocks.saveQuestionEdit
}));
vi.mock('../scopeChoices.server', () => ({ readScopeChoices: mocks.readScopeChoices }));
vi.mock('@openvaa/app-shared', async (importOriginal) => {
  const original = await importOriginal<typeof AppShared>();
  return { ...original, log: { ...original.log, error: mocks.logError } };
});

const { actions, load } = await import('./+page.server');
const { projectLocales } = await import('#lib/admin/questions/readinessMessages.ts');
const { t } = await import('#lib/i18n/index.ts');
const { setDefaultLocale, setProjectLocales } = await import('#lib/i18n/init.ts');
const { runInI18nScope } = await import('#lib/server/i18n/requestScope.ts');
const editor = await vi.importActual<typeof QuestionEditor>('#lib/server/admin/questionEditor.ts');

const QUESTION_ID = '22222222-2222-4222-8222-222222222222';
const CATEGORY_ID = '11111111-1111-4111-8111-111111111111';
const ELECTION_ID = '44444444-4444-4444-8444-444444444444';
const CONSTITUENCY_ID = '66666666-6666-4666-8666-666666666666';
const VERSION = '2026-12-14T10:00:00.123456+00:00';
const NEW_VERSION = '2026-12-14T10:05:00.654321+00:00';

const QUESTION = {
  id: QUESTION_ID,
  external_id: 'question-abcdefghij',
  name: { en: 'Should taxes rise? Secret row text' },
  short_name: null,
  info: null,
  election_ids: null,
  constituency_ids: null,
  entity_type: null,
  sort_order: 2,
  draft: true,
  updated_at: VERSION,
  category_id: CATEGORY_ID,
  type: 'text',
  choices: null,
  custom_data: null,
  allow_open: null,
  required: null
};

const CATEGORIES = [
  {
    id: CATEGORY_ID,
    external_id: 'category-abcdefghij',
    name: { en: 'Economy' },
    short_name: null,
    info: null,
    election_ids: null,
    constituency_ids: null,
    entity_type: null,
    sort_order: 1,
    draft: true,
    updated_at: VERSION,
    category_type: 'opinion'
  }
];

const COUNTS = { candidates: 3, parties: 1 };
const CHOICES = {
  elections: [{ id: ELECTION_ID, name: 'Kuntavaalit', constituencyIds: [CONSTITUENCY_ID] }],
  constituencies: [{ id: CONSTITUENCY_ID, name: 'Helsinki' }]
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireAdminIdentity.mockResolvedValue({ outcome: 'allowed' });
  mocks.loadQuestionEditor.mockResolvedValue({
    type: 'ok',
    question: QUESTION,
    categories: CATEGORIES,
    counts: COUNTS,
    initialCategoryId: null
  });
  mocks.readScopeChoices.mockResolvedValue(CHOICES);
  mocks.saveQuestionEdit.mockResolvedValue({
    status: 200,
    body: { type: 'saved', version: NEW_VERSION, movedTo: null }
  });
});

function runLoad(admitted = true) {
  const event = { fetch, locals: {}, params: { questionId: QUESTION_ID }, parent: async () => ({ admitted }) };
  return load(event as unknown as Parameters<typeof load>[0]);
}

/** Post `save`, recording when the gate runs and when the form is read. */
async function save(order: Array<string> = [], entries: Record<string, string> = { 'name.en': 'Should taxes rise?' }) {
  const form = new FormData();
  form.append('expectedVersion', VERSION);
  for (const [key, value] of Object.entries(entries)) form.append(key, value);
  const event = {
    fetch,
    locals: {},
    params: { questionId: QUESTION_ID },
    request: {
      formData: async () => {
        order.push('formData');
        return form;
      }
    }
  };
  return { form, result: await actions.save(event as unknown as Parameters<typeof actions.save>[0]) };
}

/** Run a callback inside an i18n scope holding a project's default and offered locales. */
function inProject<TResult>(defaultLocale: string, locales: Array<string> | null, callback: () => TResult): TResult {
  return runInI18nScope({ overrides: {} }, () => {
    setDefaultLocale(defaultLocale);
    setProjectLocales(locales);
    return callback();
  });
}

describe('question editor load', () => {
  it('not admitted → nothing, and no writer and no read', async () => {
    expect(await runLoad(false)).toEqual({
      question: null,
      categories: [],
      counts: null,
      elections: [],
      constituencies: []
    });
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
    expect(mocks.loadQuestionEditor).not.toHaveBeenCalled();
    expect(mocks.readScopeChoices).not.toHaveBeenCalled();
  });

  it('answers the question as read, the categories, the counts and the scope choices, and no session', async () => {
    const data = await runLoad();
    expect(data).toEqual({ question: QUESTION, categories: CATEGORIES, counts: COUNTS, ...CHOICES });
    expect(data.question?.updated_at).toBe(VERSION);
    expect(Object.keys(data).sort()).toEqual(['categories', 'constituencies', 'counts', 'elections', 'question']);
    expect(mocks.loadQuestionEditor).toHaveBeenCalledWith({
      writer: mocks.writer,
      questionId: QUESTION_ID,
      categoryParam: null
    });
  });

  it('counts that could not be read load as null', async () => {
    mocks.loadQuestionEditor.mockResolvedValue({
      type: 'ok',
      question: QUESTION,
      categories: CATEGORIES,
      counts: null,
      initialCategoryId: null
    });
    expect((await runLoad()).counts).toBeNull();
  });

  it('not found → 404 with the catalogue message', async () => {
    mocks.loadQuestionEditor.mockResolvedValue({ type: 'not-found' });
    await expect(runLoad()).rejects.toMatchObject({ status: 404, body: { message: t('error.404') } });
  });

  it('a failed read or no scope choices → 500, logged without any row text', async () => {
    mocks.loadQuestionEditor.mockResolvedValueOnce({ type: 'failure' });
    await expect(runLoad()).rejects.toMatchObject({ status: 500, body: { message: t('error.500') } });
    mocks.readScopeChoices.mockResolvedValueOnce(null);
    await expect(runLoad()).rejects.toMatchObject({ status: 500 });
    expect(mocks.logError).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(mocks.logError.mock.calls)).not.toContain('Secret row text');
    expect(JSON.stringify(mocks.logError.mock.calls)).not.toContain(QUESTION_ID);
  });
});

describe('question editor save', () => {
  it('runs the admin gate before the form is read and answers 401 without a writer or a save', async () => {
    const order: Array<string> = [];
    mocks.requireAdminIdentity.mockImplementation(async () => {
      order.push('gate');
      return { outcome: 'unauthenticated' };
    });
    expect((await save(order)).result).toMatchObject({ status: 401 });
    expect(order).toEqual(['gate']);
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
    expect(mocks.saveQuestionEdit).not.toHaveBeenCalled();
  });

  it('a caller who is not an admin → 403 and no save', async () => {
    mocks.requireAdminIdentity.mockResolvedValue({ outcome: 'forbidden' });
    expect((await save()).result).toMatchObject({ status: 403 });
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
    expect(mocks.saveQuestionEdit).not.toHaveBeenCalled();
  });

  it('passes the question id, the posted form, the project locales and the scope choices, and answers a 200 reply as its body', async () => {
    const { form, result } = await save();
    expect(result).toEqual({ type: 'saved', version: NEW_VERSION, movedTo: null });
    const locales = projectLocales();
    expect(mocks.saveQuestionEdit).toHaveBeenCalledWith({
      writer: mocks.writer,
      id: QUESTION_ID,
      form,
      locales,
      defaultLocale: locales[0],
      scope: CHOICES
    });
  });

  it("hands the save the requesting project's locales, its default first", async () => {
    await inProject('fi', ['fi', 'en'], () => save());
    await inProject('en', null, () => save());
    const [[subset], [pool]] = mocks.saveQuestionEdit.mock.calls;
    expect(subset).toMatchObject({ locales: ['fi', 'en'], defaultLocale: 'fi' });
    expect(pool).toMatchObject({ locales: ['en', 'fi', 'sv'], defaultLocale: 'en' });
  });

  it("keeps a stored name in a locale outside the project's when saving the others", async () => {
    mocks.saveQuestionEdit.mockImplementation(editor.saveQuestionEdit);
    mocks.writer.getQuestionForEditor.mockResolvedValue({
      type: 'success',
      question: { ...QUESTION, name: { en: 'Taxes', fi: 'Verot', sv: 'Skatter' } }
    });
    mocks.writer.listQuestionCategories.mockResolvedValue({ type: 'success', categories: CATEGORIES });
    mocks.writer.questionAnswerCounts.mockResolvedValue({ type: 'failure' });
    mocks.writer.saveQuestion.mockResolvedValue({ type: 'saved', version: NEW_VERSION });
    const entries = {
      'name.fi': 'Verot nousevat',
      'name.en': 'Taxes',
      'name.sv': '',
      'short_name.fi': '',
      'short_name.en': '',
      'info.fi': '',
      'info.en': '',
      type: 'text',
      category_id: CATEGORY_ID,
      'settings.maxlength': ''
    };
    const { result } = await inProject('fi', ['fi', 'en'], () => save([], entries));
    expect(result).toEqual({ type: 'saved', version: NEW_VERSION, movedTo: null });
    const [, changes] = mocks.writer.saveQuestion.mock.calls[0];
    expect(changes.name).toEqual({ en: 'Taxes', fi: 'Verot nousevat', sv: 'Skatter' });
  });

  it('a save into another category answers the category it moved to', async () => {
    mocks.saveQuestionEdit.mockResolvedValue({
      status: 200,
      body: { type: 'saved', version: NEW_VERSION, movedTo: CATEGORY_ID }
    });
    expect((await save()).result).toEqual({ type: 'saved', version: NEW_VERSION, movedTo: CATEGORY_ID });
  });

  it.each([
    [400, { type: 'malformed' }],
    [422, { type: 'invalid', errors: [{ field: 'name', code: 'nameMissing' }], values: {} }],
    [409, { type: 'changed', current: { ...QUESTION, updated_at: NEW_VERSION }, counts: COUNTS }],
    [409, { type: 'confirm', changes: [{ code: 'type' }], counts: null }],
    [409, { type: 'refused', reason: 'answers' }],
    [400, { type: 'refused', reason: 'invalid' }],
    [403, { type: 'refused', reason: 'forbidden' }],
    [404, { type: 'refused', reason: 'not-found' }],
    [500, { type: 'refused', reason: 'failure' }]
  ])('a %i reply is a failure with that status and the body unchanged (%j)', async (status, body) => {
    mocks.saveQuestionEdit.mockResolvedValue({ status, body });
    expect((await save()).result).toEqual({ status, data: body });
  });

  it('no scope choices → 500 refused, logged, and no save', async () => {
    mocks.readScopeChoices.mockResolvedValue(null);
    expect((await save()).result).toEqual({ status: 500, data: { type: 'refused', reason: 'failure' } });
    expect(mocks.saveQuestionEdit).not.toHaveBeenCalled();
    expect(mocks.logError).toHaveBeenCalledTimes(1);
  });
});

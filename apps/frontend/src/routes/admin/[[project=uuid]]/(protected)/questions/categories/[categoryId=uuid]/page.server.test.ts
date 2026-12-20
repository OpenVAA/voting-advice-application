/**
 * The category page's load and `save` action: no read for a user the protected layout does not admit; the category exactly as the writer read it and its answer total, or a 404; a save that runs the admin gate before the form is read, refuses a missing version and an invalid form before any write, refuses a stale version with the current row, refuses a published category the save would leave not ready, asks for a type change to be confirmed against the answer counts it reads itself, writes only the changed columns with the version the form sent, and answers every outcome as a code.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const getQuestionCategory = vi.fn();
  const getQuestionAnswerCounts = vi.fn();
  const updateQuestionCategory = vi.fn();
  const getElectionData = vi.fn();
  const getConstituencyData = vi.fn();
  const requireAdminIdentity = vi.fn();
  return {
    getQuestionCategory,
    getQuestionAnswerCounts,
    updateQuestionCategory,
    getElectionData,
    getConstituencyData,
    requireAdminIdentity,
    createAdminWriter: vi.fn(() => ({ getQuestionCategory, getQuestionAnswerCounts, updateQuestionCategory })),
    createDataProvider: vi.fn(() => ({ getElectionData, getConstituencyData }))
  };
});

vi.mock('#lib/api/adminWriter.ts', () => ({ createAdminWriter: mocks.createAdminWriter }));
vi.mock('#lib/api/dataProvider.ts', () => ({ createDataProvider: mocks.createDataProvider }));
vi.mock('#lib/server/admin/requireAdminIdentity.ts', () => ({ requireAdminIdentity: mocks.requireAdminIdentity }));
vi.mock('#lib/paraglide/runtime.js', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getLocale: () => 'en'
}));

const { actions, load } = await import('./+page.server');
const { t } = await import('#lib/i18n/index.ts');
const { setDefaultLocale, setProjectLocales } = await import('#lib/i18n/init.ts');
const { runInI18nScope } = await import('#lib/server/i18n/requestScope.ts');

/** Run a callback inside an i18n scope holding a project's default and offered locales. */
function inProject<TResult>(defaultLocale: string, locales: Array<string> | null, callback: () => TResult): TResult {
  return runInI18nScope({ overrides: {} }, () => {
    setDefaultLocale(defaultLocale);
    setProjectLocales(locales);
    return callback();
  });
}

const CATEGORY_ID = '11111111-1111-4111-8111-111111111111';
const QUESTION_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_QUESTION_ID = '33333333-3333-4333-8333-333333333333';
const ELECTION_ID = '44444444-4444-4444-8444-444444444444';
const GROUP_ID = '55555555-5555-4555-8555-555555555555';
const CONSTITUENCY_ID = '66666666-6666-4666-8666-666666666666';
const VERSION = '2026-12-14T10:00:00.123456+00:00';
const NEW_VERSION = '2026-12-14T10:05:00.654321+00:00';

const ELECTIONS = [{ id: ELECTION_ID, name: 'Kuntavaalit', constituencyGroupIds: [GROUP_ID] }];
const CONSTITUENCIES = {
  groups: [{ id: GROUP_ID, name: 'Kunnat', constituencyIds: [CONSTITUENCY_ID] }],
  constituencies: [{ id: CONSTITUENCY_ID, name: 'Helsinki' }]
};

function storedCategory(overrides: Record<string, unknown> = {}) {
  return {
    id: CATEGORY_ID,
    external_id: 'category-abcdefghij',
    name: { en: 'Economy', fi: 'Talous', sv: 'Ekonomi', da: 'Økonomi' },
    short_name: null,
    info: null,
    election_ids: null,
    constituency_ids: null,
    entity_type: null,
    sort_order: 2,
    draft: true,
    updated_at: VERSION,
    category_type: 'opinion',
    ...overrides
  };
}

const QUESTIONS = [{ id: QUESTION_ID }, { id: OTHER_QUESTION_ID }];

beforeEach(() => {
  vi.clearAllMocks();
  for (const mock of [mocks.getQuestionCategory, mocks.updateQuestionCategory, mocks.requireAdminIdentity])
    mock.mockReset();
  mocks.requireAdminIdentity.mockResolvedValue({ outcome: 'allowed' });
  mocks.getQuestionCategory.mockResolvedValue({ type: 'success', category: storedCategory(), questions: QUESTIONS });
  mocks.getQuestionAnswerCounts.mockResolvedValue({
    type: 'success',
    counts: new Map([
      [QUESTION_ID, { candidates: 3, organizations: 1 }],
      [OTHER_QUESTION_ID, { candidates: 2, organizations: 0 }],
      ['77777777-7777-4777-8777-777777777777', { candidates: 50, organizations: 5 }]
    ])
  });
  mocks.updateQuestionCategory.mockResolvedValue({ type: 'saved', version: NEW_VERSION });
  mocks.getElectionData.mockResolvedValue(ELECTIONS);
  mocks.getConstituencyData.mockResolvedValue(CONSTITUENCIES);
});

function runLoad(admitted = true) {
  const event = { fetch, locals: {}, params: { categoryId: CATEGORY_ID }, parent: async () => ({ admitted }) };
  return load(event as unknown as Parameters<typeof load>[0]);
}

/** The form the page posts for the stored category, with the given changes. */
function formFields(extra: Record<string, string | Array<string>> = {}): Record<string, string | Array<string>> {
  return {
    expectedVersion: VERSION,
    'name.en': 'Economy',
    'name.fi': 'Talous',
    'name.sv': 'Ekonomi',
    'short_name.en': '',
    'short_name.fi': '',
    'short_name.sv': '',
    'info.en': '',
    'info.fi': '',
    'info.sv': '',
    category_type: 'opinion',
    ...extra
  };
}

/** Post `save`, recording when the gate runs and when the form is read. */
async function save(fields: Record<string, string | Array<string>>, order: Array<string> = []) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields))
    for (const item of Array.isArray(value) ? value : [value]) form.append(key, item);
  const event = {
    fetch,
    locals: {},
    params: { categoryId: CATEGORY_ID },
    request: {
      formData: async () => {
        order.push('formData');
        return form;
      }
    }
  };
  return actions.save(event as unknown as Parameters<typeof actions.save>[0]);
}

describe('category load', () => {
  it('not admitted → no call and no category', async () => {
    expect(await runLoad(false)).toEqual({ category: null, answerTotal: null });
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
    expect(mocks.createDataProvider).not.toHaveBeenCalled();
  });

  it('answers the category as read, its microsecond version byte-identical, and the answer total of its questions, reading no scope choices', async () => {
    const data = await runLoad();
    expect(data).toEqual({ category: storedCategory(), answerTotal: 6 });
    expect(data.category?.updated_at).toBe(VERSION);
    expect(mocks.getQuestionCategory).toHaveBeenCalledWith(CATEGORY_ID);
    expect(mocks.createDataProvider).not.toHaveBeenCalled();
  });

  it('an empty category has an answer total of 0', async () => {
    mocks.getQuestionCategory.mockResolvedValue({ type: 'success', category: storedCategory(), questions: [] });
    expect((await runLoad()).answerTotal).toBe(0);
  });

  it('failed counts → answerTotal null and the page still loads; a question without a count has no answers', async () => {
    mocks.getQuestionAnswerCounts.mockResolvedValueOnce({ type: 'failure' });
    const failed = await runLoad();
    expect(failed.answerTotal).toBeNull();
    expect(failed.category).toEqual(storedCategory());
    mocks.getQuestionAnswerCounts.mockResolvedValueOnce({
      type: 'success',
      counts: new Map([[QUESTION_ID, { candidates: 3, organizations: 1 }]])
    });
    expect((await runLoad()).answerTotal).toBe(4);
  });

  it('not found → 404 with the catalogue message', async () => {
    mocks.getQuestionCategory.mockResolvedValue({ type: 'not-found' });
    await expect(runLoad()).rejects.toMatchObject({ status: 404, body: { message: t('error.404') } });
  });

  it('a failed category read → 500', async () => {
    mocks.getQuestionCategory.mockResolvedValueOnce({ type: 'failure' });
    await expect(runLoad()).rejects.toMatchObject({ status: 500, body: { message: t('error.500') } });
  });
});

describe('category save', () => {
  it('runs the admin gate before the form is read and answers 401 without reading it or writing', async () => {
    const order: Array<string> = [];
    mocks.requireAdminIdentity.mockImplementation(async () => {
      order.push('gate');
      return { outcome: 'unauthenticated' };
    });
    expect(await save(formFields(), order)).toMatchObject({ status: 401 });
    expect(order).toEqual(['gate']);
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
    expect(mocks.updateQuestionCategory).not.toHaveBeenCalled();
  });

  it('a forbidden caller → 403 and no write', async () => {
    mocks.requireAdminIdentity.mockResolvedValue({ outcome: 'forbidden' });
    expect(await save(formFields())).toMatchObject({ status: 403 });
    expect(mocks.updateQuestionCategory).not.toHaveBeenCalled();
  });

  it('a missing or blank expectedVersion → 400 before any read', async () => {
    for (const expectedVersion of [undefined, ' ']) {
      const fields = formFields();
      if (expectedVersion === undefined) delete fields.expectedVersion;
      else fields.expectedVersion = expectedVersion;
      expect(await save(fields)).toMatchObject({ status: 400 });
    }
    expect(mocks.getQuestionCategory).not.toHaveBeenCalled();
    expect(mocks.updateQuestionCategory).not.toHaveBeenCalled();
  });

  it('an invalid form → 422 with the codes and values, and nothing written', async () => {
    const result = await save(formFields({ 'name.en': '', category_type: 'default' }));
    expect(result).toMatchObject({
      status: 422,
      data: {
        type: 'invalid',
        errors: [
          { field: 'name', code: 'nameMissing' },
          { field: 'category_type', code: 'invalidType' }
        ],
        values: { category_type: 'default' }
      }
    });
    expect(mocks.updateQuestionCategory).not.toHaveBeenCalled();
  });

  it('writes only the changed columns with the version the form sent, untouched', async () => {
    const result = await save(
      formFields({ 'name.fi': 'Talous ja työ', category_type: 'info', election_ids: [ELECTION_ID], confirmed: 'true' })
    );
    expect(result).toEqual({ type: 'saved', version: NEW_VERSION });
    expect(mocks.updateQuestionCategory).toHaveBeenCalledTimes(1);
    expect(mocks.updateQuestionCategory).toHaveBeenCalledWith(
      CATEGORY_ID,
      {
        name: { en: 'Economy', fi: 'Talous ja työ', sv: 'Ekonomi', da: 'Økonomi' },
        category_type: 'info',
        election_ids: [ELECTION_ID]
      },
      VERSION
    );
  });

  it("edits exactly the requesting project's locales and keeps a stored name outside them", async () => {
    await inProject('fi', ['fi', 'en'], () => save(formFields({ 'name.fi': 'Talous ja verot', 'name.sv': '' })));
    await inProject('en', null, () => save(formFields({ 'name.fi': 'Talous ja verot', 'name.sv': '' })));
    const [[, subset], [, pool]] = mocks.updateQuestionCategory.mock.calls;
    expect(subset.name).toEqual({ en: 'Economy', fi: 'Talous ja verot', sv: 'Ekonomi', da: 'Økonomi' });
    expect(pool.name).toEqual({ en: 'Economy', fi: 'Talous ja verot', da: 'Økonomi' });
  });

  it('a type change of a category with answers, not confirmed → 409 confirm with the total read at save, and no write', async () => {
    expect(await save(formFields({ category_type: 'info' }))).toEqual({
      status: 409,
      data: { type: 'confirm', total: 6 }
    });
    mocks.getQuestionAnswerCounts.mockResolvedValueOnce({ type: 'failure' });
    expect(await save(formFields({ category_type: 'info' }))).toEqual({
      status: 409,
      data: { type: 'confirm', total: null }
    });
    expect(mocks.updateQuestionCategory).not.toHaveBeenCalled();
  });

  it('a type change of a category whose questions have no answers is written unasked', async () => {
    mocks.getQuestionCategory.mockResolvedValue({ type: 'success', category: storedCategory(), questions: [] });
    expect(await save(formFields({ category_type: 'info' }))).toEqual({ type: 'saved', version: NEW_VERSION });
  });

  it('a published category the save would leave not ready → 422 notReady and no write; a draft one is written', async () => {
    const question = {
      id: QUESTION_ID,
      name: { en: 'Taxes' },
      short_name: null,
      info: null,
      type: 'text',
      choices: null,
      draft: false
    };
    mocks.getQuestionCategory.mockResolvedValue({
      type: 'success',
      category: storedCategory({ draft: false }),
      questions: [question]
    });
    expect(await save(formFields({ 'name.sv': '' }))).toEqual({
      status: 422,
      data: {
        type: 'notReady',
        reasons: [
          { code: 'nameMissing', locales: ['sv'] },
          { code: 'questionsNotReady', questionIds: [QUESTION_ID] }
        ],
        questionNames: { [QUESTION_ID]: { en: 'Taxes' } }
      }
    });
    expect(mocks.updateQuestionCategory).not.toHaveBeenCalled();

    mocks.getQuestionCategory.mockResolvedValue({ type: 'success', category: storedCategory(), questions: [question] });
    expect(await save(formFields({ 'name.sv': '' }))).toEqual({ type: 'saved', version: NEW_VERSION });
  });

  it('no change → saved with the stored version and no write', async () => {
    expect(await save(formFields())).toEqual({ type: 'saved', version: VERSION });
    expect(mocks.updateQuestionCategory).not.toHaveBeenCalled();
  });

  it('a version older than the stored row → 409 with the current row and no write', async () => {
    const current = storedCategory({ updated_at: NEW_VERSION, name: { en: 'Money' } });
    mocks.getQuestionCategory.mockResolvedValue({ type: 'success', category: current, questions: [] });
    expect(await save(formFields({ 'name.fi': 'Raha' }))).toMatchObject({
      status: 409,
      data: { type: 'changed', current }
    });
    expect(mocks.updateQuestionCategory).not.toHaveBeenCalled();
  });

  it('a write refused as changed → re-read → 409 with the current row', async () => {
    const current = storedCategory({ updated_at: NEW_VERSION });
    mocks.getQuestionCategory
      .mockResolvedValueOnce({ type: 'success', category: storedCategory(), questions: [] })
      .mockResolvedValueOnce({ type: 'success', category: current, questions: [] });
    mocks.updateQuestionCategory.mockResolvedValue({ type: 'changed' });
    expect(await save(formFields({ 'name.fi': 'Raha' }))).toMatchObject({
      status: 409,
      data: { type: 'changed', current }
    });
    expect(mocks.getQuestionCategory).toHaveBeenCalledTimes(2);
  });

  it('not found → 404; a failed read → 500', async () => {
    mocks.getQuestionCategory.mockResolvedValueOnce({ type: 'not-found' });
    expect(await save(formFields())).toMatchObject({ status: 404, data: { type: 'refused', reason: 'not-found' } });
    mocks.getQuestionCategory.mockResolvedValueOnce({ type: 'failure' });
    expect(await save(formFields())).toMatchObject({ status: 500 });
  });

  it('a forbidden write → 403; a failed write → 500', async () => {
    mocks.updateQuestionCategory.mockResolvedValueOnce({ type: 'forbidden' });
    expect(await save(formFields({ 'name.fi': 'Raha' }))).toMatchObject({ status: 403 });
    mocks.updateQuestionCategory.mockResolvedValueOnce({ type: 'failure' });
    expect(await save(formFields({ 'name.fi': 'Raha' }))).toMatchObject({ status: 500 });
  });

  it('a failed election read → 500 and nothing written', async () => {
    mocks.getElectionData.mockRejectedValue(new Error('down'));
    expect(await save(formFields({ 'name.fi': 'Raha' }))).toMatchObject({ status: 500 });
    expect(mocks.updateQuestionCategory).not.toHaveBeenCalled();
  });
});

/**
 * The new-question page's load and `save` action, through the editor's real server logic over a fake writer: no read for a user the protected layout does not admit; the project's categories and the category named by `category`, preselected only when it is one of the project's; a 500 when the categories cannot be read; a save that runs the admin gate before the form is read, requires the name in the default locale of its own request, creates the question with only the form's own columns and redirects to its editor with `?created=1`, and answers every other reply as a failure with its status, the body unchanged.
 *
 * @vitest-environment node
 */
import { isRedirect } from '@sveltejs/kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as AppShared from '@openvaa/app-shared';

const mocks = vi.hoisted(() => {
  const writer = { listQuestionCategories: vi.fn(), createQuestion: vi.fn() };
  return {
    writer,
    createAdminWriter: vi.fn(() => writer),
    requireAdminIdentity: vi.fn(),
    readScopeChoices: vi.fn(),
    logError: vi.fn()
  };
});

vi.mock('#lib/api/adminWriter.ts', () => ({ createAdminWriter: mocks.createAdminWriter }));
vi.mock('#lib/server/admin/requireAdminIdentity.ts', () => ({ requireAdminIdentity: mocks.requireAdminIdentity }));
vi.mock('../scopeChoices.server', () => ({ readScopeChoices: mocks.readScopeChoices }));
vi.mock('#lib/paraglide/runtime.js', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getLocale: () => 'en'
}));
vi.mock('@openvaa/app-shared', async (importOriginal) => {
  const original = await importOriginal<typeof AppShared>();
  return { ...original, log: { ...original.log, error: mocks.logError } };
});

const { actions, load } = await import('./+page.server');
const { projectLocales } = await import('#lib/admin/utils/localeNames.ts');
const { t } = await import('#lib/i18n/index.ts');
const { setDefaultLocale, setProjectLocales } = await import('#lib/i18n/init.ts');
const { runInI18nScope } = await import('#lib/server/i18n/requestScope.ts');

/** Run a callback inside an i18n scope holding a project's default and offered locales. */
function inProject<TResult>(defaultLocale: string, offered: Array<string> | null, callback: () => TResult): TResult {
  return runInI18nScope({ overrides: {} }, () => {
    setDefaultLocale(defaultLocale);
    setProjectLocales(offered);
    return callback();
  });
}

const QUESTION_ID = '22222222-2222-4222-8222-222222222222';
const CATEGORY_ID = '11111111-1111-4111-8111-111111111111';
const ELECTION_ID = '44444444-4444-4444-8444-444444444444';
const CONSTITUENCY_ID = '66666666-6666-4666-8666-666666666666';
const FOREIGN_ID = '99999999-9999-4999-8999-999999999999';
const VERSION = '2026-12-14T10:00:00.123456+00:00';
const OTHER_PROJECT_ID = '00000000-0000-0000-0000-000000000002';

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

const CHOICES = {
  elections: [{ id: ELECTION_ID, name: 'Kuntavaalit', constituencyIds: [CONSTITUENCY_ID] }],
  constituencies: [{ id: CONSTITUENCY_ID, name: 'Helsinki' }]
};

const POOL_LOCALES = projectLocales();

afterEach(() => {
  setDefaultLocale(null);
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireAdminIdentity.mockReset();
  mocks.requireAdminIdentity.mockResolvedValue({ outcome: 'allowed' });
  mocks.readScopeChoices.mockReset();
  mocks.readScopeChoices.mockResolvedValue(CHOICES);
  mocks.writer.listQuestionCategories.mockReset();
  mocks.writer.listQuestionCategories.mockResolvedValue({ type: 'success', categories: CATEGORIES });
  mocks.writer.createQuestion.mockReset();
  mocks.writer.createQuestion.mockResolvedValue({ type: 'created', id: QUESTION_ID });
});

function runLoad(query = '', admitted = true) {
  const event = {
    fetch,
    locals: {},
    url: new URL(`http://localhost/admin/questions/new${query}`),
    parent: async () => ({ admitted })
  };
  return load(event as unknown as Parameters<typeof load>[0]);
}

/** A new multiple-choice question's form: a name in every project locale, two choices, a selection limit, the category and the two checkboxes checked. */
function validForm(overrides: Record<string, string> = {}): Record<string, string> {
  const entries: Record<string, string> = {
    type: 'multipleChoiceCategorical',
    category_id: CATEGORY_ID,
    allowOpen: 'on',
    required: 'on',
    'choices.order': JSON.stringify([
      { key: 'c0', id: 'choice-aaaaaa' },
      { key: 'c1', id: 'choice-bbbbbb' }
    ]),
    'settings.minSelections': '',
    'settings.maxSelections': '2'
  };
  for (const locale of POOL_LOCALES) {
    entries[`name.${locale}`] = `Taxes ${locale}`;
    entries[`short_name.${locale}`] = '';
    entries[`info.${locale}`] = '';
    entries[`choices.c0.label.${locale}`] = `Yes ${locale}`;
    entries[`choices.c1.label.${locale}`] = `No ${locale}`;
  }
  return { ...entries, ...overrides };
}

/** Post `save` with the route `params` given, recording when the gate runs and when the form is read. */
async function save(fields: Record<string, string>, order: Array<string> = [], params: Record<string, string> = {}) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  const event = {
    fetch,
    locals: {},
    params,
    request: {
      formData: async () => {
        order.push('formData');
        return form;
      }
    }
  };
  return actions.save(event as unknown as Parameters<typeof actions.save>[0]).catch((thrown: unknown) => thrown);
}

describe('new question load', () => {
  it('not admitted → no call and no categories', async () => {
    expect(await runLoad(`?category=${CATEGORY_ID}`, false)).toEqual({ categories: [], initialCategoryId: null });
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
  });

  it('answers the categories, preselecting the category the address names, and reads no scope choices', async () => {
    expect(await runLoad(`?category=${CATEGORY_ID}`)).toEqual({
      categories: CATEGORIES,
      initialCategoryId: CATEGORY_ID
    });
    expect(mocks.readScopeChoices).not.toHaveBeenCalled();
  });

  it("preselects nothing without a category, or for one that is not among the project's", async () => {
    expect((await runLoad()).initialCategoryId).toBeNull();
    expect((await runLoad(`?category=${FOREIGN_ID}`)).initialCategoryId).toBeNull();
    expect((await runLoad('?category=not-a-uuid')).initialCategoryId).toBeNull();
  });

  it('a failed category read → a logged 500, never a form without its categories', async () => {
    mocks.writer.listQuestionCategories.mockResolvedValue({ type: 'failure' });
    await expect(runLoad()).rejects.toMatchObject({ status: 500, body: { message: t('error.500') } });
    expect(mocks.logError).toHaveBeenCalled();
  });
});

describe('new question save', () => {
  it('runs the admin gate before the form is read and answers 401 without reading it or writing', async () => {
    const order: Array<string> = [];
    mocks.requireAdminIdentity.mockImplementation(async () => {
      order.push('gate');
      return { outcome: 'unauthenticated' };
    });
    expect(await save(validForm(), order)).toMatchObject({ status: 401, data: { type: 'error' } });
    expect(order).toEqual(['gate']);
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
    expect(mocks.writer.createQuestion).not.toHaveBeenCalled();
  });

  it('a forbidden caller → 403 and no write', async () => {
    mocks.requireAdminIdentity.mockResolvedValue({ outcome: 'forbidden' });
    expect(await save(validForm())).toMatchObject({ status: 403 });
    expect(mocks.writer.createQuestion).not.toHaveBeenCalled();
  });

  it('redirects to the editor under the project the URL names, and with no project to the unnamed editor', async () => {
    const named = await save(validForm(), [], { project: OTHER_PROJECT_ID });
    expect(named).toMatchObject({
      status: 303,
      location: `/admin/${OTHER_PROJECT_ID}/questions/${QUESTION_ID}?created=1`
    });
    const unnamed = await save(validForm());
    expect(unnamed).toMatchObject({ status: 303, location: `/admin/questions/${QUESTION_ID}?created=1` });
  });

  it('creates the question and redirects to its editor with ?created=1', async () => {
    const result = await save(validForm());
    expect(isRedirect(result)).toBe(true);
    expect(result).toMatchObject({ status: 303 });
    expect((result as { location: string }).location).toMatch(
      new RegExp(`/admin/questions/${QUESTION_ID}\\?created=1$`)
    );
    const [fields] = mocks.writer.createQuestion.mock.calls[0];
    expect(fields).toMatchObject({
      type: 'multipleChoiceCategorical',
      category_id: CATEGORY_ID,
      name: Object.fromEntries(POOL_LOCALES.map((locale) => [locale, `Taxes ${locale}`])),
      custom_data: { maxSelections: 2 },
      choices: [
        { id: 'choice-aaaaaa', label: Object.fromEntries(POOL_LOCALES.map((locale) => [locale, `Yes ${locale}`])) },
        { id: 'choice-bbbbbb', label: Object.fromEntries(POOL_LOCALES.map((locale) => [locale, `No ${locale}`])) }
      ]
    });
  });

  it("reads the name fields of exactly the requesting project's locales", async () => {
    await inProject('fi', ['fi', 'en'], () => save(validForm()));
    await inProject('en', null, () => save(validForm()));
    const [[subset], [pool]] = mocks.writer.createQuestion.mock.calls;
    expect(subset.name).toEqual({ fi: 'Taxes fi', en: 'Taxes en' });
    expect(pool.name).toEqual({ en: 'Taxes en', fi: 'Taxes fi', sv: 'Taxes sv' });
  });

  it('requires the name in the default locale of each request, not of the first one', async () => {
    function onlyIn(locale: string): Record<string, string> {
      return validForm(
        Object.fromEntries(POOL_LOCALES.filter((code) => code !== locale).map((code) => [`name.${code}`, '']))
      );
    }

    expect(await inProject('fi', null, () => save(onlyIn('en')))).toMatchObject({
      status: 422,
      data: { errors: [{ field: 'name', code: 'nameMissing', params: { language: 'fi' } }] }
    });
    expect(await inProject('en', null, () => save(onlyIn('fi')))).toMatchObject({
      status: 422,
      data: { errors: [{ field: 'name', code: 'nameMissing', params: { language: 'en' } }] }
    });
    expect(isRedirect(await inProject('fi', null, () => save(onlyIn('fi'))))).toBe(true);
  });

  it('never passes an external id, draft flag or order from the form', async () => {
    await save(validForm({ external_id: 'mine', draft: 'false', sort_order: '0' }));
    const [fields] = mocks.writer.createQuestion.mock.calls[0];
    expect(Object.keys(fields)).not.toContain('external_id');
    expect(Object.keys(fields)).not.toContain('draft');
    expect(Object.keys(fields)).not.toContain('sort_order');
  });

  it('an invalid form → 422 with the field codes and the posted values, and nothing written', async () => {
    const result = await save(validForm({ category_id: FOREIGN_ID }));
    expect(result).toMatchObject({
      status: 422,
      data: {
        type: 'invalid',
        errors: [{ field: 'category_id', code: 'categoryMissing' }],
        values: { category_id: FOREIGN_ID, type: 'multipleChoiceCategorical' }
      }
    });
    expect(mocks.writer.createQuestion).not.toHaveBeenCalled();
  });

  it('a post no form of the editor could have sent → 400 malformed', async () => {
    expect(await save(validForm({ 'choices.order': '{' }))).toMatchObject({
      status: 400,
      data: { type: 'malformed' }
    });
    expect(mocks.writer.createQuestion).not.toHaveBeenCalled();
  });

  it('a refused create → its status and reason; a failed one → 500', async () => {
    mocks.writer.createQuestion.mockResolvedValueOnce({ type: 'forbidden' });
    expect(await save(validForm())).toMatchObject({ status: 403, data: { type: 'refused', reason: 'forbidden' } });
    mocks.writer.createQuestion.mockResolvedValueOnce({ type: 'failure' });
    expect(await save(validForm())).toMatchObject({ status: 500, data: { type: 'refused', reason: 'failure' } });
  });

  it('no scope choices → 500 refused failure and nothing written', async () => {
    mocks.readScopeChoices.mockResolvedValue(null);
    expect(await save(validForm())).toMatchObject({ status: 500, data: { type: 'refused', reason: 'failure' } });
    expect(mocks.writer.createQuestion).not.toHaveBeenCalled();
  });
});

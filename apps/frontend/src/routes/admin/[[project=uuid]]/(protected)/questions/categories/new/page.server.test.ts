/**
 * The new-category page's load and `save` action: no read for a user the protected layout does not admit; the elections and constituencies the scope is chosen from; a save that runs the admin gate before the form is read, refuses an invalid form with its field codes and writes nothing, creates a draft through the writer and redirects to the list naming the new category, and answers a refused or failed create as a code.
 *
 * @vitest-environment node
 */
import { isRedirect } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const createQuestionCategory = vi.fn();
  const getElectionData = vi.fn();
  const getConstituencyData = vi.fn();
  const requireAdminIdentity = vi.fn();
  return {
    createQuestionCategory,
    getElectionData,
    getConstituencyData,
    requireAdminIdentity,
    createAdminWriter: vi.fn(() => ({ createQuestionCategory })),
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
const ELECTION_ID = '44444444-4444-4444-8444-444444444444';
const GROUP_ID = '55555555-5555-4555-8555-555555555555';
const CONSTITUENCY_ID = '66666666-6666-4666-8666-666666666666';
const FOREIGN_ID = '99999999-9999-4999-8999-999999999999';
const OTHER_PROJECT_ID = '00000000-0000-0000-0000-000000000002';

const ELECTIONS = [{ id: ELECTION_ID, name: 'Kuntavaalit', constituencyGroupIds: [GROUP_ID] }];
const CONSTITUENCIES = {
  groups: [{ id: GROUP_ID, name: 'Kunnat', constituencyIds: [CONSTITUENCY_ID] }],
  constituencies: [{ id: CONSTITUENCY_ID, name: 'Helsinki' }]
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.createQuestionCategory.mockReset();
  mocks.requireAdminIdentity.mockReset();
  mocks.requireAdminIdentity.mockResolvedValue({ outcome: 'allowed' });
  mocks.getElectionData.mockResolvedValue(ELECTIONS);
  mocks.getConstituencyData.mockResolvedValue(CONSTITUENCIES);
  mocks.createQuestionCategory.mockResolvedValue({ type: 'created', id: CATEGORY_ID });
});

function runLoad(admitted = true) {
  const event = { fetch, locals: {}, parent: async () => ({ admitted }) };
  return load(event as unknown as Parameters<typeof load>[0]);
}

/** A form with a name, short name and description in every project locale. */
function validForm(extra: Record<string, string | Array<string>> = {}): Record<string, string | Array<string>> {
  return {
    'name.en': 'Economy',
    'name.fi': 'Talous',
    'name.sv': 'Ekonomi',
    'short_name.en': 'Eco',
    'short_name.fi': '',
    'short_name.sv': '',
    'info.en': 'About money',
    'info.fi': 'Rahasta',
    'info.sv': 'Om pengar',
    category_type: 'info',
    ...extra
  };
}

/** Post `save` with the route `params` given, recording when the gate runs and when the form is read. */
async function save(
  fields: Record<string, string | Array<string>>,
  order: Array<string> = [],
  params: Record<string, string> = {}
) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields))
    for (const item of Array.isArray(value) ? value : [value]) form.append(key, item);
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

describe('new category load', () => {
  it('not admitted → no call and empty choices', async () => {
    expect(await runLoad(false)).toEqual({ elections: [], constituencies: [] });
    expect(mocks.createDataProvider).not.toHaveBeenCalled();
  });

  it('answers the elections with their constituency ids and the constituencies', async () => {
    expect(await runLoad()).toEqual({
      elections: [{ id: ELECTION_ID, name: 'Kuntavaalit', constituencyIds: [CONSTITUENCY_ID] }],
      constituencies: [{ id: CONSTITUENCY_ID, name: 'Helsinki' }]
    });
  });

  it('a failed election read is an error, never a form without its choices', async () => {
    mocks.getElectionData.mockRejectedValue(new Error('down'));
    await expect(runLoad()).rejects.toMatchObject({ status: 500, body: { message: t('error.500') } });
  });
});

describe('new category save', () => {
  it('runs the admin gate before the form is read and answers 401 without reading it or writing', async () => {
    const order: Array<string> = [];
    mocks.requireAdminIdentity.mockImplementation(async () => {
      order.push('gate');
      return { outcome: 'unauthenticated' };
    });
    expect(await save(validForm(), order)).toMatchObject({ status: 401 });
    expect(order).toEqual(['gate']);
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
    expect(mocks.createQuestionCategory).not.toHaveBeenCalled();
  });

  it('a forbidden caller → 403 and no write', async () => {
    mocks.requireAdminIdentity.mockResolvedValue({ outcome: 'forbidden' });
    expect(await save(validForm())).toMatchObject({ status: 403 });
    expect(mocks.createQuestionCategory).not.toHaveBeenCalled();
  });

  it('an invalid form → 422 with the field codes and the posted values, and nothing written', async () => {
    const result = await save(validForm({ 'name.en': ' ', category_type: 'default', election_ids: [FOREIGN_ID] }));
    expect(result).toMatchObject({
      status: 422,
      data: {
        type: 'invalid',
        errors: [
          { field: 'name', code: 'nameMissing' },
          { field: 'category_type', code: 'invalidType' },
          { field: 'scope', code: 'unknownScope' }
        ],
        values: { name: { en: '', fi: 'Talous', sv: 'Ekonomi' }, category_type: 'default', election_ids: [FOREIGN_ID] }
      }
    });
    expect(mocks.createQuestionCategory).not.toHaveBeenCalled();
  });

  it('redirects to the list under the project the URL names, and with no project to the unnamed list', async () => {
    const created = '11111111-1111-4111-8111-111111111111';
    const named = await save(validForm(), [], { project: OTHER_PROJECT_ID });
    expect(named).toMatchObject({ status: 303, location: `/admin/${OTHER_PROJECT_ID}/questions?created=${created}` });
    const unnamed = await save(validForm());
    expect(unnamed).toMatchObject({ status: 303, location: `/admin/questions?created=${created}` });
  });

  it('creates the category with only the locales that have text and redirects to the list naming it', async () => {
    const result = await save(validForm({ election_ids: [ELECTION_ID], entity_type: ['candidate'] }));
    expect(isRedirect(result)).toBe(true);
    expect(result).toMatchObject({ status: 303 });
    const location = (result as { location: string }).location;
    expect(location).toMatch(/\/admin\/questions\?created=11111111-1111-4111-8111-111111111111$/);
    expect(mocks.createQuestionCategory).toHaveBeenCalledWith({
      name: { en: 'Economy', fi: 'Talous', sv: 'Ekonomi' },
      short_name: { en: 'Eco' },
      info: { en: 'About money', fi: 'Rahasta', sv: 'Om pengar' },
      category_type: 'info',
      election_ids: [ELECTION_ID],
      constituency_ids: null,
      entity_type: ['candidate']
    });
  });

  it("reads the name fields of exactly the requesting project's locales", async () => {
    await inProject('fi', ['fi', 'en'], () => save(validForm()));
    await inProject('en', null, () => save(validForm()));
    const [[subset], [pool]] = mocks.createQuestionCategory.mock.calls;
    expect(subset.name).toEqual({ en: 'Economy', fi: 'Talous' });
    expect(pool.name).toEqual({ en: 'Economy', fi: 'Talous', sv: 'Ekonomi' });
  });

  it('never passes an external id, draft flag or order from the form', async () => {
    await save(validForm({ external_id: 'mine', draft: 'false', sort_order: '0', project_id: FOREIGN_ID }));
    const [fields] = mocks.createQuestionCategory.mock.calls[0];
    expect(Object.keys(fields).sort()).toEqual([
      'category_type',
      'constituency_ids',
      'election_ids',
      'entity_type',
      'info',
      'name',
      'short_name'
    ]);
  });

  it('a forbidden create → 403; a failed one → 500', async () => {
    mocks.createQuestionCategory.mockResolvedValueOnce({ type: 'forbidden' });
    expect(await save(validForm())).toMatchObject({ status: 403 });
    mocks.createQuestionCategory.mockResolvedValueOnce({ type: 'failure' });
    expect(await save(validForm())).toMatchObject({ status: 500 });
  });

  it('a failed election read → 500 and nothing written', async () => {
    mocks.getConstituencyData.mockRejectedValue(new Error('down'));
    expect(await save(validForm())).toMatchObject({ status: 500 });
    expect(mocks.createQuestionCategory).not.toHaveBeenCalled();
  });
});

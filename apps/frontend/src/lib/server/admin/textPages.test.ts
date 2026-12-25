/**
 * The texts' pages on the server: what the list finds and counts, what a save sends to the database and what it refuses, and the removal, export and import of texts.
 */
import { log } from '@openvaa/app-shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TEXT_CATALOG } from '#lib/testing/__mocks__/text-catalog.ts';
import { importTexts, loadText, loadTexts, removeUnusedTexts, saveText, textReader } from './textPages';
import type { TextImportContext } from '#lib/admin/texts/textTransfer.ts';
import type { TextWriter } from './textPages';

const LOCALES = ['en', 'fi'];
const ADMIN = { admitted: true, permissions: null };

let overrides: unknown;
let answer: { type: string };

const writer = {
  getStoredCustomization: vi.fn(async () => ({
    type: 'success',
    customization: { translationOverrides: overrides }
  })),
  saveTextOverrides: vi.fn(async () => answer)
};

beforeEach(() => {
  vi.clearAllMocks();
  overrides = { 'common.next': { fi: 'Eteenpäin' }, 'common.greeting': { en: 'Hi' }, 'gone.key': { sv: 'Hej då' } };
  answer = { type: 'saved' };
  vi.spyOn(log, 'error').mockImplementation(() => undefined);
});

const asWriter = writer as unknown as TextWriter;

function list(query: string, uiLocale = 'en') {
  return loadTexts(asWriter, ADMIN, new URLSearchParams(query), LOCALES, uiLocale);
}

function formOf(fields: Record<string, unknown>): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, JSON.stringify(value));
  return form;
}

describe('loadTexts', () => {
  it('lists every text with its state, and counts what needs a look', async () => {
    const { page } = await list('');
    expect(page).toMatchObject({ total: 7, pageCount: 1, broken: 1, unused: ['gone.key'] });
    expect(page!.rows.slice(0, 2)).toEqual([
      { key: 'common.next', app: 'voter', locale: 'en', text: 'Next', changed: ['fi'], broken: [] },
      { key: 'common.greeting', app: 'voter', locale: 'en', text: 'Hi', changed: ['en'], broken: ['en'] }
    ]);
  });

  it.each([
    ['q=ETEEN', ['common.next'], 'fi'],
    ['q=common.', ['common.next', 'common.greeting'], 'en'],
    ['q=hello', [], undefined],
    ['q=here’s your', ['accountAccess.signIn.subject'], 'en'],
    ['app=contestant', ['contestantApp.start'], 'en'],
    ['state=changed', ['common.next', 'common.greeting'], 'en'],
    ['state=broken', ['common.greeting'], 'en'],
    ['state=unused', ['gone.key'], 'sv']
  ])('finds by %s', async (query, keys, locale) => {
    const { page } = await list(query);
    expect(page!.rows.map(({ key }) => key)).toEqual(keys);
    expect(page!.rows[0]?.locale).toBe(locale);
  });

  it('lists a dynamic text as people see it: the project’s own in another language before the shipped one', async () => {
    overrides = { 'dynamic.appName': { fi: 'Oma kone' }, 'common.next': { fi: 'Eteenpäin' } };
    const rows = (await list('')).page!.rows;
    expect(rows.find(({ key }) => key === 'dynamic.appName')).toMatchObject({ locale: 'fi', text: 'Oma kone' });
    expect(rows.find(({ key }) => key === 'common.next')).toMatchObject({ locale: 'en', text: 'Next' });
  });

  it('shows the words around what was searched for, without tags', async () => {
    const lead = 'word '.repeat(40);
    overrides = { 'common.greeting': { en: `<p>${lead}</p><p>{name} sought <b>here</b></p>` } };
    const [{ text }] = (await list('q=sought here')).page!.rows;
    expect(text).toMatch(/^….*\{name\} sought here$/);
    expect(text.length).toBeLessThan(100);
  });

  it('refuses without the permission, reads nothing before the gate, and tells a failed read', async () => {
    const params = new URLSearchParams();
    await expect(loadTexts(asWriter, { admitted: true, permissions: [] }, params, LOCALES, 'en')).rejects.toMatchObject(
      { status: 403 }
    );
    expect(await loadTexts(asWriter, { admitted: false, permissions: null }, params, LOCALES, 'en')).toMatchObject({
      page: null,
      error: false
    });
    expect(writer.getStoredCustomization).not.toHaveBeenCalled();
    writer.getStoredCustomization.mockResolvedValueOnce({ type: 'failure' } as never);
    expect(await list('')).toMatchObject({ page: null, error: true });
  });
});

describe('loadText', () => {
  it('gives the shipped text and the project’s own', async () => {
    expect(await loadText(asWriter, ADMIN, 'common.next', LOCALES)).toEqual({
      key: 'common.next',
      text: TEXT_CATALOG['common.next'],
      version: '{"en":null,"fi":"Eteenpäin"}'
    });
  });

  it('gives a text the apps no longer have, and a 404 for one nobody has', async () => {
    expect(await loadText(asWriter, ADMIN, 'gone.key', LOCALES)).toEqual({
      key: 'gone.key',
      text: null,
      version: '{"sv":"Hej då"}'
    });
    await expect(loadText(asWriter, ADMIN, 'toString', LOCALES)).rejects.toMatchObject({ status: 404 });
  });
});

describe('saveText', () => {
  const EXPECTED = { en: null, fi: 'Eteenpäin' };

  it('writes only the languages that changed', async () => {
    const form = formOf({ values: { en: 'Next', fi: 'Jatka' }, expectedVersion: EXPECTED });
    expect(await saveText(asWriter, 'common.next', form, LOCALES)).toEqual({ type: 'saved' });
    expect(writer.saveTextOverrides).toHaveBeenCalledWith(
      { 'common.next': EXPECTED },
      { 'common.next': { fi: 'Jatka' } }
    );
  });

  it('writes nothing for an unchanged form, even when a stored text cannot be used', async () => {
    const form = formOf({ values: { en: 'Hi', fi: 'Hei {name}' }, expectedVersion: { en: 'Hi', fi: null } });
    expect(await saveText(asWriter, 'common.greeting', form, LOCALES)).toEqual({ type: 'saved' });
    expect(writer.saveTextOverrides).not.toHaveBeenCalled();
  });

  it('refuses a text that breaks a rule, by language', async () => {
    const form = formOf({ values: { en: 'Hey', fi: 'Moi {name}' }, expectedVersion: { en: null, fi: null } });
    expect(await saveText(asWriter, 'common.greeting', form, LOCALES)).toMatchObject({
      status: 422,
      data: { errors: [{ locale: 'en', problems: [{ code: 'missingParameters', params: { names: '{name}' } }] }] }
    });
    expect(writer.saveTextOverrides).not.toHaveBeenCalled();
  });

  it('answers a text changed by somebody else with what is stored now', async () => {
    answer = { type: 'changed' };
    const form = formOf({ values: { en: 'Go', fi: 'x' }, expectedVersion: { en: null, fi: null } });
    expect(await saveText(asWriter, 'common.next', form, LOCALES)).toMatchObject({
      status: 409,
      data: { type: 'changed', version: '{"en":null,"fi":"Eteenpäin"}' }
    });
  });

  it.each([
    ['a language the project lacks', 'common.next', { values: {}, expectedVersion: { sv: null } }, 400],
    ['no values', 'common.next', { expectedVersion: {} }, 400],
    ['an unknown key', 'gone.key', { values: { en: 'x' }, expectedVersion: { en: null } }, 404]
  ])('refuses %s', async (_, key, fields, status) => {
    expect(await saveText(asWriter, key, formOf(fields), LOCALES)).toMatchObject({ status });
    expect(writer.saveTextOverrides).not.toHaveBeenCalled();
  });
});

describe('removeUnusedTexts', () => {
  it('removes the texts shown, in every language they have', async () => {
    expect(await removeUnusedTexts(asWriter, formOf({ keys: ['gone.key'] }))).toEqual({ type: 'removed', count: 1 });
    expect(writer.saveTextOverrides).toHaveBeenCalledWith(
      { 'gone.key': { sv: 'Hej då' } },
      { 'gone.key': { sv: null } }
    );
  });

  it('never removes a text the apps have', async () => {
    expect(await removeUnusedTexts(asWriter, formOf({ keys: ['gone.key', 'common.next'] }))).toMatchObject({
      status: 409
    });
    expect(writer.saveTextOverrides).not.toHaveBeenCalled();
  });
});

describe('the export and import', () => {
  const read = textReader(asWriter, LOCALES);

  it('exports the texts the chosen apps show', async () => {
    const reply = await read({ options: ['contestant', 'mail'] } as never);
    expect(reply).toMatchObject({
      type: 'success',
      document: {
        texts: [
          { external_id: 'contestantApp.start', text: { en: 'Start', fi: 'Aloita' } },
          { external_id: 'accountAccess.signIn.subject' }
        ]
      }
    });
  });

  it('exports the shipped text where a language has none of its own, of a dynamic text too', async () => {
    overrides = { 'dynamic.appName': { fi: 'Oma kone' } };
    expect(await read({ options: ['voter'] } as never)).toMatchObject({
      document: {
        texts: expect.arrayContaining([
          { external_id: 'dynamic.appName', text: { en: 'Election Compass', fi: 'Oma kone' } }
        ])
      }
    });
  });

  it('gives an import the texts its file names, and no other', async () => {
    const patch = { texts: ['common.next', 'gone.key'].map((external_id) => ({ item: { external_id } })) };
    const reply = (await read({ patch } as never)) as unknown as {
      stored: { items: { texts: Array<unknown> }; context: TextImportContext };
    };
    expect(reply.stored.items.texts).toEqual([
      {
        item: { external_id: 'common.next', text: { en: 'Next', fi: 'Eteenpäin' } },
        updated_at: '{"en":null,"fi":"Eteenpäin"}'
      }
    ]);
    expect(reply.stored.context).toEqual({ texts: { 'common.next': TEXT_CATALOG['common.next'] }, total: 7 });
  });

  it('stores what differs from the shipped texts and removes what was cleared', async () => {
    const outcome = await importTexts(asWriter, {
      items: { texts: [{ external_id: 'common.next', text: { en: 'Go' } }] },
      versions: [{ kind: 'text', external_id: 'common.next', updated_at: '{"en":null,"fi":"Eteenpäin"}' }]
    } as never);
    expect(outcome).toEqual({ type: 'imported', created: 0, updated: 1 });
    expect(writer.saveTextOverrides).toHaveBeenCalledWith(
      { 'common.next': { en: null, fi: 'Eteenpäin' } },
      { 'common.next': { en: 'Go', fi: null } }
    );
  });
});

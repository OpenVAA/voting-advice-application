/**
 * The editor form of a described collection on the server: every kind of input parsed, every error code, a new row's columns and the columns a save changes.
 */
import { describe, expect, it } from 'vitest';
import { ELECTIONS } from '#lib/admin/structure/structure.ts';
import { changedColumns, checkCollectionValues, newRowColumns, readCollectionForm } from './collectionForm';
import { NORTH, sampleRows, SAMPLES, SOUTH } from './fixtures/sampleCollection';
import type { AdminCollection } from './collectionDescription';
import type { CollectionFormOptions, ParsedCollectionForm } from './collectionForm';

const LOCALES = ['en', 'fi'];
const references = { constituencies: new Set([NORTH, SOUTH]) };

/** A posted form that says what the first sample row holds, with some inputs replaced; `null` leaves an input out. */
function posted(changes: Record<string, string | Array<string> | null> = {}): FormData {
  const form = new FormData();
  const inputs = {
    'name.en': 'Birch',
    'name.fi': 'Koivu',
    note: 'Tall',
    status: 'open',
    moods: ['open'],
    active: 'on',
    seats: '12',
    founded: '2020-02-03',
    home: SOUTH,
    regions: [SOUTH, NORTH],
    'shade.normal': '#112233',
    'shade.dark': '#445566',
    external_id: 'sample-1',
    ...changes
  };
  for (const [name, value] of Object.entries(inputs)) for (const one of [value ?? []].flat()) form.append(name, one);
  return form;
}

/** Read a form as the browser does, and check its values as the server does. */
function readAndCheck(collection: AdminCollection, form: FormData, options: CollectionFormOptions) {
  return checkCollectionValues(collection, readCollectionForm(collection, form, options.locales), options);
}

function parse(changes?: Parameters<typeof posted>[0]) {
  return readAndCheck(SAMPLES, posted(changes), { locales: LOCALES, references });
}

function parsed(changes?: Parameters<typeof posted>[0]): ParsedCollectionForm {
  const result = parse(changes);
  if (result.type !== 'ok') throw new Error(JSON.stringify(result.errors));
  return result;
}

const [stored] = sampleRows();

describe('readCollectionForm and checkCollectionValues', () => {
  it('reads every kind of input into its column', () => {
    expect(parsed().columns).toEqual({
      name: { en: 'Birch', fi: 'Koivu' },
      note: 'Tall',
      status: 'open',
      moods: ['open'],
      active: true,
      seats: 12,
      founded: '2020-02-03',
      home_id: SOUTH,
      region_ids: [SOUTH, NORTH],
      shade: { normal: '#112233', dark: '#445566' }
    });
  });

  it('puts a value that contradicts another on the field the collection names', () => {
    const form = new FormData();
    const inputs = { 'name.en': 'Vote', nomination_shape: 'organization_list', election_date: '2027-04-18' };
    for (const [name, value] of Object.entries(inputs)) form.set(name, value);
    const context = { locales: LOCALES, references: { constituency_groups: new Set<string>() } };
    form.set('election_start_date', '2027-04-07');
    expect(readAndCheck(ELECTIONS, form, context).type).toBe('ok');
    form.set('election_start_date', '2027-04-19');
    expect(readAndCheck(ELECTIONS, form, context)).toMatchObject({
      type: 'invalid',
      errors: [{ field: 'election_start_date', code: 'misfit' }]
    });
  });

  it('reads an empty input as no value', () => {
    expect(
      parsed({ note: ' ', moods: null, active: null, seats: '', founded: '', home: '', regions: null }).columns
    ).toMatchObject({ note: null, moods: null, active: false, seats: null, founded: null, home_id: null });
  });

  it.each([
    ['name', { 'name.en': ' ' }, 'missingLanguage'],
    ['note', { note: 'x'.repeat(11) }, 'tooLong'],
    ['status', { status: '' }, 'missing'],
    ['status', { status: 'other' }, 'invalid'],
    ['moods', { moods: ['open', 'other'] }, 'invalid'],
    ['seats', { seats: '1.5' }, 'invalid'],
    ['seats', { seats: 'many' }, 'invalid'],
    ['founded', { founded: '2020-02-31' }, 'invalid'],
    ['home', { home: 'elsewhere' }, 'unknownReference'],
    ['regions', { regions: [NORTH, 'elsewhere'] }, 'unknownReference'],
    ['external_id', { external_id: NORTH.toUpperCase() }, 'invalid']
  ])('refuses %s posted as %o with %s and gives the posted values back', (field, changes, code) => {
    const result = parse(changes);
    expect(result).toMatchObject({
      type: 'invalid',
      errors: [{ field, code }],
      values: { external_id: expect.any(String) }
    });
  });
});

describe('checkCollectionValues', () => {
  const options = { locales: LOCALES, references };

  it('keeps the stored value of a field left out of a save, and takes it as empty in a new row', () => {
    const values = { name: { en: 'Alder' } };
    expect(checkCollectionValues(SAMPLES, values, { ...options, stored })).toMatchObject({
      type: 'ok',
      columns: { name: { en: 'Alder' }, seats: 12, home_id: SOUTH }
    });
    expect(checkCollectionValues(SAMPLES, values, options)).toMatchObject({
      type: 'invalid',
      errors: [{ field: 'status', code: 'missing' }]
    });
  });

  it.each([
    ['a field the collection does not have', 'project_id', NORTH],
    ['a value of another form', 'seats', true],
    ['a text in a language the project does not have', 'name', { en: 'Alder', sv: 'Al' }]
  ])('refuses %s', (_what, field, value) => {
    expect(checkCollectionValues(SAMPLES, { [field]: value }, { ...options, stored })).toMatchObject({
      type: 'invalid',
      errors: [{ field, code: 'invalid' }]
    });
  });
});

describe('newRowColumns', () => {
  it('leaves out blank locales, and makes an external id only when none is given', () => {
    const form = parsed({ 'name.fi': '', external_id: '' });
    expect(newRowColumns(SAMPLES, form, LOCALES)).toMatchObject({
      name: { en: 'Birch' },
      external_id: expect.stringMatching(/^sample-[0-9a-z]{10}$/)
    });
    expect(newRowColumns(SAMPLES, parsed({ external_id: 'mine' }), LOCALES).external_id).toBe('mine');
  });
});

describe('changedColumns', () => {
  it('changes nothing of a field left out, whatever is stored', () => {
    const row = { ...stored, name: null };
    const result = checkCollectionValues(SAMPLES, { seats: '4' }, { locales: LOCALES, references, stored: row });
    if (result.type !== 'ok') throw new Error(JSON.stringify(result.errors));
    expect(changedColumns(SAMPLES, row, result, LOCALES)).toEqual({ seats: 4 });
  });

  it('finds no change in a form that says what is stored, whatever the order of its lists', () => {
    expect(changedColumns(SAMPLES, stored, parsed(), LOCALES)).toEqual({});
  });

  it('does not take an unticked box or an empty list for a change of an unset value', () => {
    const [, bare] = sampleRows();
    const form = parsed({
      'name.en': 'Alder',
      'name.fi': '',
      note: '',
      status: 'closed',
      moods: null,
      active: null,
      seats: '',
      founded: '',
      home: '',
      regions: null,
      'shade.normal': '',
      'shade.dark': ''
    });
    expect(changedColumns(SAMPLES, bare, form, LOCALES)).toEqual({});
  });

  it('keeps a stored locale the form does not show, and removes a cleared one', () => {
    expect(changedColumns(SAMPLES, stored, parsed({ 'name.fi': '' }), LOCALES)).toEqual({
      name: { en: 'Birch', de: 'Birke' }
    });
  });

  it('names each changed column, a cleared one as null', () => {
    expect(changedColumns(SAMPLES, stored, parsed({ home: NORTH, regions: null, active: null }), LOCALES)).toEqual({
      home_id: NORTH,
      region_ids: null,
      active: false
    });
  });

  it('sets an external id only where the row has none', () => {
    const form = parsed({ external_id: 'other' });
    expect(changedColumns(SAMPLES, stored, form, LOCALES)).toEqual({});
    expect(changedColumns(SAMPLES, { ...stored, external_id: null }, form, LOCALES)).toEqual({ external_id: 'other' });
  });
});

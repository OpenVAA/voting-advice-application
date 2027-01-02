import { describe, expect, it } from 'vitest';
import { choiceKey, defineListQuery, flagKey, pageKey, searchKey, severalKey, sortKey, uuidKey } from './listQuery';

const ID = '0189a1f0-0000-7000-8000-00000000000a';

const QUERY = defineListQuery({
  tab: choiceKey(['one', 'two'], 'one'),
  state: choiceKey(['open', 'closed']),
  confirmed: flagKey(),
  election: uuidKey(),
  q: searchKey(),
  page: pageKey()
});

describe('defineListQuery', () => {
  it('reads an empty address as the defaults, without the keys that have none', () => {
    expect(QUERY.parse(new URLSearchParams())).toEqual({ tab: 'one', page: 1 });
  });

  it('reads every key and writes the query back to the same address', () => {
    const search = `?tab=two&state=closed&confirmed=no&election=${ID}&q=a+b&page=3`;
    const query = QUERY.parse(new URLSearchParams(search));
    expect(query).toEqual({ tab: 'two', state: 'closed', confirmed: false, election: ID, q: 'a b', page: 3 });
    expect(QUERY.serialize(query)).toBe(search);
  });

  it('drops an unknown value and a parameter given twice to the default', () => {
    const params = new URLSearchParams('tab=x&state=open&state=closed&confirmed=true&election=1&q=+&page=-1&other=1');
    expect(QUERY.parse(params)).toEqual({ tab: 'one', page: 1 });
  });

  it('leaves out defaults, unset keys, nulls and blank texts', () => {
    expect(QUERY.serialize({ tab: 'one', state: null, q: '', page: 1 })).toBe('?');
    expect(QUERY.href('/admin/list', { page: 1 })).toBe('/admin/list');
    expect(QUERY.href('/admin/list', { page: 2 })).toBe('/admin/list?page=2');
  });
});

describe('severalKey', () => {
  const query = defineListQuery({ state: severalKey(choiceKey(['open', 'closed'])) });

  it('reads each known value once, and writes them back', () => {
    const read = query.parse(new URLSearchParams('state=closed,other,open,closed'));
    expect(read).toEqual({ state: ['closed', 'open'] });
    expect(query.parse(query.toParams(read))).toEqual(read);
  });

  it('is not set without a known value', () => {
    expect(query.parse(new URLSearchParams('state=other,'))).toEqual({});
    expect(query.serialize({ state: [] })).toBe('?');
  });
});

describe('sortKey', () => {
  const query = defineListQuery({ sort: sortKey(['name', 'seats']) });

  it('reads a column in either direction, and writes it back', () => {
    expect(query.parse(new URLSearchParams('sort=name'))).toEqual({ sort: { column: 'name', direction: 'ascending' } });
    const descending = { sort: { column: 'seats', direction: 'descending' } } as const;
    expect(query.parse(new URLSearchParams('sort=-seats'))).toEqual(descending);
    expect(query.serialize(descending)).toBe('?sort=-seats');
  });

  it('drops a column the list cannot be sorted by', () => {
    expect(query.parse(new URLSearchParams('sort=id'))).toEqual({});
  });
});

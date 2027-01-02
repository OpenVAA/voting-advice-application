import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CONTESTANT_LIST_PAGE_SIZE,
  contestantListPageCount,
  contestantListSearch,
  parseContestantListQuery,
  serializeContestantListQuery
} from './listQuery';
import type { ContestantListQuery } from './listQuery';

const ELECTION = '11111111-1111-4111-8111-111111111111';
const CONSTITUENCY = '22222222-2222-4222-8222-222222222222';

/** Parse a query string as the address bar hands it over. */
function parse(search: string): ContestantListQuery {
  return parseContestantListQuery(new URLSearchParams(search));
}

describe('parseContestantListQuery', () => {
  it('answers the defaults for an empty address', () => {
    expect(parse('')).toEqual({ entityType: 'candidate', page: 1, filters: {} });
  });

  it('drops every hostile value to its default', () => {
    expect(parse('entityType=x&page=-3&state=bogus&election=not-a-uuid&q=%20Anna%20')).toEqual({
      entityType: 'candidate',
      page: 1,
      q: 'Anna',
      filters: {}
    });
  });

  it('reads every known key', () => {
    expect(
      parse(
        `entityType=organization&q=Party&state=email&confirmed=no&election=${ELECTION}&constituency=${CONSTITUENCY}&page=4`
      )
    ).toEqual({
      entityType: 'organization',
      q: 'Party',
      page: 4,
      filters: { state: 'email', confirmed: false, election: ELECTION, constituency: CONSTITUENCY }
    });
    expect(parse('confirmed=yes').filters).toEqual({ confirmed: true });
  });

  it('cuts a long search to 200 characters and drops a blank one', () => {
    expect(parse(`q=${'a'.repeat(1000)}`).q).toHaveLength(200);
    expect(parse('q=%20%20').q).toBeUndefined();
  });

  it.each(['0', '1.5', 'abc', '1e3', '', ' 2', '0x10'])('reads page %j as the first page', (page) => {
    expect(parse(`page=${encodeURIComponent(page)}`).page).toBe(1);
  });

  it('clamps an enormous page to the highest the function reads', () => {
    expect(parse('page=99999999999').page).toBe(10000);
  });

  it('lower-cases an upper-case uuid and drops anything else', () => {
    expect(parse(`election=${ELECTION.toUpperCase()}`).filters).toEqual({ election: ELECTION });
    expect(parse(`constituency=${CONSTITUENCY}x`).filters).toEqual({});
  });

  it.each(['constructor', 'toString', '__proto__'])('ignores the inherited name %s as a filter value', (name) => {
    expect(parse(`state=${name}&confirmed=${name}&entityType=${name}`)).toEqual({
      entityType: 'candidate',
      page: 1,
      filters: {}
    });
  });

  it('drops a repeated key to its default', () => {
    expect(parse('entityType=organization&entityType=organization').entityType).toBe('candidate');
  });
});

describe('the filters on accounts, nominations and answers', () => {
  const PARTY = '33333333-3333-4333-8333-333333333333';
  const SEARCH = `lastSignIn=over-7-days&nominated=no&infoMissing=yes&unanswered=all&party=${PARTY}`;
  const FILTERS = {
    lastSignIn: 'over-7-days',
    nominated: false,
    infoMissing: true,
    unanswered: 'all',
    party: PARTY
  } as const;

  it('are read and written', () => {
    expect(parse(SEARCH).filters).toEqual(FILTERS);
    expect(serializeContestantListQuery({ entityType: 'candidate', page: 1, filters: FILTERS })).toBe(`?${SEARCH}`);
  });

  it('drop the party on the list of parties', () => {
    const { party: _party, ...others } = FILTERS;
    expect(parse(`entityType=organization&${SEARCH}`).filters).toEqual(others);
  });

  it('drop a value they do not know', () => {
    expect(parse('lastSignIn=today&nominated=maybe&infoMissing=1&unanswered=none&party=x').filters).toEqual({});
  });
});

describe('serializeContestantListQuery', () => {
  it('drops the defaults', () => {
    expect(serializeContestantListQuery({ entityType: 'candidate', page: 1, filters: {} })).toBe('?');
  });

  it('round-trips every valid key', () => {
    const query: ContestantListQuery = {
      entityType: 'organization',
      q: 'Anna & Bertil',
      page: 7,
      filters: { state: 'identity-provider', confirmed: true, election: ELECTION, constituency: CONSTITUENCY }
    };
    const serialized = serializeContestantListQuery(query);
    expect(serialized.startsWith('?')).toBe(true);
    expect(parse(serialized)).toEqual(query);
  });

  it('serializes a parse of hostile input to the defaults', () => {
    expect(serializeContestantListQuery(parse('entityType=x&page=-3&state=bogus'))).toBe('?');
  });

  it('writes the keys the parser reads', () => {
    const serialized = serializeContestantListQuery({
      entityType: 'organization',
      page: 2,
      filters: { confirmed: false }
    });
    expect(new URLSearchParams(serialized).get('entityType')).toBe('organization');
    expect(new URLSearchParams(serialized).get('page')).toBe('2');
    expect(new URLSearchParams(serialized).get('confirmed')).toBe('no');
  });
});

describe('contestantListPageCount', () => {
  it('fills one page for an empty list and for a full one, and a second for one row more', () => {
    expect(contestantListPageCount(0)).toBe(1);
    expect(contestantListPageCount(CONTESTANT_LIST_PAGE_SIZE)).toBe(1);
    expect(contestantListPageCount(CONTESTANT_LIST_PAGE_SIZE + 1)).toBe(2);
  });

  it("agrees with the contestant-admin Edge Function's page size", () => {
    const contract = readFileSync(
      join(
        __dirname,
        '..',
        '..',
        '..',
        '..',
        '..',
        'supabase',
        'supabase',
        'functions',
        'contestant-admin',
        'contract.ts'
      ),
      'utf8'
    );
    expect(contract).toMatch(new RegExp(`export const PAGE_SIZE = ${CONTESTANT_LIST_PAGE_SIZE};`));
  });
});

describe("a type's own list", () => {
  it('takes its type from the path, whatever the search says, and drops the party filter for parties', () => {
    const party = '00000000-0000-4000-8000-000000000001';
    const params = new URLSearchParams(`entityType=candidate&q=a&party=${party}`);
    expect(parseContestantListQuery(params, 'organization')).toEqual({
      entityType: 'organization',
      page: 1,
      filters: {},
      q: 'a'
    });
    expect(parseContestantListQuery(params, 'candidate').filters).toEqual({ party });
  });

  it('writes its address without the type', () => {
    expect(contestantListSearch({ entityType: 'organization', page: 2, filters: { confirmed: true }, q: 'a' })).toBe(
      '?q=a&confirmed=yes&page=2'
    );
  });
});

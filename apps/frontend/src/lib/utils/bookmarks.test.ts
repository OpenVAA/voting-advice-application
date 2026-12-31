/**
 * The voter's bookmarks against the results: which are found, which belong to another selection and which are gone, and the list as text.
 */

import { ENTITY_TYPE, OBJECT_TYPE } from '@openvaa/data';
import { describe, expect, it } from 'vitest';
import { bookmarksEmail, bookmarksText, groupByType, groupName, resolveBookmarks } from './bookmarks';
import { EMAIL_URL_BUDGET } from './email';
import type { Constituency, Election } from '@openvaa/data';
import type { AppContext } from '#lib/contexts/app/index.ts';
import type { Bookmark } from '#lib/contexts/voter/index.ts';
import type { MatchTree } from '#lib/contexts/voter/matchState.svelte.ts';
import type { BookmarkGroup } from './bookmarks';

const NORTH = { id: 'c1', name: 'North' } as Constituency;

function election(id: string, single = false): Election {
  return {
    id,
    name: `Election ${id}`,
    singleConstituency: single ? NORTH : undefined,
    getMostSpecificConstituency: (constituencies: Array<Constituency>) => constituencies[0]
  } as unknown as Election;
}

function nominated(id: string, rest: object = {}): MaybeWrappedEntityVariant {
  return {
    id: `n-${id}`,
    objectType: OBJECT_TYPE.CandidateNomination,
    entity: { id, type: ENTITY_TYPE.Candidate, name: `Name ${id}` },
    ...rest
  } as unknown as MaybeWrappedEntityVariant;
}

function bookmark(entityId: string, rest: Partial<Bookmark> = {}): Bookmark {
  return { entityType: 'candidate', entityId, electionId: 'e1', constituencyId: 'c1', ...rest };
}

const t = ((key: string) => key) as unknown as AppContext['t'];

describe('resolveBookmarks', () => {
  const a = nominated('a');
  const b = nominated('b');

  it('finds each by election in the order bookmarked, and sorts out the rest', () => {
    const elections = [election('e1'), election('e2')];
    const result = resolveBookmarks({
      bookmarks: [
        bookmark('b'),
        bookmark('a'),
        bookmark('missing'),
        bookmark('a', { constituencyId: 'c2' }),
        bookmark('a', { electionId: 'e3' })
      ],
      constituencies: [NORTH],
      elections,
      matches: { e1: { candidate: [a, b] } } as unknown as MatchTree
    });
    expect(result.groups).toEqual([{ election: elections[0], constituency: NORTH, entities: [b, a] }]);
    expect(result.gone).toEqual([bookmark('missing')]);
    expect(result.otherSelection).toEqual([
      bookmark('a', { constituencyId: 'c2' }),
      bookmark('a', { electionId: 'e3' })
    ]);
  });
});

describe('groupByType', () => {
  it('splits each election by type, with the entities in the order bookmarked', () => {
    const party = {
      id: 'n-p',
      objectType: OBJECT_TYPE.OrganizationNomination,
      entity: { id: 'p', type: ENTITY_TYPE.Organization, name: 'Party' }
    } as unknown as MaybeWrappedEntityVariant;
    const [b, a, c] = ['b', 'a', 'c'].map((id) => nominated(id));
    const groups = groupByType([
      { election: election('e1'), constituency: NORTH, entities: [b, party, a] },
      { election: election('e2'), constituency: NORTH, entities: [c, party] }
    ]);
    expect(groups.map(({ election: { id }, entityType, entities }) => [id, entityType, entities])).toEqual([
      ['e1', 'candidate', [b, a]],
      ['e1', 'organization', [party]],
      ['e2', 'candidate', [c]],
      ['e2', 'organization', [party]]
    ]);
  });
});

describe('groupName', () => {
  it('names the constituency only where the election has several', () => {
    expect(groupName({ election: election('e1'), constituency: NORTH })).toBe('Election e1, North');
    expect(groupName({ election: election('e1', true), constituency: NORTH })).toBe('Election e1');
  });
});

describe('the list as text', () => {
  function groupsOf(...counts: Array<number>): Array<BookmarkGroup> {
    return counts.map((count, i) => ({
      election: election(`e${i + 1}`),
      constituency: NORTH,
      entities: Array.from({ length: count }, (_, j) => nominated(`${i + 1}-${j + 1}`))
    }));
  }
  const options = { heading: 'Heading', origin: 'https://vaa.example', t };

  it('links to the app, and names each entity under its election', () => {
    expect(bookmarksText({ ...options, groups: groupsOf(2, 1) })).toBe(
      [
        'Heading\nhttps://vaa.example/',
        'Election e1, North\n- Name 1-1\n- Name 1-2',
        'Election e2, North\n- Name 2-1'
      ].join('\n\n')
    );
  });

  it('tells how many are left out, and has no election without entities', () => {
    const text = bookmarksText({ ...options, groups: groupsOf(3, 2), limit: 2 });
    expect(text).toContain('Name 1-2');
    expect(text).not.toContain('Name 1-3');
    expect(text).not.toContain('Election e2');
    expect(text).toMatch(/\n\nbookmarks\.export\.leftOut$/);
  });

  it('leaves the last entities out of an email they do not fit in', () => {
    function email(...counts: Array<number>): { body: string; truncated: boolean; length: number } {
      const { href, truncated } = bookmarksEmail({ ...options, groups: groupsOf(...counts) });
      return { body: new URL(href).searchParams.get('body')!, truncated, length: href.length };
    }
    expect(email(20)).toMatchObject({ body: expect.stringMatching(/Name 1-20$/), truncated: false });

    const many = email(150, 150);
    expect(many.truncated).toBe(true);
    expect(many.length).toBeLessThanOrEqual(EMAIL_URL_BUDGET);
    expect(many.body).toContain('https://vaa.example/');
    expect(many.body).toMatch(/- Name 1-\d+\n\nbookmarks\.export\.leftOut$/);
  });
});

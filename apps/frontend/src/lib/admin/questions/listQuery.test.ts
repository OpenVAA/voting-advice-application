import { describe, expect, it } from 'vitest';
import {
  EMPTY_QUESTION_LIST_QUERY,
  hasActiveFilter,
  parseQuestionListQuery,
  serializeQuestionListQuery
} from './listQuery';
import type { QuestionListQuery } from './listQuery';

const ELECTION = '11111111-1111-4111-8111-111111111111';
const CONSTITUENCY = '22222222-2222-4222-8222-222222222222';

/** Parse a query string as the address bar hands it over. */
function parse(search: string): QuestionListQuery {
  return parseQuestionListQuery(new URLSearchParams(search));
}

const FULL: QuestionListQuery = {
  election: ELECTION,
  constituency: CONSTITUENCY,
  entityType: 'organization',
  categoryType: 'info',
  status: 'hidden'
};

describe('parseQuestionListQuery', () => {
  it('answers the empty query for an empty address', () => {
    expect(parse('')).toEqual(EMPTY_QUESTION_LIST_QUERY);
  });

  it('reads every filter', () => {
    expect(
      parse(
        `election=${ELECTION}&constituency=${CONSTITUENCY}&entityType=organization&categoryType=info&status=hidden`
      )
    ).toEqual(FULL);
  });

  it.each([
    'status=published',
    'entityType=faction',
    'categoryType=default',
    'election=not-a-uuid',
    'constituency=1',
    `election=${ELECTION}&election=${CONSTITUENCY}`,
    'status=draft&status=visible'
  ])('drops %s to the default', (search) => {
    expect(parse(search)).toEqual(EMPTY_QUESTION_LIST_QUERY);
  });

  it('lower-cases a uuid', () => {
    expect(parse(`election=${ELECTION.toUpperCase()}`).election).toBe(ELECTION);
    expect(parse(`constituency=${CONSTITUENCY.toUpperCase()}`).constituency).toBe(CONSTITUENCY);
  });
});

describe('serializeQuestionListQuery', () => {
  it('writes the empty query as an empty string', () => {
    expect(serializeQuestionListQuery(EMPTY_QUESTION_LIST_QUERY)).toBe('');
  });

  it('round-trips every filter', () => {
    const search = serializeQuestionListQuery(FULL);
    expect(search.startsWith('?')).toBe(true);
    expect(parse(search.slice(1))).toEqual(FULL);
  });

  it.each(['visible', 'hidden', 'draft'] as const)('round-trips status %s', (status) => {
    const query = { ...EMPTY_QUESTION_LIST_QUERY, status };
    expect(parse(serializeQuestionListQuery(query).slice(1))).toEqual(query);
  });
});

describe('hasActiveFilter', () => {
  it('is false for the empty query', () => {
    expect(hasActiveFilter(EMPTY_QUESTION_LIST_QUERY)).toBe(false);
  });

  it.each([
    { election: ELECTION },
    { constituency: CONSTITUENCY },
    { entityType: 'candidate' as const },
    { categoryType: 'opinion' as const },
    { status: 'draft' as const }
  ])('is true for the single filter %j', (filter) => {
    expect(hasActiveFilter({ ...EMPTY_QUESTION_LIST_QUERY, ...filter })).toBe(true);
  });
});

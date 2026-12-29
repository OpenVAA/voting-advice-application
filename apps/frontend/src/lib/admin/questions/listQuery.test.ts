import { describe, expect, it } from 'vitest';
import { QUESTION_LIST_QUERY } from './listQuery';
import type { QuestionListQuery } from './listQuery';

const ELECTIONS = ['11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333333'];
const CONSTITUENCY = '22222222-2222-4222-8222-222222222222';

/** Parse a query string as the address bar hands it over. */
function parse(search: string): QuestionListQuery {
  return QUESTION_LIST_QUERY.parse(new URLSearchParams(search));
}

describe('QUESTION_LIST_QUERY', () => {
  it('reads and writes the search, several values of every filter and the order', () => {
    const query: QuestionListQuery = {
      q: 'tax',
      type: ['boolean', 'number'],
      election: ELECTIONS,
      constituency: [CONSTITUENCY],
      entityType: ['organization'],
      categoryType: ['info', 'opinion'],
      status: ['draft', 'hiddenByCategory'],
      sort: { column: 'candidates', direction: 'descending' }
    };
    expect(parse(QUESTION_LIST_QUERY.serialize(query))).toEqual(query);
  });

  it.each(['', 'status=published', 'entityType=faction', 'categoryType=default', 'election=not-a-uuid', 'sort=id'])(
    'reads "%s" as nothing set',
    (search) => {
      expect(parse(search)).toEqual({});
    }
  );

  it('drops the values it does not know and those given twice', () => {
    expect(parse('status=draft,published,draft').status).toEqual(['draft']);
  });
});

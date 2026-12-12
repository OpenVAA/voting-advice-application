import { describe, expect, it } from 'vitest';
import { entityPageOf } from './contestantEntityPage';

const UUID = '3f2b8c1e-9a4d-4e6f-8b7a-0c1d2e3f4a5b';

describe('entityPageOf', () => {
  it('names the page of one question by its id', () => {
    expect(entityPageOf(`questions/${UUID}`)).toEqual({ route: 'ContestantAppQuestion', questionId: UUID });
  });
});

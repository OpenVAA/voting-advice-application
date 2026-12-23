/**
 * `supportEntityOf`: the entity a page's route params or query name, checked for its shape alone.
 */

import { describe, expect, it } from 'vitest';
import { supportEntityOf } from './supportOpenInput';

const ID = '00000000-0000-4000-8000-0000000000cc';

describe('supportEntityOf', () => {
  it.each(['candidate', 'organization'])('answers a served entity type with a canonical uuid (%s)', (type) => {
    expect(supportEntityOf(type, ID)).toEqual({ type, id: ID });
  });

  it.each([
    ['no type', undefined, ID],
    ['no id', 'candidate', null],
    ['an empty id', 'candidate', ''],
    ['an id that is not a uuid', 'candidate', 'not-a-uuid'],
    ['an upper-case uuid', 'candidate', ID.toUpperCase().replace('CC', 'CD')],
    ['an entity type the app does not serve', 'alliance', ID],
    ['a type that is no entity type', 'robot', ID]
  ])('answers nothing for %s', (_, type, id) => {
    expect(supportEntityOf(type, id)).toBeUndefined();
  });
});

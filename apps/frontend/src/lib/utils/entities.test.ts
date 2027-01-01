import { ENTITY_TYPE, OBJECT_TYPE } from '@openvaa/data';
import { Match } from '@openvaa/matching';
import { describe, expect, it } from 'vitest';
import { nominationOrEntityId } from './entities';

const entity = { id: 'entity', type: ENTITY_TYPE.Candidate };
const nomination = { id: 'nomination', objectType: OBJECT_TYPE.CandidateNomination, entity };

describe('nominationOrEntityId', () => {
  it.each([
    ['an entity', entity, 'entity'],
    ['a nomination', nomination, 'nomination'],
    ['a matched entity', new Match({ target: entity as never, distance: 0 }), 'entity'],
    ['a matched nomination', new Match({ target: nomination as never, distance: 0 }), 'nomination']
  ])('identifies %s', (_, item, id) => {
    expect(nominationOrEntityId(item as unknown as MaybeWrappedEntityVariant)).toBe(id);
  });
});

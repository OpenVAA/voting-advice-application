/**
 * An entity's card as one line of text: what of the card it holds, and in which order.
 */

import { ENTITY_TYPE, OBJECT_TYPE } from '@openvaa/data';
import { Match } from '@openvaa/matching';
import { describe, expect, it } from 'vitest';
import { entityText } from './entityText';
import type { AppContext } from '#lib/contexts/app/index.ts';

const t = ((key: string, params?: object) =>
  [key.split('.').at(-1), ...Object.values(params ?? {})].join('|')) as unknown as AppContext['t'];

const alice = { id: 'a', type: ENTITY_TYPE.Candidate, name: 'Alice' };

function nominated(rest: object = {}): MaybeWrappedEntityVariant {
  return {
    id: 'n',
    objectType: OBJECT_TYPE.CandidateNomination,
    entity: alice,
    ...rest
  } as unknown as MaybeWrappedEntityVariant;
}

describe('entityText', () => {
  it('has the name, the party, the election symbol and the score', () => {
    const target = nominated({ electionSymbol: '12', parentNomination: { name: 'Party' } });
    const match = new Match({ distance: 0.25, target: target as never }) as unknown as MaybeWrappedEntityVariant;
    expect(entityText(match, t)).toBe('Alice, Party, labelAndValue|candidate|12, scoreAndLabel|75');
  });

  it('leaves out what the entity has not', () => {
    expect(entityText(nominated(), t)).toBe('Alice');
  });
});

/**
 * What the database's answer to a link request is read as.
 */

import { describe, expect, it } from 'vitest';
import { readLinkEligibility } from './linkEligibility.ts';

const ADDRESS = 'person@example.org';

describe('readLinkEligibility: what the database’s answer to a link request is read as', () => {
  it.each([['recovery'], ['sign-in']] as Array<['recovery' | 'sign-in']>)(
    'reads the address and the kind of mail of an answer naming %s',
    (mail) => {
      expect(readLinkEligibility({ email: ADDRESS, mail })).toEqual({ address: ADDRESS, mail });
    }
  );

  it('reads the two members it knows and no other', () => {
    const read = readLinkEligibility({ email: ADDRESS, mail: 'recovery', user_id: 'x', reason: 'holder' });
    expect(Object.keys(read ?? {}).sort()).toEqual(['address', 'mail']);
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['a bare address', ADDRESS],
    ['a number', 7],
    ['an array', [ADDRESS, 'recovery']],
    ['an object with a blank address', { email: '', mail: 'recovery' }],
    ['an object with no address', { mail: 'recovery' }],
    ['an object whose address is not a string', { email: 7, mail: 'recovery' }],
    ['an object naming a third kind of mail', { email: ADDRESS, mail: 'invite' }],
    ['an object naming no kind of mail', { email: ADDRESS }],
    ['an object naming its kind in another case', { email: ADDRESS, mail: 'Recovery' }]
  ])('reads %s as null', (_label, answer) => {
    expect(readLinkEligibility(answer)).toBeNull();
  });
});

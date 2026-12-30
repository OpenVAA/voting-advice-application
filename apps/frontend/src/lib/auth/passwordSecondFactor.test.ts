/**
 * When a password needs the second factor first: exactly when the account has a verified factor and the session's token is not `aal2`.
 */

import { describe, expect, it } from 'vitest';
import { passwordNeedsSecondFactor } from './passwordSecondFactor';

/** A session whose token states the given assurance level. */
function sessionAt(aal?: string) {
  return { access_token: `header.${btoa(JSON.stringify({ aal }))}.signature` };
}

/** A user with one factor of each given status. */
function userWith(...statuses: Array<'verified' | 'unverified'>) {
  return { factors: statuses.map((status) => ({ status })) };
}

describe('passwordNeedsSecondFactor', () => {
  it.each([
    ['a verified factor and an aal1 session', userWith('verified'), 'aal1', true],
    ['a verified factor beside an unconfirmed one', userWith('unverified', 'verified'), 'aal1', true],
    ['a verified factor and a token without a level', userWith('verified'), undefined, true],
    ['a verified factor and an aal2 session', userWith('verified'), 'aal2', false],
    ['an unconfirmed factor alone', userWith('unverified'), 'aal1', false],
    ['no factors', {}, 'aal1', false],
    ['no user', null, 'aal1', false]
  ])('answers for %s', (_name, user, aal, expected) => {
    expect(passwordNeedsSecondFactor({ session: sessionAt(aal), user })).toBe(expected);
  });
});

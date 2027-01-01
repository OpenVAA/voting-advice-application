/**
 * The settings page's server load: it says whether the page must ask for the account's second factor before a new password.
 */

import { describe, expect, it } from 'vitest';
import { load } from './+page.server';

type FakeEvent = { locals: { safeGetSession: () => Promise<{ session: unknown; user: unknown }> } };
const runLoad = load as unknown as (event: FakeEvent) => Promise<unknown>;

const WITH_FACTOR = { id: 'user-1', factors: [{ status: 'verified' }] };

/** A session whose token states an assurance level. */
function sessionAt(aal: 'aal1' | 'aal2') {
  return { access_token: `header.${btoa(JSON.stringify({ aal }))}.signature` };
}

describe('the settings page load', () => {
  it.each([
    ['a factor the session has not given', sessionAt('aal1'), WITH_FACTOR, true],
    ['a factor the session has given', sessionAt('aal2'), WITH_FACTOR, false],
    ['no factor', sessionAt('aal1'), { id: 'user-1' }, false],
    ['no session', null, null, false]
  ])('answers %s', async (_, session, user, secondFactorNeeded) => {
    const data = await runLoad({ locals: { safeGetSession: async () => ({ session, user }) } });
    expect(data).toEqual({ secondFactorNeeded });
  });
});

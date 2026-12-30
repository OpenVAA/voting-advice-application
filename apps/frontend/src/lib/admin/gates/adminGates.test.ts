/**
 * The Admin App's gate list: its content, its frozenness and what the shared runner answers over it.
 *
 * The list holds the set-password gate and the second factor. An identity provider's account holds no admin grant, and the terms of use cover the content an entity publishes, so neither of the Contestant App's other two gates is asked here: a user whose terms of use are unaccepted, or whose address state is `none`, is asked for nothing.
 */

import { describe, expect, it } from 'vitest';
import { firstNeededGate, SET_PASSWORD_GATE } from '#lib/auth/gates/index.ts';
import { ADMIN_GATES } from './adminGates';
import type { BasicUserData, SecondFactorState } from '#lib/api/base/dataWriter.type.ts';
import type { AddressStateName } from '#lib/contestant/utils/identityProviderAccount.ts';

/** A session that owes no second factor. */
const NOT_OWED: SecondFactorState = { enrolled: false, owed: false };

/**
 * User-level data of an admin.
 * @param passwordSet - Whether the account has a password.
 * @param addressState - The state of the account's address. Proved by default.
 * @param termsOfUseAccepted - The stored acceptance time, or `null` for none. None by default.
 * @returns The user.
 */
function adminWith(
  passwordSet: boolean,
  addressState: AddressStateName = 'proved',
  termsOfUseAccepted: string | null = null
): BasicUserData {
  return {
    id: 'admin-1',
    email: addressState === 'proved' ? 'admin@example.test' : '',
    username: addressState === 'proved' ? 'admin@example.test' : '',
    role: 'admin',
    settings: {},
    termsOfUseAccepted,
    passwordSet,
    address:
      addressState === 'pending'
        ? { state: 'pending', email: 'pending@example.test' }
        : addressState === 'none'
          ? { state: 'none', pendingTaken: false }
          : { state: 'proved' },
    ownOrganizationId: null,
    ownOrganizationUnnamed: false
  };
}

describe('ADMIN_GATES — the gates of the Admin App, in the order they are asked', () => {
  it('holds the second factor a password waits for, the set-password gate, then the second factor', () => {
    expect(
      ADMIN_GATES.map((gate) => gate.id),
      'The gate list changed. A gate added without its own cases in this file would ship a gate nothing here measures; add the cases with the entry.'
    ).toEqual(['secondFactor', 'setPassword', 'secondFactor']);
    expect(ADMIN_GATES[1]).toBe(SET_PASSWORD_GATE);
  });

  it('is frozen, and a write to it throws', () => {
    expect(Object.isFrozen(ADMIN_GATES), 'The gate list is not frozen.').toBe(true);
    expect(() => {
      (ADMIN_GATES as Array<unknown>).push({ id: 'other', isNeeded: () => true });
    }, 'Appending to the gate list did not throw.').toThrow();
    expect(ADMIN_GATES.map((gate) => gate.id)).toEqual(['secondFactor', 'setPassword', 'secondFactor']);
  });
});

describe('firstNeededGate over ADMIN_GATES', () => {
  it('asks a passwordless admin on a proved address for a password', () => {
    expect(
      firstNeededGate({ user: adminWith(false), secondFactor: NOT_OWED, passwordNeedsSecondFactor: false }, ADMIN_GATES)
    ).toBe('setPassword');
  });

  it('asks an admin who has no factor yet and owes one for the password, then for the factor', () => {
    const facts = { secondFactor: { enrolled: false, owed: true }, passwordNeedsSecondFactor: false };
    expect(firstNeededGate({ user: adminWith(false), ...facts }, ADMIN_GATES)).toBe('setPassword');
    expect(firstNeededGate({ user: adminWith(true), ...facts }, ADMIN_GATES)).toBe('secondFactor');
  });

  it.each([true, false])(
    'asks a passwordless admin with a factor for it before the password, whether or not it is owed (%s)',
    (owed) => {
      const user = adminWith(false);
      const before = { user, secondFactor: { enrolled: true, owed }, passwordNeedsSecondFactor: true };
      expect(firstNeededGate(before, ADMIN_GATES)).toBe('secondFactor');
      const given = { user, secondFactor: { enrolled: true, owed: false }, passwordNeedsSecondFactor: false };
      expect(firstNeededGate(given, ADMIN_GATES)).toBe('setPassword');
    }
  );

  it('asks an admin with a password for a factor only when the session owes it', () => {
    const user = adminWith(true);
    const owed = { user, secondFactor: { enrolled: true, owed: true }, passwordNeedsSecondFactor: true };
    expect(firstNeededGate(owed, ADMIN_GATES)).toBe('secondFactor');
    const optional = { ...owed, secondFactor: { enrolled: true, owed: false } };
    expect(firstNeededGate(optional, ADMIN_GATES)).toBeNull();
  });

  it('asks an admin with a password for nothing', () => {
    expect(
      firstNeededGate({ user: adminWith(true), secondFactor: NOT_OWED, passwordNeedsSecondFactor: false }, ADMIN_GATES)
    ).toBeNull();
  });

  it('asks an admin with a password whose terms of use are unaccepted for nothing', () => {
    expect(
      firstNeededGate(
        { user: adminWith(true, 'proved', null), secondFactor: NOT_OWED, passwordNeedsSecondFactor: false },
        ADMIN_GATES
      )
    ).toBeNull();
  });

  it('asks an account whose address state is none for nothing, with or without a password', () => {
    expect(
      firstNeededGate(
        { user: adminWith(false, 'none'), secondFactor: NOT_OWED, passwordNeedsSecondFactor: false },
        ADMIN_GATES
      )
    ).toBeNull();
    expect(
      firstNeededGate(
        { user: adminWith(true, 'none'), secondFactor: NOT_OWED, passwordNeedsSecondFactor: false },
        ADMIN_GATES
      )
    ).toBeNull();
  });

  it('asks an account whose address is pending for nothing', () => {
    expect(
      firstNeededGate(
        { user: adminWith(false, 'pending'), secondFactor: NOT_OWED, passwordNeedsSecondFactor: false },
        ADMIN_GATES
      )
    ).toBeNull();
  });
});

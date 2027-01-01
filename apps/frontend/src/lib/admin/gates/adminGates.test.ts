/**
 * The Admin App's gate list: its content, its frozenness and what the shared runner answers over it.
 *
 * The list holds the set-password gate and the second factor. An identity provider's account holds no admin grant, and the terms of use cover the content an entity publishes, so neither of the Contestant App's other two gates is asked here: a user whose terms of use are unaccepted, or whose address state is `none`, is asked for nothing.
 */

import { describe, expect, it } from 'vitest';
import { firstNeededGate, SECOND_FACTOR_BEFORE_PASSWORD_GATE, SET_PASSWORD_GATE } from '#lib/auth/gates/index.ts';
import { ADMIN_GATES } from './adminGates';
import type { BasicUserData, SecondFactorState } from '#lib/api/base/dataWriter.type.ts';
import type { AddressStateName } from '#lib/contestant/utils/identityProviderAccount.ts';

/** A session that owes no second factor. */
const NOT_OWED: SecondFactorState = { enrolled: false, owed: false, required: false };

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

/**
 * The gate an admin is shown.
 * @param user - The user-level data.
 * @param secondFactor - The state of the account's second factor. Not owed by default.
 * @param passwordNeedsSecondFactor - Whether a new password needs the factor first. Not by default.
 * @returns The gate's id, or `null`.
 */
function gateOf(user: BasicUserData, secondFactor = NOT_OWED, passwordNeedsSecondFactor = false) {
  return firstNeededGate({ user, secondFactor, passwordNeedsSecondFactor }, ADMIN_GATES);
}

describe('ADMIN_GATES — the gates of the Admin App, in the order they are asked', () => {
  it('holds the second factor a password waits for, the set-password gate, then the second factor', () => {
    expect(
      ADMIN_GATES.map((gate) => gate.id),
      'The gate list changed. A gate added without its own cases in this file would ship a gate nothing here measures; add the cases with the entry.'
    ).toEqual(['secondFactor', 'setPassword', 'secondFactor']);
    expect(ADMIN_GATES[0]).toBe(SECOND_FACTOR_BEFORE_PASSWORD_GATE);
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
    expect(gateOf(adminWith(false))).toBe('setPassword');
  });

  it('asks an admin who has no factor yet and owes one for the password, then for the factor', () => {
    const secondFactor = { enrolled: false, owed: true, required: true };
    expect(gateOf(adminWith(false), secondFactor)).toBe('setPassword');
    expect(gateOf(adminWith(true), secondFactor)).toBe('secondFactor');
  });

  it('asks a passwordless admin whose account has a factor for it before the password', () => {
    const user = adminWith(false);
    const secondFactor = { enrolled: true, owed: true, required: true };
    expect(gateOf(user, secondFactor, true)).toBe('secondFactor');
    expect(gateOf(user, { ...secondFactor, owed: false })).toBe('setPassword');
  });

  it('asks an admin with a password for a factor the session owes', () => {
    const secondFactor = { enrolled: true, owed: true, required: true };
    expect(gateOf(adminWith(true), secondFactor)).toBe('secondFactor');
  });

  it('asks an admin with a password for nothing', () => {
    expect(gateOf(adminWith(true))).toBeNull();
  });

  it('asks an admin with a password whose terms of use are unaccepted for nothing', () => {
    expect(gateOf(adminWith(true, 'proved', null))).toBeNull();
  });

  it('asks an account whose address state is none for nothing, with or without a password', () => {
    expect(gateOf(adminWith(false, 'none'))).toBeNull();
    expect(gateOf(adminWith(true, 'none'))).toBeNull();
  });

  it('asks an account whose address is pending for nothing', () => {
    expect(gateOf(adminWith(false, 'pending'))).toBeNull();
  });
});

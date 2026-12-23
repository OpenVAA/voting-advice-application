/**
 * Unit tests for the address prefixes of the invitation tests and for the addresses built on them.
 *
 * Run: yarn vitest run --config tests/vitest.config.ts invitationConstants
 */
import { describe, expect, it } from 'vitest';
import * as invitationConstants from './invitationConstants';
import { freshInvitationAddress, freshPassword, INVITATION_ADDRESS_PREFIXES } from './invitationConstants';

describe('INVITATION_ADDRESS_PREFIXES', () => {
  it('is a frozen list in which no prefix is the beginning of another, so a cleanup by prefix removes one spec’s addresses only', () => {
    expect(Array.isArray(INVITATION_ADDRESS_PREFIXES) && Object.isFrozen(INVITATION_ADDRESS_PREFIXES)).toBe(true);
    expect(INVITATION_ADDRESS_PREFIXES.length).toBeGreaterThan(1);
    const clashes = INVITATION_ADDRESS_PREFIXES.flatMap((prefix, index) =>
      INVITATION_ADDRESS_PREFIXES.filter((other, otherIndex) => otherIndex !== index && other.startsWith(prefix)).map(
        (other) => `"${prefix}" begins "${other}"`
      )
    );
    expect(clashes).toEqual([]);
  });

  it('holds the value of every exported `_ADDRESS_PREFIX` constant', () => {
    const prefixes = Object.entries(invitationConstants).filter(([name]) => name.endsWith('_ADDRESS_PREFIX'));
    expect(prefixes.length).toBeGreaterThan(1);
    const missing = prefixes
      .filter(([, value]) => !INVITATION_ADDRESS_PREFIXES.includes(String(value)))
      .map(([name]) => name);
    expect(missing).toEqual([]);
  });
});

describe('freshInvitationAddress', () => {
  it('builds, for every prefix, a lower-case address that begins with it', () => {
    const built = INVITATION_ADDRESS_PREFIXES.map((prefix) => ({ prefix, address: freshInvitationAddress(prefix) }));
    expect(built.length).toBeGreaterThan(1);
    for (const { prefix, address } of built) {
      expect(address.startsWith(prefix)).toBe(true);
      expect(address).toBe(address.toLowerCase());
    }
  });
});

describe('freshPassword', () => {
  it('builds a different password on every call, with a lower-case and an upper-case letter, a digit and a symbol', () => {
    const passwords = [freshPassword(), freshPassword()];
    expect(new Set(passwords).size).toBe(2);
    for (const password of passwords) {
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/[A-Z]/);
      expect(password).toMatch(/[0-9]/);
      expect(password).toMatch(/[^A-Za-z0-9]/);
    }
  });
});

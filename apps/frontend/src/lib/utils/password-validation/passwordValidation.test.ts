import { describe, expect, test } from 'vitest';
import { validatePasswordDetails } from './passwordValidation';

/**
 * The overall verdict for a password.
 * @param password - The password to validate.
 * @param username - The username the password must not contain.
 * @returns Whether every enforced requirement is met.
 */
function isValidPassword(password: string, username?: string): boolean {
  return validatePasswordDetails(password, username).status;
}

describe('validatePasswordDetails status', () => {
  test('Should return false for a password shorter than the minimum length', () => {
    expect(isValidPassword('short')).toBe(false);
  });
  test('Should return false for a password containing the username', () => {
    expect(isValidPassword('password123!', 'password')).toBe(false);
  });
  test.each([
    ['a product word in any case', 'my-OpenVAA-secret', []],
    ['a word of the application name', 'kuntavaalit-2029!', ['Kuntavaalit 2029 – Testi']],
    ['a word of a name with punctuation', 'x9-election-x9', ['The Election/Compass']]
  ])('Should return false for a password containing %s', (_name, password, words) => {
    expect(validatePasswordDetails(password, '', words).status).toBe(false);
  });
  test('Should not look for context words shorter than four characters', () => {
    expect(validatePasswordDetails('quiet-brave-vaa-violin', '', ['VAA of us']).status).toBe(true);
  });
  test('Should return true for a password with every character class', () => {
    expect(isValidPassword('ValidPassword123!')).toBe(true);
  });
  test.each([
    ['letters and digits with no symbol', 'NoSymbolsHere123'],
    ['lowercase letters only', 'lowercaseonly'],
    ['uppercase letters and a symbol', 'UPPERCASE-ONLY'],
    ['a lowercase passphrase', 'correct-horse-battery-staple'],
    ['digits only', '40291736'],
    ['three groups of six joined by hyphens', 'qWbz4k-Fjv7Yu-9KyqzB'],
    ['15 upper, lower and digit characters', 'bF4jK7qU2vY9zB3'],
    ['15 characters with a symbol', 'bF4!jK7#qU2vY9z'],
    ['an 18-character lowercase passphrase', 'quiet-brave-violin']
  ])('Should return true for %s', (_name, password) => {
    expect(isValidPassword(password)).toBe(true);
  });
});

describe('validatePasswordDetails', () => {
  test('Should enforce only the length, username and context word rules', () => {
    const { details } = validatePasswordDetails('');
    const enforced = Object.keys(details).filter((key) => details[key].enforced);
    expect(enforced.sort()).toEqual(['contextWord', 'length', 'username']);
  });
  test('Should show the character classes as positive rules that are not enforced', () => {
    const { details } = validatePasswordDetails('');
    for (const key of ['uppercase', 'lowercase', 'number', 'symbol']) {
      expect(details[key]).toEqual(
        expect.objectContaining({ enforced: false, message: `contestantApp.register.passwordValidation.${key}` })
      );
      expect(details[key].negative).toBeFalsy();
    }
  });
  test.each([
    ['uppercase', 'A', true],
    ['uppercase', 'a1!', false],
    ['lowercase', 'a', true],
    ['lowercase', 'A1!', false],
    ['number', '7', true],
    ['number', 'aA!', false],
    ['symbol', '!', true],
    ['symbol', 'aA1', false],
    ['uppercase', 'Ä', true],
    ['lowercase', 'ö', true]
  ])('Should judge the %s class of %j as %s', (key, password, met) => {
    expect(validatePasswordDetails(password).details[key].status).toBe(met);
  });
  test('Should keep a valid password valid when every character class is missing', () => {
    const result = validatePasswordDetails('lowercaseonly');
    expect(result.status).toBe(true);
    expect(result.details.uppercase.status).toBe(false);
    expect(result.details.number.status).toBe(false);
    expect(result.details.symbol.status).toBe(false);
  });
  test('Should return false when the password contains the username as a substring', () => {
    const result = validatePasswordDetails('user1234!', 'user');
    expect(result.status).toBe(false);
    expect(result.details.username.status).toBe(false);
  });
  test('Should return true when the password is valid and the username is an empty string', () => {
    const result = validatePasswordDetails('ValidPass123!', '');
    expect(result.status).toBe(true);
    expect(result.details.length.status).toBe(true);
    expect(result.details.username.status).toBe(true);
    expect(result.details.repetition.status).toBe(true);
  });
  test('Should return false when the password is too short', () => {
    const result = validatePasswordDetails('Short1!', 'user');
    expect(result.status).toBe(false);
    expect(result.details.length.status).toBe(false);
    expect(result.details.length.message).toBe('contestantApp.register.passwordValidation.length');
  });
  test('Should flag repeated characters at the repetition limit (4)', () => {
    const result = validatePasswordDetails('aaaa123!', 'user');
    expect(result.details.repetition.status).toBe(false);
  });
  test('Should keep a password valid when only the non-enforced repetition rule fails', () => {
    const result = validatePasswordDetails('aaaaaaBBB123!');
    expect(result.status).toBe(true);
    expect(result.details.repetition.status).toBe(false);
    expect(result.details.repetition.message).toBe('contestantApp.register.passwordValidation.repetition');
  });
});

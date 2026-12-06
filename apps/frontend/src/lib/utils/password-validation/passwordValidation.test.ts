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
  test('Should return true for a password with every character class', () => {
    expect(isValidPassword('ValidPassword123!')).toBe(true);
  });
  test.each([
    ['letters and digits with no symbol', 'NoSymbolsHere123'],
    ['lowercase letters only', 'lowercaseonly'],
    ['uppercase letters and a symbol', 'UPPERCASE-ONLY'],
    ['a lowercase passphrase', 'correct-horse-battery-staple'],
    ['digits only', '40291736']
  ])('Should return true for %s', (_name, password) => {
    expect(isValidPassword(password)).toBe(true);
  });
});

describe('validatePasswordDetails', () => {
  test('Should declare only the length, username and repetition rules', () => {
    expect(Object.keys(validatePasswordDetails('').details).sort()).toEqual(['length', 'repetition', 'username']);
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

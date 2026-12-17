import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resolvePublishableKey } from './publishableKey';

/**
 * Specification for `resolvePublishableKey`: it returns the trimmed public key every Supabase client factory is created with, and when the key is unset it throws an error that names the variable and how to set it, in every mode, holding no value.
 */

/** The `constants` the resolver reads, replaced per case. */
const { constants } = vi.hoisted(() => ({ constants: { PUBLIC_SUPABASE_PUBLISHABLE_KEY: '' } }));

vi.mock('#lib/utils/constants.ts', () => ({ constants }));

/**
 * Run the resolver and return the message of the error it throws.
 * @returns The message, or the empty string when nothing was thrown.
 */
function thrownMessage(): string {
  try {
    resolvePublishableKey();
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  return '';
}

/**
 * A JWT-shaped string with the given payload and a placeholder header and signature.
 * @param payload - The payload's JSON text.
 * @returns The three dot-separated segments, the payload base64url-encoded.
 */
function jwtWithPayload(payload: string): string {
  return ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(payload, 'utf8').toString('base64url'), 'signature'].join('.');
}

describe('resolvePublishableKey', () => {
  beforeEach(() => {
    constants.PUBLIC_SUPABASE_PUBLISHABLE_KEY = '';
  });

  it('returns the key when one is set', () => {
    constants.PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'value-of-publishable-key';
    expect(resolvePublishableKey()).toBe('value-of-publishable-key');
  });

  it('returns the key trimmed of surrounding whitespace', () => {
    constants.PUBLIC_SUPABASE_PUBLISHABLE_KEY = '  value-of-publishable-key \n';
    expect(resolvePublishableKey()).toBe('value-of-publishable-key');
  });

  it.each([
    ['empty', ''],
    ['only spaces', '   '],
    ['only a tab and a newline', '\t\n']
  ])('throws an error naming the variable when the key is %s', (_label, value) => {
    constants.PUBLIC_SUPABASE_PUBLISHABLE_KEY = value;
    expect(() => resolvePublishableKey()).toThrow(Error);
    expect(thrownMessage().startsWith('PUBLIC_SUPABASE_PUBLISHABLE_KEY is required but not set. ')).toBe(true);
  });

  it('names the root `.env`, `.env.example` and the PUBLISHABLE_KEY line of `supabase status -o env` as the remedy', () => {
    const message = thrownMessage();
    expect(message).toContain('`.env`');
    expect(message).toContain('`.env.example`');
    expect(message).toContain('`supabase status -o env`');
    expect(message).toContain('PUBLISHABLE_KEY');
  });

  it.each([
    ['a secret key', 'sb_secret_' + 'value-of-secret-key'],
    ['a JWT whose role is service_role', jwtWithPayload('{"role":"service_role"}')],
    ['a JWT whose payload cannot be read', 'eyJhbGciOiJIUzI1NiJ9.not-json.signature']
  ])('throws an error naming the variable, and not the value, when the key is %s', (_label, key) => {
    constants.PUBLIC_SUPABASE_PUBLISHABLE_KEY = key;
    expect(() => resolvePublishableKey()).toThrow(Error);
    const message = thrownMessage();
    expect(message.startsWith('PUBLIC_SUPABASE_PUBLISHABLE_KEY holds a key that bypasses row-level security')).toBe(
      true
    );
    expect(message).not.toContain(key);
  });

  it.each([
    ['a publishable key', 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH'],
    ['a JWT whose role is anon', jwtWithPayload('{"role":"anon"}')]
  ])('returns the key when it is %s', (_label, key) => {
    constants.PUBLIC_SUPABASE_PUBLISHABLE_KEY = key;
    expect(resolvePublishableKey()).toBe(key);
  });

  it('holds no value of the environment, and no name of a legacy key', () => {
    constants.PUBLIC_SUPABASE_PUBLISHABLE_KEY = '   ';
    const blank = thrownMessage();
    constants.PUBLIC_SUPABASE_PUBLISHABLE_KEY = '';
    // The same message for two different blank values: nothing of the value is interpolated.
    expect(thrownMessage()).toBe(blank);
    expect(blank).not.toMatch(/ANON|SERVICE_ROLE/);
  });
});

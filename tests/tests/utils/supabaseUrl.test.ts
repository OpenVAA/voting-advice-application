import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserSupabaseUrl, supabaseUrl } from './supabaseUrl';

describe('supabaseUrl', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('answers SUPABASE_URL, trimmed', () => {
    vi.stubEnv('SUPABASE_URL', ' http://127.0.0.1:54321 ');
    expect(supabaseUrl()).toBe('http://127.0.0.1:54321');
  });

  it.each([
    ['unset', undefined],
    ['blank', '   ']
  ])('throws naming SUPABASE_URL when it is %s', (_case, value) => {
    vi.stubEnv('SUPABASE_URL', value);
    expect(() => supabaseUrl()).toThrow(/SUPABASE_URL is not set/);
  });
});

describe('browserSupabaseUrl', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('prefers the address the browser is given, without a trailing slash', () => {
    vi.stubEnv('PUBLIC_SUPABASE_URL', ' https://browser.example/ ');
    vi.stubEnv('SUPABASE_URL', 'https://harness.example');
    expect(browserSupabaseUrl()).toBe('https://browser.example');
  });

  it('falls back to SUPABASE_URL, and throws naming both variables when neither is set', () => {
    vi.stubEnv('PUBLIC_SUPABASE_URL', undefined);
    vi.stubEnv('SUPABASE_URL', 'https://harness.example');
    expect(browserSupabaseUrl()).toBe('https://harness.example');
    vi.stubEnv('SUPABASE_URL', undefined);
    expect(() => browserSupabaseUrl()).toThrow(/PUBLIC_SUPABASE_URL nor SUPABASE_URL/);
  });
});

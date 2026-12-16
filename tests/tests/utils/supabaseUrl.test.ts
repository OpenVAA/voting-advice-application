import { afterEach, describe, expect, it, vi } from 'vitest';
import { supabaseUrl } from './supabaseUrl';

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

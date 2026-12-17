import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * The harness's two readers of a Supabase key: each reads one variable, trims it, and throws a message naming that variable and the names it replaces only when it is called.
 */

const NAMES = [
  'PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  'SUPABASE_SECRET_KEY',
  'PUBLIC_SUPABASE_ANON_KEY',
  'SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY'
] as const;

/** Unset every key name for the current test; the stubs are undone after it. */
function clearKeys(): void {
  for (const name of NAMES) vi.stubEnv(name, undefined);
}

afterEach(() => {
  vi.unstubAllEnvs();
});

/** The message a call throws, or `undefined` when it returns. */
function messageOf(call: () => unknown): string | undefined {
  try {
    call();
    return undefined;
  } catch (error) {
    return (error as Error).message;
  }
}

describe('supabasePublishableKey', () => {
  it('imports without throwing when no key is set', async () => {
    clearKeys();
    await expect(import('./supabasePublishableKey')).resolves.toBeDefined();
  });

  it('returns PUBLIC_SUPABASE_PUBLISHABLE_KEY trimmed', async () => {
    clearKeys();
    const { supabasePublishableKey } = await import('./supabasePublishableKey');
    vi.stubEnv('PUBLIC_SUPABASE_PUBLISHABLE_KEY', '  made-up-publishable-key \n');
    expect(supabasePublishableKey()).toBe('made-up-publishable-key');
  });

  it('reads no retired name in its place', async () => {
    clearKeys();
    const { supabasePublishableKey } = await import('./supabasePublishableKey');
    vi.stubEnv('PUBLIC_SUPABASE_ANON_KEY', 'made-up-retired-public-key');
    vi.stubEnv('SUPABASE_ANON_KEY', 'made-up-retired-twin-key');
    const message = messageOf(supabasePublishableKey);
    expect(message).toBeDefined();
    expect(message).not.toContain('made-up');
  });

  it.each([
    ['unset', undefined],
    ['blank', '   ']
  ])('throws naming the variable and the names it replaces when it is %s', async (_case, value) => {
    clearKeys();
    const { supabasePublishableKey } = await import('./supabasePublishableKey');
    if (value !== undefined) vi.stubEnv('PUBLIC_SUPABASE_PUBLISHABLE_KEY', value);
    const message = messageOf(supabasePublishableKey);
    expect(message).toContain('PUBLIC_SUPABASE_PUBLISHABLE_KEY');
    expect(message).toContain('PUBLIC_SUPABASE_ANON_KEY');
    expect(message).toContain('SUPABASE_ANON_KEY');
    expect(message).toMatch(/replaces/);
  });
});

describe('supabaseSecretKey', () => {
  it('imports without throwing when no key is set', async () => {
    clearKeys();
    await expect(import('./supabaseSecretKey')).resolves.toBeDefined();
  });

  it('returns SUPABASE_SECRET_KEY trimmed', async () => {
    clearKeys();
    const { supabaseSecretKey } = await import('./supabaseSecretKey');
    vi.stubEnv('SUPABASE_SECRET_KEY', '\tmade-up-secret-key  ');
    expect(supabaseSecretKey()).toBe('made-up-secret-key');
  });

  it('reads no retired name in its place', async () => {
    clearKeys();
    const { supabaseSecretKey } = await import('./supabaseSecretKey');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'made-up-retired-secret-key');
    const message = messageOf(supabaseSecretKey);
    expect(message).toBeDefined();
    expect(message).not.toContain('made-up');
  });

  it.each([
    ['unset', undefined],
    ['blank', '   ']
  ])('throws naming the variable and the name it replaces when it is %s', async (_case, value) => {
    clearKeys();
    const { supabaseSecretKey } = await import('./supabaseSecretKey');
    if (value !== undefined) vi.stubEnv('SUPABASE_SECRET_KEY', value);
    const message = messageOf(supabaseSecretKey);
    expect(message).toContain('SUPABASE_SECRET_KEY');
    expect(message).toContain('SUPABASE_SERVICE_ROLE_KEY');
    expect(message).toMatch(/replaces/);
  });
});

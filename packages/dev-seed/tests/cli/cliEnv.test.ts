/**
 * The rules the dev-seed CLIs share: the `--project-id` check and the wording of a failed connection.
 */

import { describe, expect, it } from 'vitest';
import { describeCliError, parseProjectIdFlag } from '../../src/cli/cliEnv';

const LOAD_PROJECT = '7d1f6a2e-5b3c-4e8a-9f10-2b4c6d8e0a1b';

describe('parseProjectIdFlag', () => {
  it('refuses a --project-id that is not a UUID', () => {
    expect(() => parseProjectIdFlag('staging', undefined)).toThrow("--project-id must be a UUID (got 'staging')");
    expect(() => parseProjectIdFlag('staging', 'http://127.0.0.1:54321')).toThrow(/UUID/);
  });

  it('refuses a non-local Supabase URL without --project-id', () => {
    expect(() => parseProjectIdFlag(undefined, 'https://guard-probe.invalid')).toThrow(
      'a non-local Supabase host requires --project-id'
    );
  });

  it('needs no --project-id for a local or an unset URL', () => {
    expect(parseProjectIdFlag(undefined, 'http://127.0.0.1:54321')).toBeUndefined();
    expect(parseProjectIdFlag(undefined, undefined)).toBeUndefined();
  });

  it('returns the id in lower case, for a local or a non-local URL', () => {
    expect(parseProjectIdFlag(LOAD_PROJECT.toUpperCase(), 'http://127.0.0.1:54321')).toBe(LOAD_PROJECT);
    expect(parseProjectIdFlag(LOAD_PROJECT, 'https://guard-probe.invalid')).toBe(LOAD_PROJECT);
  });
});

describe('describeCliError', () => {
  it.each(['fetch failed', 'connect ECONNREFUSED 127.0.0.1:9', 'getaddrinfo ENOTFOUND x.invalid'])(
    "rewords '%s' as an unreachable Supabase at the URL",
    (message) => {
      expect(describeCliError(new Error(message), 'http://127.0.0.1:9')).toBe(
        "Cannot reach Supabase at http://127.0.0.1:9. Is 'supabase start' running?"
      );
    }
  );

  it('says SUPABASE_URL is not set when no URL is given', () => {
    expect(describeCliError(new Error('fetch failed'), undefined)).toBe(
      'Cannot reach Supabase: SUPABASE_URL is not set.'
    );
  });

  it('passes any other message through', () => {
    expect(describeCliError(new Error('boom'), 'http://127.0.0.1:9')).toBe('boom');
    expect(describeCliError('plain', undefined)).toBe('plain');
  });
});

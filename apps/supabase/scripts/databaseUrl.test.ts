/**
 * The schema linter's target: an unset `DATABASE_URL` falls back to the local stack and says so, a blank one is an error, and the notice never carries the password.
 */

import { describe, expect, it } from 'vitest';
import { resolveDatabaseUrl } from './lib/databaseUrl.mjs';

const LOCAL_DEFAULT = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';

describe('resolveDatabaseUrl', () => {
  it('falls back to the local stack when DATABASE_URL is unset and names it', () => {
    const { url, notice, target } = resolveDatabaseUrl({});
    expect(url).toBe(LOCAL_DEFAULT);
    expect(target).toBe('127.0.0.1:54322/postgres');
    expect(notice).toContain('127.0.0.1:54322/postgres');
    expect(notice).toContain('DATABASE_URL');
    expect(notice).not.toContain('postgres:postgres@');
  });

  it.each(['', '   ', '\t\n'])('throws naming DATABASE_URL when it is blank (%j)', (value) => {
    expect(() => resolveDatabaseUrl({ DATABASE_URL: value })).toThrow(/DATABASE_URL/);
  });

  it('returns a set DATABASE_URL unchanged and names its target without the password', () => {
    const set = 'postgresql://linter:s3cret-pass@db.example.test:6543/vaa';
    const { url, notice, target } = resolveDatabaseUrl({ DATABASE_URL: set });
    expect(url).toBe(set);
    expect(target).toBe('db.example.test:6543/vaa');
    expect(notice).toContain(target);
    expect(notice).not.toContain('s3cret-pass');
    expect(notice).not.toContain('linter');
  });
});

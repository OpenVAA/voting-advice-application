// @vitest-environment node
/**
 * `readProjectForHost` against a live local Supabase, through an anonymous client.
 *
 * What it proves, with three hosts the file writes: `A` verified on an active project, `B` unverified on the same project and `C` verified on an archived project.
 *
 * 1. A verified host of an active project answers that project, and so does the same host in upper case with a port and a trailing dot.
 * 2. An unverified host, a verified host of an archived project, an unknown host, an empty host and a `*.cloudfront.net` name answer `null`.
 *
 * Setup. No API role can write this fixture: the service role only reads `project_domains`, no role may set `verified_at` or `projects.status`, and a `subdomain` host needs a tenant zone the stock stack does not have. The rows are therefore written as the local Postgres superuser through `psql`. Every value interpolated into the SQL is a run-generated uuid or a host built from it, never outside input. The teardown deletes the run's account, and the cascade removes its projects and their hosts.
 *
 * Gating: the file runs only when `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` are both set, and skips otherwise, which includes the default unit run: a checkout with a stack slot sets the address there, but no key. The CI job `dev-seed-integration` in `.github/workflows/main.yaml` runs it against the stack it starts. A run that is meant to execute it sets `PROJECT_FOR_HOST_INTEGRATION_REQUIRED=1`, which makes the file throw at import when any of them is unset, so it cannot skip silently.
 *
 * To run it, with the local stack up: `SUPABASE_URL=… SUPABASE_PUBLISHABLE_KEY=… PROJECT_FOR_HOST_INTEGRATION_REQUIRED=1 yarn workspace @openvaa/frontend vitest run projectForHost.integration`. `DATABASE_URL` defaults to the local stack's Postgres.
 */

import { execFileSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readProjectForHost } from './projectForHost';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseDatabase } from '../supabaseAdapter.type';

const SUPABASE_URL = process.env.SUPABASE_URL ?? '';
const PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY ?? '';
const DATABASE_URL = process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const hasSupabase = Boolean(SUPABASE_URL && PUBLISHABLE_KEY);

if (process.env.PROJECT_FOR_HOST_INTEGRATION_REQUIRED === '1' && !hasSupabase) {
  throw new Error(
    'PROJECT_FOR_HOST_INTEGRATION_REQUIRED=1 but SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY is unset. This file is required to EXECUTE in this run; ' +
      'skipping it would silently drop the proof that the host lookup and the database agree. ' +
      'Start Supabase and export SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY, or unset the variable.'
  );
}

/** Unique to this run, lower-case hexadecimal and hyphens only, so every host built from it meets the host shape. */
const RUN = crypto.randomUUID();
const HOST_A = `it-${RUN}-a.test`;
const HOST_B = `it-${RUN}-b.test`;
const HOST_C = `it-${RUN}-c.test`;
const HANG_GUARD_MS = 60_000;

/**
 * Run SQL as the local Postgres superuser.
 * @param sql - The statements. Only run-generated values are interpolated into them.
 * @returns What `psql -At` prints.
 */
function psql(sql: string): string {
  return execFileSync('psql', [DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-Atc', sql], { encoding: 'utf8' }).trim();
}

describe.skipIf(!hasSupabase)('readProjectForHost against the database', () => {
  let accountId = '';
  let activeProjectId = '';
  let client: SupabaseClient<SupabaseDatabase>;

  beforeAll(() => {
    accountId = crypto.randomUUID();
    activeProjectId = crypto.randomUUID();
    const archivedProjectId = crypto.randomUUID();
    psql(`
      BEGIN;
      INSERT INTO public.accounts (id, name) VALUES ('${accountId}', 'it-project-for-host-${RUN}');
      INSERT INTO public.projects (id, name, account_id) VALUES
        ('${activeProjectId}', 'it-project-for-host-${RUN}-active', '${accountId}'),
        ('${archivedProjectId}', 'it-project-for-host-${RUN}-archived', '${accountId}');
      INSERT INTO public.project_domains (host, project_id, kind) VALUES
        ('${HOST_A}', '${activeProjectId}', 'custom'),
        ('${HOST_B}', '${activeProjectId}', 'custom'),
        ('${HOST_C}', '${archivedProjectId}', 'custom');
      UPDATE public.project_domains SET verified_at = now() WHERE host IN ('${HOST_A}', '${HOST_C}');
      UPDATE public.projects SET status = 'archived' WHERE id = '${archivedProjectId}';
      COMMIT;
    `);
    client = createClient<SupabaseDatabase>(SUPABASE_URL, PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
  }, HANG_GUARD_MS);

  afterAll(() => {
    if (accountId) psql(`DELETE FROM public.accounts WHERE id = '${accountId}';`);
    expect(psql(`SELECT count(*) FROM public.project_domains WHERE host LIKE 'it-${RUN}-%';`)).toBe('0');
  }, HANG_GUARD_MS);

  it('answers the project of a verified host of an active project', async () => {
    expect(await readProjectForHost(client, HOST_A)).toBe(activeProjectId);
  });

  it('answers the same project for the host in upper case with a port and a trailing dot', async () => {
    expect(await readProjectForHost(client, `${HOST_A.toUpperCase()}:443.`)).toBe(activeProjectId);
    expect(await readProjectForHost(client, `${HOST_A.toUpperCase()}.:443`)).toBe(activeProjectId);
  });

  it('answers null for an unverified host', async () => {
    expect(await readProjectForHost(client, HOST_B)).toBeNull();
  });

  it('answers null for a verified host of an archived project', async () => {
    expect(await readProjectForHost(client, HOST_C)).toBeNull();
  });

  it.each([
    ['an unknown host', `it-${RUN}-unknown.test`],
    ['an empty host', ''],
    ['a cloudfront.net name', 'd111111abcdef8.cloudfront.net']
  ])('answers null for %s', async (_label, host) => {
    expect(await readProjectForHost(client, host)).toBeNull();
  });
});

#!/usr/bin/env tsx
/**
 * `yarn workspace @openvaa/dev-seed seed:teardown` — entry.
 *
 * Sequence:
 *   1. Parse `--prefix` (alias `--external-id-prefix`, the spelling `seed` uses) / `--project-id` / `--help` via `parseArgs` (node:util; keygen.ts precedent; NOT commander/yargs).
 *   2. `--help` short-circuit => print TEARDOWN_USAGE => exit 0.
 *   3. Prefix length guard — `--prefix ''` or a single char would `LIKE %` against effectively every external_id; refuse.
 *   3b. {@link resolveTeardownTarget}: a `--project-id` that is not a UUID is refused, and so is a non-local Supabase URL without one, both before any client is built.
 *   4. Construct the client with {@link createTeardownClient} for the named project, or the default project without `--project-id`, which reads `SUPABASE_URL` and `SUPABASE_SECRET_KEY` when it is called, after the repo-root `.env` load and the `PUBLIC_SUPABASE_URL` fallback above. An unset `SUPABASE_URL` falls through to the local default in supabaseAdminClient.ts; an unset `SUPABASE_SECRET_KEY` throws, naming the variable. The client refuses a non-local host unless `--allow-remote` or `DEV_SEED_ALLOW_REMOTE=1` opts out.
 *   5. Read the prefix's rows of the 10 tables, then `bulkDelete` them: at most `BULK_CALL_MAX_ROWS` rows in all go in one call naming each table by the prefix, and the RPC enforces reverse-dependency order server-side; more go in calls of ids planned by `planTeardownDeletes` (`../bulkCalls`), each its own transaction.
 *   6. Storage Path 2 cleanup: list + remove portraits (authoritative — the pg_net trigger, Path 1, is async-racy).
 *   6b. Without `--project-id`, reopen the default project to voters (`open_for_voters = true`), which undoes `perm-closed-project`. The CLI asks for this through `runTeardown(prefix, client, { reopenProject: true })`; with `--project-id` it never reopens a project, so clearing a load project's rows cannot open a project to voters; `runTeardown` never reopens on its own, so the E2E teardowns (`runTeardownAsserted`) cannot reopen the E2E project mid-run.
 *   7. Print summary to stdout (rows deleted + storage objects removed +
 *      echo the prefix used), exit 0.
 *   8. On any error: rephrase `fetch failed`/`ECONNREFUSED`/`ENOTFOUND` to actionable form, stderr + exit 1.
 *
 * ⚠ Explicit guardrail: the `bulkDelete` argument MUST include only the 10 tables in `ALLOWED_TEARDOWN_TABLES`. `accounts`, `projects`, `feedback` are NOT in schema's `allowed_collections` (raises `Unknown collection for deletion: %`). `app_settings` is in `allowed_collections` but the writer merges-upserts it (not inserts) — resetting app_settings is `db:reset`'s job, not teardown's.
 *
 * permissive prefix. Trust contract — no shape verification.
 *
 * Split into `runTeardown(prefix, client, options?)` (pure orchestration — unit testable with a mocked client) and a thin CLI wrapper (parseArgs + process.exit side-effects).
 */

import { parseArgs } from 'node:util';
import { TEARDOWN_USAGE } from './teardown-help';
import { planTeardownDeletes } from '../bulkCalls';
import { isLocalSupabaseUrl } from '../localSupabaseUrl';
import { SupabaseAdminClient } from '../supabaseAdminClient';
import { UUID_SHAPE } from '../template/schema';
import type { TeardownRow } from '../bulkCalls';
import type { LocalityGuardOptions } from '../localSupabaseUrl';

// Load repo-root .env if present (Node 22+ built-in). Silent no-op if missing.
try {
  process.loadEnvFile(new URL('../../../../.env', import.meta.url).pathname);
} catch {
  // no .env at repo root — env must be exported manually
}
// Fall back to PUBLIC_SUPABASE_URL when SUPABASE_URL is absent (URL is not sensitive; only the secret key is). Dev ergonomics: root .env shared with the frontend works for teardown too.
if (!process.env.SUPABASE_URL && process.env.PUBLIC_SUPABASE_URL) {
  process.env.SUPABASE_URL = process.env.PUBLIC_SUPABASE_URL;
}

/**
 * Build the teardown CLI's service-role client from the environment as it is when this is called.
 *
 * ESM evaluates `supabaseAdminClient.ts` before this module's body, so that module's own `SUPABASE_URL` fallback is captured before the repo-root `.env` above is loaded. Passing the URL explicitly here is what lets a URL that only the `.env` sets reach the client; an unset `SUPABASE_URL` passes `undefined`, which falls through to the local default. The secret key is read when the client is constructed, so a key the `.env` sets reaches it either way, and an unset key throws.
 *
 * @param options - locality guard options, passed to the {@link SupabaseAdminClient} constructor.
 * @param projectId - the project every scoped query targets; `undefined` targets the default project.
 * @throws Error when `SUPABASE_SECRET_KEY` is unset or blank.
 * @throws Error when the resolved URL is not local and neither opt-out is set.
 */
export function createTeardownClient(options: LocalityGuardOptions = {}, projectId?: string): SupabaseAdminClient {
  return new SupabaseAdminClient(process.env.SUPABASE_URL, undefined, projectId, options);
}

/**
 * The project the teardown CLI clears, and whether it reopens it afterwards.
 */
export interface TeardownTarget {
  /** The project to clear; `undefined` is the default project. */
  projectId: string | undefined;
  /** Reopen the project to voters after clearing it: only for the default project. */
  reopenProject: boolean;
}

/**
 * Decide the teardown CLI's target before any client is built.
 *
 * Without a project id the CLI clears the default project and reopens it, as it always has. With one it clears that project only and never reopens it, so tearing down a project that was never open, such as a load-test project, cannot open it to voters. A non-local Supabase URL requires a project id, as the seed CLI does, so a hosted run never falls back to the default project.
 *
 * @param args.projectId - the `--project-id` value, if given.
 * @param args.supabaseUrl - the Supabase URL the client will use, if set.
 * @returns the target.
 * @throws Error when the project id is not a UUID, or when the URL is not local and no project id is given.
 */
export function resolveTeardownTarget({
  projectId,
  supabaseUrl
}: {
  projectId?: string;
  supabaseUrl?: string;
}): TeardownTarget {
  if (projectId !== undefined && !UUID_SHAPE.test(projectId)) {
    throw new Error(`--project-id must be a UUID (got '${projectId}').`);
  }
  if (supabaseUrl && !isLocalSupabaseUrl(supabaseUrl) && projectId === undefined) {
    throw new Error('a non-local Supabase host requires --project-id <uuid>: name the project to clear.');
  }
  return { projectId, reopenProject: projectId === undefined };
}

/**
 * 10 tables in schema's `allowed_collections`, minus `app_settings`.
 *
 * NOT `accounts` / `projects` / `feedback` — not in schema's `allowed_collections`. NOT `app_settings` — writer merges it, doesn't insert; `db:reset` handles that path.
 *
 * Order listed here doesn't matter: the RPC orders a single call server-side, and `planTeardownDeletes` orders a split teardown.
 *
 * Exported so the row-count probe in `tests/` iterates the SAME ten tables `bulk_delete` clears. A second hand-maintained copy under `tests/` would be a duplicated fact free to drift from this one.
 */
export const ALLOWED_TEARDOWN_TABLES = [
  'nominations',
  'questions',
  'question_categories',
  'candidates',
  'factions',
  'alliances',
  'organizations',
  'constituencies',
  'constituency_groups',
  'elections'
] as const;

/** A table `runTeardown` clears. */
export type TeardownTable = (typeof ALLOWED_TEARDOWN_TABLES)[number];

/**
 * Minimal interface of the admin client `runTeardown` relies on — lets tests substitute a lightweight fake without constructing a full `SupabaseAdminClient` (which would try to `createClient`).
 */
interface TeardownClient {
  bulkDelete(
    collections: Record<string, { prefix?: string; ids?: Array<string>; external_ids?: Array<string> }>
  ): Promise<Record<string, unknown>>;
  listCandidateIdsByPrefix(prefix: string): Promise<Array<string>>;
  listTeardownRows(table: TeardownTable, prefix: string): Promise<Array<TeardownRow>>;
  listCandidatePortraitPaths(candidateIds?: Array<string>): Promise<Array<string>>;
  removePortraitStorageObjects(paths: Array<string>): Promise<number>;
  setProjectOpenForVoters(open: boolean, projectId?: string): Promise<void>;
}

/**
 * Options for {@link runTeardown}.
 */
export interface TeardownOptions {
  /**
   * Reopen the client's project to voters (`open_for_voters = true`) after the rows and portraits are gone. Only the CLI passes it; E2E teardowns must not, or a teardown running mid-suite would reopen a project another node closed.
   */
  reopenProject?: boolean;
}

export interface TeardownResult {
  rowsDeleted: number;
  storageRemoved: number;
}

/**
 * Mass-delete guard. `--prefix ''` (or a 1-character prefix) would be `LIKE %`-adjacent — matching effectively every `external_id` across all 10 content tables. Refuse with an actionable, caller-labelled message.
 *
 * Exported so callers outside this package — namely `tests/tests/setup/shared/assertTeardown.ts`'s `runTeardownAsserted`, which re-checks the SAME invariant before probing so an unbounded `LIKE '%'` count scan never runs for a prefix `runTeardown` would refuse anyway — import the ONE implementation rather than hand-maintaining a second copy free to drift from this one.
 *
 * @param prefix - the prefix to validate.
 * @param callerLabel - identifies the calling site in the thrown message
 *   (e.g. `'runTeardown'`, `'runTeardownAsserted'`) so a failure reads as a sentence naming where it was raised.
 * @throws Error if `prefix` is falsy or shorter than 2 characters.
 */
export function assertTeardownPrefix(prefix: string, callerLabel: string): void {
  if (!prefix || prefix.length < 2) {
    throw new Error(
      `${callerLabel}: prefix must be at least 2 characters to prevent accidental mass-delete (got '${prefix}').`
    );
  }
}

/**
 * Pure orchestration — no process.exit, no env reads, no stdout writes.
 * The CLI wrapper below composes this with parseArgs + exit codes.
 *
 * The prefix's rows are read first. At most `BULK_CALL_MAX_ROWS` of them, which covers every E2E dataset, are deleted by one `bulkDelete` call, one transaction. More are deleted by successive calls of at most that many ids, each its own transaction, so that no call outlasts a hosted `statement_timeout`: a failed call leaves the calls before it committed, and running the teardown again deletes the rest.
 *
 * Throws on: prefix length guard violation, a failed read of the rows, bulkDelete failure, storage list/remove failure, and (with `reopenProject`) a failed openness write. Caller rephrases + prints.
 */
export async function runTeardown(
  prefix: string,
  client: TeardownClient,
  options: TeardownOptions = {}
): Promise<TeardownResult> {
  assertTeardownPrefix(prefix, 'runTeardown');

  // Step 1: collect the candidate UUIDs matching the prefix BEFORE we delete the DB rows. After bulkDelete runs, `candidates.external_id LIKE $prefix%` returns nothing, so we'd have no way to scope the storage cleanup — and enumerating all portraits under `${projectId}/candidates/` would wipe every seeded prefix's portraits, not just this one's. Running with a non-default prefix against a DB that already has rows of another prefix would silently destroy the other prefix's portraits.
  const candidateIds = await client.listCandidateIdsByPrefix(prefix);

  // Step 2: bulkDelete rows with the configured prefix (guardrail above), in one call or, at election scale, in several.
  const rowsByTable: Partial<Record<TeardownTable, Array<TeardownRow>>> = {};
  for (const table of ALLOWED_TEARDOWN_TABLES) {
    rowsByTable[table] = await client.listTeardownRows(table, prefix);
  }
  let rowsDeleted = 0;
  for (const collections of planTeardownDeletes(ALLOWED_TEARDOWN_TABLES, rowsByTable, prefix)) {
    rowsDeleted += countDeletedRows(await client.bulkDelete(collections));
  }

  // Step 3: Storage Path 2 — explicit list + remove; this is the primary path.
  // Path 1 (AFTER-DELETE trigger + pg_net) fires asynchronously; we do NOT rely on it for deterministic teardown. The UUID list from step 1 scopes the cleanup to exactly the candidates this prefix owned.
  const portraitPaths = await client.listCandidatePortraitPaths(candidateIds);
  const storageRemoved = await client.removePortraitStorageObjects(portraitPaths);

  // Step 4: reopen the project to voters — only when the caller asks, so E2E teardowns never reopen the project mid-run.
  if (options.reopenProject) {
    await client.setProjectOpenForVoters(true);
  }

  return { rowsDeleted, storageRemoved };
}

/**
 * `bulk_delete` RPC returns `{ [table]: { deleted: N } }` per allowed table. Sum the `deleted` counts across the result.
 *
 * Robust to missing entries (returns 0 for tables that weren't in the response) and non-numeric `deleted` fields (returns 0 for that entry).
 */
function countDeletedRows(result: Record<string, unknown>): number {
  let total = 0;
  for (const value of Object.values(result)) {
    if (value && typeof value === 'object' && 'deleted' in (value as Record<string, unknown>)) {
      const n = (value as { deleted: unknown }).deleted;
      if (typeof n === 'number' && Number.isFinite(n)) total += n;
    }
  }
  return total;
}

// ---------------------------------------------------------------------------
// CLI wrapper — parseArgs + process.exit side-effects.
// Excluded from unit tests (those exercise `runTeardown` + `TEARDOWN_USAGE` via direct import); the integration test subprocess-execs this file.
// ---------------------------------------------------------------------------

// Only run the CLI block when invoked directly (tsx execution). Importing this module from tests re-evaluates the exports but must NOT trigger parseArgs against the test runner's process.argv.
const isDirectInvocation =
  typeof process.argv[1] === 'string' &&
  (process.argv[1].endsWith('teardown.ts') || process.argv[1].endsWith('teardown.js'));

if (isDirectInvocation) {
  const { values } = parseArgs({
    options: {
      prefix: { type: 'string' },
      // `seed` spells this same concept `--external-id-prefix`, and its help says teardown filters on it. Under `strict: true` the natural carry-over of that spelling was ERR_PARSE_ARGS_UNKNOWN_OPTION — a hard error whose text names no alternative, which reads as "teardown cannot target this prefix" rather than "teardown spells the flag differently". Accepting both removes the trap; `--prefix` remains the documented primary.
      'external-id-prefix': { type: 'string' },
      'project-id': { type: 'string' },
      'allow-remote': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' }
    },
    strict: true,
    allowPositionals: false
  });

  if (values.help) {
    process.stdout.write(TEARDOWN_USAGE);
    process.exit(0);
  }

  // Both spellings resolve to one value. Supplying both with DIFFERENT values is ambiguous rather than redundant — there is no reading of it that is safe to guess at for a mass-delete — so refuse.
  if (
    typeof values.prefix === 'string' &&
    typeof values['external-id-prefix'] === 'string' &&
    values.prefix !== values['external-id-prefix']
  ) {
    process.stderr.write(
      'Error: --prefix and --external-id-prefix were both given with different values ' +
        `('${values.prefix}' vs '${values['external-id-prefix']}'). They are aliases; pass one.\n`
    );
    process.exit(1);
  }

  const prefix = values.prefix ?? values['external-id-prefix'] ?? 'seed_';

  let target: TeardownTarget;
  try {
    target = resolveTeardownTarget({ projectId: values['project-id'], supabaseUrl: process.env.SUPABASE_URL });
  } catch (err) {
    process.stderr.write(`Error: ${(err as Error).message}\n`);
    process.exit(1);
  }

  try {
    const client = createTeardownClient({ allowRemote: values['allow-remote'] === true }, target.projectId);
    // Without --project-id the CLI reopens the default project, which undoes a `perm-closed-project` seed; a named project is never reopened.
    const { rowsDeleted, storageRemoved } = await runTeardown(prefix, client, { reopenProject: target.reopenProject });
    process.stdout.write(
      `Teardown complete: ${rowsDeleted} rows deleted, ${storageRemoved} storage objects removed.\n` +
        `Prefix: ${prefix}\n` +
        (target.reopenProject
          ? 'Project reopened to voters (open_for_voters = true).\n'
          : `Project: ${target.projectId} (not reopened).\n`)
    );
    process.exit(0);
  } catch (err) {
    const message = (err as Error)?.message ?? String(err);
    const rephrased = /fetch failed|ECONNREFUSED|ENOTFOUND/.test(message)
      ? `Cannot reach Supabase at ${process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321'}. Is 'supabase start' running?`
      : message;
    process.stderr.write(`Error: ${rephrased}\n`);
    process.exit(1);
  }
}

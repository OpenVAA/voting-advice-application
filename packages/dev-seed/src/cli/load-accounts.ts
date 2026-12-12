#!/usr/bin/env tsx
/**
 * `yarn workspace @openvaa/dev-seed load-accounts <subcommand>` — entry.
 *
 * Sequence:
 *   1. Load the repo-root `.env`; variables exported in the shell win over it.
 *   2. {@link resolveLoadAccountsInvocation} parses the arguments and refuses, before any client is built: an unknown subcommand, a non-local URL that is not the staging project confirmed by `--allow-remote` and `--confirm-ref` (the staging ref is read from the staging Supabase root's tfvars), a `--project-id` that is not a UUID, a hosted run without `--project-id`, the default or the E2E project for `create` or `teardown` without `--served-project`, for `teardown` and `verify-clean` a missing `--email-domain`, and for `create` a missing count and an `--out` that exists or lies inside the repository.
 *   3. Only then is the service-role client built with `createServiceRoleClient`, and the subcommand runs over it (see `../loadAccounts.ts`), whose functions refuse the values they are given: a short address prefix or a bad domain, an empty password, and the default or the E2E project for `ensure-project` and `drop-project`.
 *   4. Results are printed as `key=value` lines, counts and ids only. Errors go to stderr with exit 1.
 */

import { chmodSync, existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { describeCliError, loadRepoEnv, parseProjectIdFlag } from './cliEnv';
import { LOAD_ACCOUNTS_USAGE } from './load-accounts-help';
import {
  createLoadAccountsClient,
  DEFAULT_LOAD_EMAIL_DOMAIN,
  DEFAULT_LOAD_EMAIL_PREFIX,
  isClean,
  isProtectedProject,
  runCreate,
  runDropProject,
  runEnsureProject,
  runTeardown,
  runVerifyClean
} from '../loadAccounts';
import { isLocalSupabaseUrl } from '../localSupabaseUrl';
import { assertStagingTarget, parseStagingProjectRef, STAGING_TFVARS_PATH } from '../stagingTarget';
import { createServiceRoleClient, SupabaseAdminClient } from '../supabaseAdminClient';

/** The repository root, four levels above this file. */
const REPO_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

const SUBCOMMANDS = ['ensure-project', 'create', 'teardown', 'drop-project', 'verify-clean'] as const;

/** A load-accounts subcommand. */
export type LoadAccountsSubcommand = (typeof SUBCOMMANDS)[number];

/** What {@link resolveLoadAccountsInvocation} reads from outside the arguments and the environment. */
export interface InvocationDeps {
  /** The repository root, which `--out` must lie outside. */
  repoRoot: string;
  /** The text of the staging Supabase root's tfvars. */
  readStagingTfvars: () => string;
  /** Whether a path exists. */
  pathExists: (path: string) => boolean;
}

/** An admitted invocation: everything a subcommand needs, and a target it may reach. */
export interface LoadAccountsInvocation {
  kind: 'run';
  subcommand: LoadAccountsSubcommand;
  url: string;
  secretKey: string;
  /** Whether the client may reach a non-local host; true only for the confirmed staging project. */
  allowRemote: boolean;
  projectId: string | undefined;
  servedProject: boolean;
  prefix: string;
  domain: string;
  count: number | undefined;
  offset: number;
  out: string | undefined;
  linkTokens: boolean;
  password: string | undefined;
}

function isInside(child: string, parent: string): boolean {
  const rel = relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

/** The path with its nearest existing ancestor resolved through symlinks. */
function realpathOfNearest(path: string): string {
  let existing = path;
  while (!existsSync(existing) && dirname(existing) !== existing) existing = dirname(existing);
  return resolve(realpathSync(existing), relative(existing, path));
}

function wholeNumber(flag: string, value: string | undefined, fallback?: number): number | undefined {
  if (value === undefined) return fallback;
  if (!/^\d+$/.test(value)) throw new Error(`${flag} must be a whole number (got '${value}').`);
  return Number.parseInt(value, 10);
}

/**
 * Parse the arguments and decide, before any client exists, whether the invocation may run.
 *
 * @param argv - the arguments after the script.
 * @param env - the environment, after the repo-root `.env` was loaded.
 * @param deps - {@link InvocationDeps}.
 * @returns `{ kind: 'help' }` for `--help`, else the admitted invocation.
 * @throws Error naming the refusal; the message never contains the key or the password.
 */
export function resolveLoadAccountsInvocation(
  argv: Array<string>,
  env: NodeJS.ProcessEnv,
  deps: InvocationDeps
): { kind: 'help' } | LoadAccountsInvocation {
  const { values, positionals } = parseArgs({
    args: argv,
    options: {
      'project-id': { type: 'string' },
      count: { type: 'string' },
      offset: { type: 'string' },
      prefix: { type: 'string' },
      'email-domain': { type: 'string' },
      out: { type: 'string' },
      'link-tokens': { type: 'boolean' },
      'served-project': { type: 'boolean' },
      'allow-remote': { type: 'boolean' },
      'confirm-ref': { type: 'string' },
      help: { type: 'boolean', short: 'h' }
    },
    strict: true,
    allowPositionals: true
  });
  if (values.help) return { kind: 'help' };

  const [subcommand, ...rest] = positionals;
  if (!(SUBCOMMANDS as ReadonlyArray<string>).includes(subcommand ?? '') || rest.length > 0) {
    throw new Error(`name one subcommand: ${SUBCOMMANDS.join(', ')} (got '${positionals.join(' ')}').`);
  }
  const command = subcommand as LoadAccountsSubcommand;

  const url = env.SUPABASE_URL || env.PUBLIC_SUPABASE_URL;
  if (!url) throw new Error('SUPABASE_URL env var is required (or PUBLIC_SUPABASE_URL).');
  const secretKey = env.SUPABASE_SECRET_KEY;
  if (!secretKey) throw new Error('SUPABASE_SECRET_KEY env var is required.');

  const local = isLocalSupabaseUrl(url);
  if (!local) {
    if (values['allow-remote'] !== true) {
      throw new Error(
        'a non-local Supabase host needs --allow-remote and --confirm-ref <ref>; ' +
          'load-accounts does not honour DEV_SEED_ALLOW_REMOTE.'
      );
    }
    assertStagingTarget(url, values['confirm-ref'], parseStagingProjectRef(deps.readStagingTfvars()));
  }
  const projectId = parseProjectIdFlag(values['project-id'], url);

  if (projectId === undefined && command !== 'teardown') {
    throw new Error(`${command} requires --project-id <uuid>.`);
  }
  const servedProject = values['served-project'] === true;
  if (
    projectId !== undefined &&
    isProtectedProject(projectId) &&
    (command === 'create' || command === 'teardown') &&
    !servedProject
  ) {
    throw new Error(
      `${projectId} is the default or the E2E project; name --served-project to ${command} accounts in it.`
    );
  }

  const prefix = values.prefix ?? DEFAULT_LOAD_EMAIL_PREFIX;
  if ((command === 'teardown' || command === 'verify-clean') && values['email-domain'] === undefined) {
    throw new Error(
      `${command} requires --email-domain <domain>, the domain the accounts were created under ` +
        `(create's default is ${DEFAULT_LOAD_EMAIL_DOMAIN}); it matches only <prefix><NNNN>@<domain>.`
    );
  }
  const domain = values['email-domain'] ?? DEFAULT_LOAD_EMAIL_DOMAIN;
  const offset = wholeNumber('--offset', values.offset, 0)!;

  let count: number | undefined;
  let out: string | undefined;
  let password: string | undefined;
  if (command === 'create') {
    count = wholeNumber('--count', values.count);
    if (count === undefined || count < 1) throw new Error('create requires --count <n>, at least 1.');
    if (!values.out) throw new Error('create requires --out <path>, outside the repository.');
    out = resolve(values.out);
    const repoRoot = resolve(deps.repoRoot);
    if (isInside(out, repoRoot) || isInside(realpathOfNearest(out), realpathOfNearest(repoRoot))) {
      throw new Error(`--out must lie outside the repository (got '${out}').`);
    }
    if (deps.pathExists(out)) throw new Error(`--out '${out}' already exists; name a new file.`);
    password = env.LOAD_CANDIDATE_PASSWORD ?? '';
  }

  return {
    kind: 'run',
    subcommand: command,
    url,
    secretKey,
    allowRemote: !local,
    projectId,
    servedProject,
    prefix,
    domain,
    count,
    offset,
    out,
    linkTokens: values['link-tokens'] === true,
    password
  };
}

/**
 * Run an admitted invocation and print its `key=value` lines.
 *
 * @returns the exit status.
 */
async function execute(invocation: LoadAccountsInvocation): Promise<number> {
  const { url, secretKey, allowRemote, projectId } = invocation;
  const supabase = createServiceRoleClient(url, secretKey, { allowRemote });
  const client = createLoadAccountsClient(supabase, (id) =>
    new SupabaseAdminClient(url, secretKey, id, { allowRemote }).ensureProject(id)
  );
  function print(lines: Array<string>): void {
    process.stdout.write(lines.map((line) => `${line}\n`).join(''));
  }

  switch (invocation.subcommand) {
    case 'ensure-project':
      await runEnsureProject({ projectId: projectId! }, client);
      print([`project_ensured=${projectId}`]);
      return 0;
    case 'create': {
      const file = await runCreate(
        {
          projectId: projectId!,
          count: invocation.count!,
          offset: invocation.offset,
          prefix: invocation.prefix,
          domain: invocation.domain,
          password: invocation.password!,
          linkTokens: invocation.linkTokens
        },
        client
      );
      writeFileSync(invocation.out!, `${JSON.stringify(file, null, 2)}\n`, { mode: 0o600, flag: 'wx' });
      chmodSync(invocation.out!, 0o600);
      print([
        `accounts_created=${file.accounts.length}`,
        ...(invocation.linkTokens ? [`link_tokens=${file.accounts.filter((a) => a.tokenHash).length}`] : []),
        `out=${invocation.out}`
      ]);
      return 0;
    }
    case 'teardown': {
      const { removed } = await runTeardown({ prefix: invocation.prefix, domain: invocation.domain }, client);
      print([`accounts_removed=${removed}`]);
      return 0;
    }
    case 'drop-project': {
      const { projects } = await runDropProject({ projectId: projectId! }, client);
      print([`project_dropped=${projects}`]);
      return 0;
    }
    case 'verify-clean': {
      const counts = await runVerifyClean(
        {
          projectId: projectId!,
          prefix: invocation.prefix,
          domain: invocation.domain,
          servedProject: invocation.servedProject
        },
        client
      );
      print([
        `clean_users=${counts.users}`,
        `clean_candidates=${counts.candidates}`,
        `clean_project=${counts.project ?? 'skipped'}`
      ]);
      return isClean(counts) ? 0 : 1;
    }
  }
}

// Only run the CLI when invoked directly; importing this module from tests must not parse the test runner's argv.
const isDirectInvocation =
  typeof process.argv[1] === 'string' &&
  (process.argv[1].endsWith('load-accounts.ts') || process.argv[1].endsWith('load-accounts.js'));

if (isDirectInvocation) {
  loadRepoEnv();

  let invocation: ReturnType<typeof resolveLoadAccountsInvocation>;
  try {
    invocation = resolveLoadAccountsInvocation(process.argv.slice(2), process.env, {
      repoRoot: REPO_ROOT,
      readStagingTfvars: () => readFileSync(resolve(REPO_ROOT, STAGING_TFVARS_PATH), 'utf8'),
      pathExists: existsSync
    });
  } catch (err) {
    process.stderr.write(`Error: ${(err as Error).message}\n`);
    process.exit(1);
  }

  if (invocation.kind === 'help') {
    process.stdout.write(LOAD_ACCOUNTS_USAGE);
    process.exit(0);
  }

  try {
    process.exit(await execute(invocation));
  } catch (err) {
    process.stderr.write(`Error: ${describeCliError(err, invocation.url)}\n`);
    process.exit(1);
  }
}

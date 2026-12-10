/**
 * The `load-accounts` CLI's refusals: the staging-target gate for a hosted run, the project rules, the accounts file and the password.
 *
 * The invocation is resolved in-process for most cases, so a case that names the staging URL never builds a client. The subprocess cases run the real CLI under the `fixtures/simulateRootEnv.mjs` preload, which keeps the real repo-root `.env` out and makes every `fetch` reject, so no case can reach any Supabase, hosted or local.
 */

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { resolveLoadAccountsInvocation } from '../../src/cli/load-accounts';
import { LOAD_ACCOUNTS_USAGE } from '../../src/cli/load-accounts-help';
import type { InvocationDeps } from '../../src/cli/load-accounts';

const HERE = dirname(fileURLToPath(import.meta.url));
const PACKAGE_ROOT = resolve(HERE, '../..');
const REPO_ROOT = resolve(PACKAGE_ROOT, '../..');
const LOAD_ACCOUNTS_CLI = resolve(PACKAGE_ROOT, 'src/cli/load-accounts.ts');
const SIMULATE_ROOT_ENV = pathToFileURL(resolve(HERE, 'fixtures/simulateRootEnv.mjs')).href;

const STAGING_REF = 'cofbsatfrdysyphajsky';
const STAGING_URL = `https://${STAGING_REF}.supabase.co`;
const OTHER_REF = 'abcdefghijklmnopqrst';
const OTHER_URL = `https://${OTHER_REF}.supabase.co`;
const LOCAL_URL = 'http://127.0.0.1:54321';
const LOAD_PROJECT = '7d1f6a2e-5b3c-4e8a-9f10-2b4c6d8e0a1b';
const DEFAULT_PROJECT = '00000000-0000-0000-0000-000000000001';
const E2E_PROJECT = '00000000-0000-0000-0000-0000000000e2';
const DUMMY_KEY = 'not-a-real-key';
const PASSWORD = 'not-a-real-password-123';
const OUT = join(tmpdir(), 'load-accounts-test-never-written.json');
const NETWORK_DISABLED = 'network disabled by simulateRootEnv';

/** The staging tfvars as committed, so the gate is tested against the value the CLI reads. */
const STAGING_TFVARS = readFileSync(resolve(REPO_ROOT, 'infra/envs/staging/supabase/terraform.tfvars'), 'utf8');

function deps(overrides: Partial<InvocationDeps> = {}): InvocationDeps {
  return {
    repoRoot: REPO_ROOT,
    readStagingTfvars: () => STAGING_TFVARS,
    pathExists: () => false,
    ...overrides
  };
}

function env(url: string, extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  return { SUPABASE_URL: url, SUPABASE_SECRET_KEY: DUMMY_KEY, LOAD_CANDIDATE_PASSWORD: PASSWORD, ...extra };
}

function resolveWith(argv: Array<string>, environment: NodeJS.ProcessEnv, overrides: Partial<InvocationDeps> = {}) {
  return resolveLoadAccountsInvocation(argv, environment, deps(overrides));
}

describe('the staging-target gate', () => {
  it('refuses another hosted project even with --allow-remote and a --confirm-ref equal to its subdomain', () => {
    expect(() =>
      resolveWith(
        ['verify-clean', '--project-id', LOAD_PROJECT, '--allow-remote', '--confirm-ref', OTHER_REF],
        env(OTHER_URL)
      )
    ).toThrow(/not the staging project/);
  });

  it('refuses the staging URL without --confirm-ref', () => {
    expect(() =>
      resolveWith(['verify-clean', '--project-id', LOAD_PROJECT, '--allow-remote'], env(STAGING_URL))
    ).toThrow(/--confirm-ref/);
  });

  it('refuses the staging URL with DEV_SEED_ALLOW_REMOTE=1 and no flags', () => {
    expect(() =>
      resolveWith(['verify-clean', '--project-id', LOAD_PROJECT], env(STAGING_URL, { DEV_SEED_ALLOW_REMOTE: '1' }))
    ).toThrow(/--allow-remote/);
  });

  it('refuses the staging URL with --confirm-ref but without --allow-remote', () => {
    expect(() =>
      resolveWith(['verify-clean', '--project-id', LOAD_PROJECT, '--confirm-ref', STAGING_REF], env(STAGING_URL))
    ).toThrow(/--allow-remote/);
  });

  it('admits the staging URL with --allow-remote and --confirm-ref equal to the staging ref, without building a client', () => {
    const invocation = resolveWith(
      [
        'verify-clean',
        '--project-id',
        LOAD_PROJECT,
        '--allow-remote',
        '--confirm-ref',
        STAGING_REF,
        '--email-domain',
        'example.org'
      ],
      env(STAGING_URL)
    );
    expect(invocation).toMatchObject({ kind: 'run', subcommand: 'verify-clean', allowRemote: true, url: STAGING_URL });
  });

  it('reads the staging ref from the tfvars file, so a different committed ref moves the gate', () => {
    const moved = STAGING_TFVARS.replace(STAGING_REF, OTHER_REF);
    expect(() =>
      resolveWith(
        ['verify-clean', '--project-id', LOAD_PROJECT, '--allow-remote', '--confirm-ref', STAGING_REF],
        env(STAGING_URL),
        { readStagingTfvars: () => moved }
      )
    ).toThrow(/not the staging project/);
  });

  it('refuses a hosted run without --project-id', () => {
    expect(() => resolveWith(['teardown', '--allow-remote', '--confirm-ref', STAGING_REF], env(STAGING_URL))).toThrow(
      /requires --project-id/
    );
  });

  it('needs neither flag for a local URL', () => {
    const invocation = resolveWith(
      ['verify-clean', '--project-id', LOAD_PROJECT, '--email-domain', 'example.org'],
      env(LOCAL_URL)
    );
    expect(invocation).toMatchObject({ kind: 'run', allowRemote: false, prefix: 'load-207-', domain: 'example.org' });
  });
});

describe('the project, file and password rules', () => {
  it.each([DEFAULT_PROJECT, E2E_PROJECT])('refuses %s for create and teardown unless --served-project', (projectId) => {
    const createArgs = ['create', '--project-id', projectId, '--count', '1', '--out', OUT];
    expect(() => resolveWith(createArgs, env(LOCAL_URL))).toThrow(/--served-project/);
    expect(() => resolveWith(['teardown', '--project-id', projectId], env(LOCAL_URL))).toThrow(/--served-project/);
    expect(resolveWith([...createArgs, '--served-project'], env(LOCAL_URL))).toMatchObject({ kind: 'run' });
    expect(
      resolveWith(
        ['teardown', '--project-id', projectId, '--served-project', '--email-domain', 'example.org'],
        env(LOCAL_URL)
      )
    ).toMatchObject({ kind: 'run' });
  });

  it.each([DEFAULT_PROJECT, E2E_PROJECT])('refuses %s for ensure-project and drop-project always', (projectId) => {
    for (const subcommand of ['ensure-project', 'drop-project']) {
      expect(() => resolveWith([subcommand, '--project-id', projectId, '--served-project'], env(LOCAL_URL))).toThrow(
        /refuses/
      );
    }
  });

  it('refuses an --out inside the repository', () => {
    expect(() =>
      resolveWith(
        ['create', '--project-id', LOAD_PROJECT, '--count', '1', '--out', join(REPO_ROOT, 'tests/accounts.json')],
        env(LOCAL_URL)
      )
    ).toThrow(/outside the repository/);
  });

  it('refuses an --out that already exists', () => {
    expect(() =>
      resolveWith(['create', '--project-id', LOAD_PROJECT, '--count', '1', '--out', OUT], env(LOCAL_URL), {
        pathExists: () => true
      })
    ).toThrow(/already exists/);
  });

  it('refuses create without a password in LOAD_CANDIDATE_PASSWORD', () => {
    expect(() =>
      resolveWith(
        ['create', '--project-id', LOAD_PROJECT, '--count', '1', '--out', OUT],
        env(LOCAL_URL, { LOAD_CANDIDATE_PASSWORD: '' })
      )
    ).toThrow(/LOAD_CANDIDATE_PASSWORD/);
  });

  it('refuses an address prefix shorter than 8 characters', () => {
    expect(() => resolveWith(['teardown', '--project-id', LOAD_PROJECT, '--prefix', 'load-'], env(LOCAL_URL))).toThrow(
      /at least 8 characters/
    );
  });

  it.each(['teardown', 'verify-clean'])(
    'refuses %s without --email-domain, and passes the domain it names',
    (command) => {
      expect(() => resolveWith([command, '--project-id', LOAD_PROJECT], env(LOCAL_URL))).toThrow(
        /requires --email-domain/
      );
      expect(() => resolveWith([command, '--project-id', LOAD_PROJECT, '--email-domain', ''], env(LOCAL_URL))).toThrow(
        /address domain/
      );
      expect(
        resolveWith([command, '--project-id', LOAD_PROJECT, '--email-domain', 'load.example'], env(LOCAL_URL))
      ).toMatchObject({ kind: 'run', subcommand: command, domain: 'load.example' });
    }
  );

  it('defaults the domain of create to example.org', () => {
    expect(
      resolveWith(['create', '--project-id', LOAD_PROJECT, '--count', '1', '--out', OUT], env(LOCAL_URL))
    ).toMatchObject({ kind: 'run', domain: 'example.org' });
  });

  it('refuses a --project-id that is not a UUID, and an unknown subcommand', () => {
    expect(() => resolveWith(['verify-clean', '--project-id', 'staging'], env(LOCAL_URL))).toThrow(/UUID/);
    expect(() => resolveWith(['frobnicate', '--project-id', LOAD_PROJECT], env(LOCAL_URL))).toThrow(/subcommand/);
  });

  it('refuses a --concurrency above 8', () => {
    expect(() =>
      resolveWith(
        ['create', '--project-id', LOAD_PROJECT, '--count', '1', '--out', OUT, '--concurrency', '9'],
        env(LOCAL_URL)
      )
    ).toThrow(/between 1 and 8/);
  });
});

interface CliRun {
  status: number | null;
  stdout: string;
  stderr: string;
}

/** Run the real CLI with only the given variables set and no network. */
function runCli(cliArgs: Array<string>, environment: Record<string, string>): CliRun {
  const childEnv: NodeJS.ProcessEnv = { ...process.env, SIMULATED_ROOT_ENV: '{}', ...environment };
  for (const name of ['SUPABASE_URL', 'PUBLIC_SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'LOAD_CANDIDATE_PASSWORD']) {
    if (!(name in environment)) delete childEnv[name];
  }
  if (!('DEV_SEED_ALLOW_REMOTE' in environment)) delete childEnv.DEV_SEED_ALLOW_REMOTE;
  const result = spawnSync(
    process.execPath,
    ['--import', 'tsx', '--import', SIMULATE_ROOT_ENV, LOAD_ACCOUNTS_CLI, ...cliArgs],
    { cwd: PACKAGE_ROOT, encoding: 'utf8', timeout: 60000, env: childEnv }
  );
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

describe('the CLI process', { timeout: 60000 }, () => {
  it('refuses a non-staging hosted project before any request, without leaking the key or the password', () => {
    const run = runCli(['verify-clean', '--project-id', LOAD_PROJECT, '--allow-remote', '--confirm-ref', OTHER_REF], {
      SUPABASE_URL: OTHER_URL,
      SUPABASE_SECRET_KEY: DUMMY_KEY,
      LOAD_CANDIDATE_PASSWORD: PASSWORD
    });
    expect(run.status).toBe(1);
    expect(run.stderr).toContain('not the staging project');
    expect(run.stderr).not.toContain(NETWORK_DISABLED);
    expect(run.stdout + run.stderr).not.toContain(DUMMY_KEY);
    expect(run.stdout + run.stderr).not.toContain(PASSWORD);
  });

  it('refuses DEV_SEED_ALLOW_REMOTE=1 in place of the flags', () => {
    const run = runCli(['verify-clean', '--project-id', LOAD_PROJECT], {
      SUPABASE_URL: OTHER_URL,
      SUPABASE_SECRET_KEY: DUMMY_KEY,
      DEV_SEED_ALLOW_REMOTE: '1'
    });
    expect(run.status).toBe(1);
    expect(run.stderr).toContain('--allow-remote');
    expect(run.stderr).not.toContain(NETWORK_DISABLED);
  });

  it('gets past the gates on a local URL and only then makes a request', () => {
    const run = runCli(['verify-clean', '--project-id', LOAD_PROJECT, '--email-domain', 'example.org'], {
      SUPABASE_URL: 'http://127.0.0.1:9',
      SUPABASE_SECRET_KEY: DUMMY_KEY
    });
    expect(run.status).toBe(1);
    expect(run.stderr).toContain(NETWORK_DISABLED);
  });

  it('prints the usage with --help', () => {
    const run = runCli(['--help'], {});
    expect(run.status).toBe(0);
    expect(run.stdout).toBe(LOAD_ACCOUNTS_USAGE);
  });
});

describe('LOAD_ACCOUNTS_USAGE', () => {
  it('names every subcommand and the gate flags', () => {
    for (const word of [
      'ensure-project',
      'create',
      'teardown',
      'drop-project',
      'verify-clean',
      '--confirm-ref',
      '--allow-remote',
      '--served-project',
      '--link-tokens',
      '--email-domain',
      '<prefix><NNNN>@<domain>',
      'LOAD_CANDIDATE_PASSWORD',
      'terraform.tfvars'
    ]) {
      expect(LOAD_ACCOUNTS_USAGE).toContain(word);
    }
  });

  it('says that exported shell variables win over the repo-root .env, and that DEV_SEED_ALLOW_REMOTE is not honoured', () => {
    expect(LOAD_ACCOUNTS_USAGE).toMatch(/exported .*win/s);
    expect(LOAD_ACCOUNTS_USAGE).toMatch(/DEV_SEED_ALLOW_REMOTE.*not/s);
  });
});

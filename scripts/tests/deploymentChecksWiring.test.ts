/**
 * The on-demand deployment checks' WIRING, asserted rather than described.
 *
 * Six checks answer questions that only a running database, Docker or a frontend build can answer: whether migrations/ and schema/ build the same database, whether a deployed database still matches its migrations, whether a database holds anything of the local seed, whether a deployed database trusts `cf-connecting-ip`, whether the frontend image behaves behind a reverse proxy, and whether the built server exits by itself after its drain. Each has a root script key so that a later step calls it by name, and the key must name the committed file it claims to run.
 *
 * None of them may be a link of `lint:check`. That chain runs with Node alone. A check that needs a database, placed in it, would either fail every run or be made to pass when it can compare nothing, and a green `lint:check` would then be read as a green check. The keys are `check:*`, not `assert:*`, because every `assert:*` key is a chain link.
 *
 * The schema-equivalence check runs in CI all the same, as a step of the `sql-lint` job, whose runner has Docker and the Supabase CLI. It is the only tie between `schema/` and `migrations/`, so a migration written without its `schema/` edit, or the reverse, reddens that job.
 *
 * The seed check runs in CI too, as a step of the `sql-lint` job directly after `supabase start` and before anything else reads that stack. That stack holds the local seed, so the step requires the check to refuse it; a check that went blind reddens the job. The pgTAP suite, whose files commit helpers and rows, runs in the same job on the same stack, so it is the last step before the stack stops. The drift check runs in the deploy pipeline: `deploy.yml` calls it through `infra/scripts/push-migrations.sh` after each migration push.
 *
 * The shutdown check runs in CI as the step of the `frontend-and-shared-module-validation` job directly after the frontend build, which it needs: it starts `apps/frontend/build/index.js`.
 *
 * The bootstrap script writes rows into a deployment's database. It gets no script key, so that no convenient name can run it against whatever database the environment happens to point at; an operator runs it by hand. CI runs it only through `infra/scripts/check-bootstrap.sh`, a step of the `sql-lint` job, which runs it against an isolated instance the check starts and stops itself, before the shared stack starts. That check gets no script key either.
 *
 * The settings command `infra/scripts/contestant-access.sql` writes a deployment's database too, one project's access settings, so it gets no script key either. CI runs it only through `infra/scripts/check-contestant-access.sh`, a step of the `sql-lint` job after the bootstrap check, which runs it against an isolated instance of its own before the shared stack starts. That check gets no script key either.
 *
 * ⚠ The invariant asserted about `lint:check` is MEMBERSHIP of its `&&` links, never position, never the whole string, never the link count. Links may be appended to the chain freely.
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
/** `scripts/tests` → repo root. */
const REPO_ROOT = resolve(HERE, '../..');

const ROOT_PACKAGE_JSON = JSON.parse(readFileSync(resolve(REPO_ROOT, 'package.json'), 'utf8')) as {
  scripts: Record<string, string>;
};
const SCRIPTS = ROOT_PACKAGE_JSON.scripts;
const LINT_CHECK_LINKS = SCRIPTS['lint:check'].split('&&').map((link) => link.trim());

/** Each on-demand check: its key, the exact command, and the committed file the command runs. */
const CHECKS = [
  {
    key: 'check:schema-equivalence',
    command: 'bash apps/supabase/scripts/check-schema-equivalence.sh',
    file: 'apps/supabase/scripts/check-schema-equivalence.sh'
  },
  {
    key: 'check:migration-drift',
    command: 'bash infra/scripts/check-drift.sh',
    file: 'infra/scripts/check-drift.sh'
  },
  {
    key: 'check:seed',
    command: 'psql -X -f infra/scripts/check-seed.sql',
    file: 'infra/scripts/check-seed.sql'
  },
  {
    key: 'check:deployment-settings',
    command: 'psql -X -f infra/scripts/check-deployment-settings.sql',
    file: 'infra/scripts/check-deployment-settings.sql'
  },
  {
    key: 'check:proxy-topology',
    command: 'bash infra/local/check-proxy-topology.sh',
    file: 'infra/local/check-proxy-topology.sh'
  },
  {
    key: 'check:shutdown-exit',
    command: 'node scripts/check-shutdown-exit.mjs',
    file: 'scripts/check-shutdown-exit.mjs'
  }
] as const;

/** The one command and the two steps it includes. */
const BOOTSTRAP_FILES = [
  'infra/scripts/bootstrap.sql',
  'infra/scripts/bootstrap-deployment.sql',
  'infra/scripts/bootstrap-project.sql'
] as const;

/**
 * The `run:` commands of a job in `.github/workflows/main.yaml`, in order: from its key down to the next top-level job key, with whole-line comments dropped. A multi-line `run: |` block yields `|`; its commands are read from `jobLines`.
 */
function jobRuns(job: string): Array<string> {
  return jobLines(job)
    .map((line) => line.trim())
    .filter((line) => /^(-\s+)?run:/.test(line))
    .map((line) => line.replace(/^(-\s+)?run:\s*/, ''));
}

/** The lines of a job in `.github/workflows/main.yaml`, from its key down to the next top-level job key, with whole-line comments dropped. */
function jobLines(job: string): Array<string> {
  const lines = readFileSync(resolve(REPO_ROOT, '.github/workflows/main.yaml'), 'utf8')
    .split('\n')
    .filter((line) => !/^\s*#/.test(line));
  const start = lines.indexOf(`  ${job}:`);
  if (start === -1) return [];
  const after = lines.slice(start + 1);
  const next = after.findIndex((line) => /^ {2}\S/.test(line));
  return next === -1 ? after : after.slice(0, next);
}

/** The position of the `sql-lint` job's dependency install, which runs the repo's composite `yarn-install` action. */
const SQL_LINT_INSTALL = jobLines('sql-lint')
  .map((line) => line.trim())
  .filter((line) => /^(-\s+)?(run|uses):/.test(line))
  .findIndex((line) => /^(-\s+)?uses:\s*\.\/\.github\/actions\/yarn-install\s*$/.test(line));

/** The position of a `run:` command among the `sql-lint` job's `run:` and `uses:` steps, comparable with `SQL_LINT_INSTALL`. */
function sqlLintStepIndex(command: string): number {
  return jobLines('sql-lint')
    .map((line) => line.trim())
    .filter((line) => /^(-\s+)?(run|uses):/.test(line))
    .findIndex((line) => line.replace(/^(-\s+)?run:\s*/, '') === command);
}

describe('the on-demand deployment checks are callable by key and stay outside lint:check', () => {
  it.each(CHECKS)('runs `$command` from `$key` and keeps the file `$file` present', ({ key, command, file }) => {
    // Wired-but-deleted: a key naming a file that is gone fails only when someone calls it, with a bare "No such file".
    expect(command).toContain(file);
    expect(SCRIPTS[key]).toBe(command);
    expect(existsSync(resolve(REPO_ROOT, file))).toBe(true);
  });

  it.each(CHECKS)('keeps `$key` and `$file` out of every link of lint:check', ({ key, file }) => {
    for (const link of LINT_CHECK_LINKS) {
      expect(link).not.toContain(key);
      expect(link).not.toContain(file);
    }
  });

  it.each(BOOTSTRAP_FILES)('keeps `%s` present and run by no script key', (file) => {
    expect(existsSync(resolve(REPO_ROOT, file))).toBe(true);
    const name = file.slice(file.lastIndexOf('/') + 1);
    for (const [key, command] of Object.entries(SCRIPTS)) {
      expect({ key, runsBootstrap: command.includes(name) }).toEqual({ key, runsBootstrap: false });
    }
  });
});

describe('the schema-equivalence check runs in CI', () => {
  it('runs `yarn check:schema-equivalence` in the sql-lint job, after the dependency install and before the shared stack starts', () => {
    const install = SQL_LINT_INSTALL;
    const check = sqlLintStepIndex('yarn check:schema-equivalence');
    const stackStart = sqlLintStepIndex('supabase start');
    expect(install).toBeGreaterThan(-1);
    expect(check).toBeGreaterThan(install);
    expect(stackStart).toBeGreaterThan(check);
  });
});

describe('the bootstrap check runs in CI', () => {
  it('runs `bash infra/scripts/check-bootstrap.sh` in the sql-lint job, after the dependency install and the schema-equivalence check and before the shared stack starts', () => {
    const install = SQL_LINT_INSTALL;
    const equivalence = sqlLintStepIndex('yarn check:schema-equivalence');
    const bootstrapCheck = sqlLintStepIndex('bash infra/scripts/check-bootstrap.sh');
    const stackStart = sqlLintStepIndex('supabase start');
    expect(install).toBeGreaterThan(-1);
    expect(equivalence).toBeGreaterThan(install);
    expect(bootstrapCheck).toBeGreaterThan(equivalence);
    expect(stackStart).toBeGreaterThan(bootstrapCheck);
  });

  it('keeps the check present and run by no script key', () => {
    expect(existsSync(resolve(REPO_ROOT, 'infra/scripts/check-bootstrap.sh'))).toBe(true);
    for (const [key, command] of Object.entries(SCRIPTS)) {
      expect({ key, runsCheck: command.includes('check-bootstrap.sh') }).toEqual({ key, runsCheck: false });
    }
  });
});

describe('the contestant-access check runs in CI', () => {
  it('runs `bash infra/scripts/check-contestant-access.sh` in the sql-lint job, after the bootstrap check and before the shared stack starts', () => {
    const bootstrapCheck = sqlLintStepIndex('bash infra/scripts/check-bootstrap.sh');
    const accessCheck = sqlLintStepIndex('bash infra/scripts/check-contestant-access.sh');
    const stackStart = sqlLintStepIndex('supabase start');
    expect(bootstrapCheck).toBeGreaterThan(-1);
    expect(accessCheck).toBeGreaterThan(bootstrapCheck);
    expect(stackStart).toBeGreaterThan(accessCheck);
  });

  it('keeps the check and the settings command present and run by no script key', () => {
    expect(existsSync(resolve(REPO_ROOT, 'infra/scripts/check-contestant-access.sh'))).toBe(true);
    expect(existsSync(resolve(REPO_ROOT, 'infra/scripts/contestant-access.sql'))).toBe(true);
    for (const [key, command] of Object.entries(SCRIPTS)) {
      expect({
        key,
        runsCheck: command.includes('check-contestant-access.sh'),
        runsCommand: command.includes('contestant-access.sql')
      }).toEqual({ key, runsCheck: false, runsCommand: false });
    }
  });
});

describe('the seed check runs in CI against the seeded stack', () => {
  const lines = jobLines('sql-lint').map((line) => line.trim());
  const stackStart = lines.indexOf('run: supabase start');
  const seedCheck = lines.findIndex((line) => line.includes('psql -X -f infra/scripts/check-seed.sql'));
  const lint = lines.indexOf('run: yarn db:lint:sql');

  it('runs `check-seed.sql` in the sql-lint job after `supabase start` and before `yarn db:lint:sql`', () => {
    expect(stackStart).toBeGreaterThan(-1);
    expect(seedCheck).toBeGreaterThan(stackStart);
    expect(lint).toBeGreaterThan(seedCheck);
  });

  it('requires status 3 and every finding class, and runs on every change', () => {
    const step = lines.slice(seedCheck);
    expect(step.some((line) => /-ne 3\b/.test(line))).toBe(true);
    for (const finding of ['seed user:', 'local address:', 'demo key:']) {
      expect(lines.join('\n')).toContain(`'${finding}'`);
    }
    expect(lines.join('\n')).not.toContain('paths-filter');
  });
});

describe('the pgTAP suite runs last on the shared stack', () => {
  it('runs `supabase test db` in the sql-lint job as the step directly before "Stop Supabase"', () => {
    const runs = jobRuns('sql-lint');
    const pgtap = runs.indexOf('supabase test db');
    const lint = runs.indexOf('yarn db:lint:sql');
    const types = runs.indexOf('yarn db:types');
    expect(lint).toBeGreaterThanOrEqual(0);
    expect(types).toBeGreaterThanOrEqual(0);
    expect(pgtap).toBeGreaterThan(lint);
    expect(pgtap).toBeGreaterThan(types);
    expect(runs[pgtap + 1]).toBe('supabase stop');
    expect(runs.at(-1)).toBe('supabase stop');
  });
});

describe('the shared-stack steps run only on a started stack', () => {
  /** The `sql-lint` job's steps, each as its trimmed lines, split at the `- ` that opens a step. */
  const steps = jobLines('sql-lint')
    .reduce<Array<Array<string>>>((acc, line) => {
      if (/^ {6}- /.test(line)) acc.push([]);
      acc.at(-1)?.push(line.trim().replace(/^-\s+/, ''));
      return acc;
    }, [])
    .filter((step) => step.length > 0);
  const startAt = steps.findIndex((step) => step.includes('run: supabase start'));
  const stopAt = steps.findIndex((step) => step.includes('run: supabase stop'));

  it('starts the stack whatever an earlier check reported, under the id `stack`', () => {
    expect(startAt).toBeGreaterThan(-1);
    expect(steps[startAt]).toContain('id: stack');
    expect(steps[startAt]).toContain('if: ${{ !cancelled() }}');
  });

  it('gates every step between the start and the stop on the start having succeeded', () => {
    expect(stopAt).toBeGreaterThan(startAt + 1);
    for (const step of steps.slice(startAt + 1, stopAt)) {
      expect(step).toContain("if: ${{ !cancelled() && steps.stack.outcome == 'success' }}");
    }
  });
});

describe('the shutdown check runs in CI after the frontend build', () => {
  const runs = jobRuns('frontend-and-shared-module-validation');

  it('is wired as `check:shutdown-exit` running the committed script', () => {
    expect(SCRIPTS['check:shutdown-exit']).toBe('node scripts/check-shutdown-exit.mjs');
    expect(existsSync(resolve(REPO_ROOT, 'scripts/check-shutdown-exit.mjs'))).toBe(true);
  });

  it('runs `yarn check:shutdown-exit` in the frontend job as the step directly after the frontend build', () => {
    const build = runs.indexOf('yarn workspace @openvaa/frontend build');
    expect(build).toBeGreaterThan(-1);
    expect(runs[build + 1]).toBe('yarn check:shutdown-exit');
  });
});

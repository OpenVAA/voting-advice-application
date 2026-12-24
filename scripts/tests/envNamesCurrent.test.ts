/**
 * The retired-name guard, `scripts/assert-env-names-current.mjs`, and the places that run it.
 *
 * The guard is handed env files and refuses one that still assigns a name nothing reads any more: `PUBLIC_SUPABASE_ANON_KEY` (now `PUBLIC_SUPABASE_PUBLISHABLE_KEY`), `SUPABASE_SERVICE_ROLE_KEY` (now `SUPABASE_SECRET_KEY`) and `SUPABASE_ANON_KEY` (deleted). Each refusal is one line naming the file, the retired name and what to do. It also refuses a `SUPABASE_SECRET_KEY` that holds a JWT: the legacy service-role key, which the Edge Functions no longer accept beside the stack's secret key. The files it reads hold secrets, so it reports names only.
 *
 * Every case runs the guard as a child process on fixture files written into a temporary directory, so no real env file is opened. The wiring half asserts that the entry points a stale `.env` would otherwise fail obscurely run the guard before anything else.
 */

import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
/** `scripts/tests` → repo root. */
const REPO_ROOT = resolve(HERE, '../..');
const GUARD = resolve(REPO_ROOT, 'scripts/assert-env-names-current.mjs');
const GUARD_COMMAND = 'node scripts/assert-env-names-current.mjs';

/** Fixture values: distinctive, so that any echo of one in the output is found. */
const VALUE_ONE = 'fixture-value-one-7c1d';
const VALUE_TWO = 'fixture-value-two-a93e';
const VALUE_THREE = 'fixture-value-three-5b02';

const dirs = new Array<string>();

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/**
 * A fresh temporary directory, removed after the case.
 * @returns The directory's path.
 */
function scratch(): string {
  const dir = mkdtempSync(join(tmpdir(), 'env-names-current-'));
  dirs.push(dir);
  return dir;
}

/**
 * Write a fixture env file into a fresh temporary directory.
 * @param lines - The file's lines.
 * @returns The file's path.
 */
function fixture(lines: Array<string>): string {
  const file = join(scratch(), 'fixture.envfile');
  writeFileSync(file, `${lines.join('\n')}\n`);
  return file;
}

/**
 * Run the guard on the given arguments.
 * @param args - The paths handed to the guard.
 * @returns Its exit status, standard output and standard error.
 */
function runGuard(...args: Array<string>): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync(process.execPath, [GUARD, ...args], { encoding: 'utf8' });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

/**
 * The non-empty lines of a stream.
 * @param text - The stream's text.
 * @returns Its lines, empty ones left out.
 */
function linesOf(text: string): Array<string> {
  return text.split('\n').filter((line) => line.trim() !== '');
}

describe('the retired-name guard', () => {
  it('passes a file that assigns none of the retired names, silently', () => {
    const file = fixture([
      'PUBLIC_SUPABASE_URL=http://127.0.0.1:54321',
      `PUBLIC_SUPABASE_PUBLISHABLE_KEY=${VALUE_ONE}`,
      `SUPABASE_SECRET_KEY=${VALUE_TWO}`
    ]);
    const result = runGuard(file);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
  });

  it('refuses a file that assigns all three, one line per name, each naming the file and what to do', () => {
    const file = fixture([
      `PUBLIC_SUPABASE_ANON_KEY=${VALUE_ONE}`,
      `SUPABASE_SERVICE_ROLE_KEY=${VALUE_TWO}`,
      `SUPABASE_ANON_KEY=${VALUE_THREE}`
    ]);
    const result = runGuard(file);
    expect(result.status).toBe(1);
    const lines = linesOf(result.stderr).filter((line) => line.includes('is no longer read'));
    expect(lines).toHaveLength(3);
    for (const line of lines) expect(line.startsWith(file)).toBe(true);
    function lineFor(name: string): string | undefined {
      return lines.find((line) => line.includes(` ${name} is no longer read`));
    }
    expect(lineFor('PUBLIC_SUPABASE_ANON_KEY')).toContain('rename it to PUBLIC_SUPABASE_PUBLISHABLE_KEY');
    expect(lineFor('SUPABASE_SERVICE_ROLE_KEY')).toContain('rename it to SUPABASE_SECRET_KEY');
    expect(lineFor('SUPABASE_ANON_KEY')).toContain('delete it');
  });

  it('counts `export NAME=` as an assignment', () => {
    const file = fixture([`export SUPABASE_SERVICE_ROLE_KEY=${VALUE_TWO}`]);
    const result = runGuard(file);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('SUPABASE_SERVICE_ROLE_KEY is no longer read: rename it to SUPABASE_SECRET_KEY');
  });

  it('does not count a retired name in a comment or inside another variable value', () => {
    const file = fixture([
      '# SUPABASE_ANON_KEY=no-longer-set',
      '   # PUBLIC_SUPABASE_ANON_KEY was renamed',
      'NOTE=SUPABASE_SERVICE_ROLE_KEY=inside-a-value',
      `PUBLIC_SUPABASE_PUBLISHABLE_KEY=${VALUE_ONE} # not PUBLIC_SUPABASE_ANON_KEY`
    ]);
    const result = runGuard(file);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
  });

  it('passes a path that does not exist', () => {
    const result = runGuard(join(scratch(), 'absent.envfile'));
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
  });

  it('exits 2 with a usage line when it is given no path', () => {
    const result = runGuard();
    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/usage/i);
  });

  it('reports every file it is handed, and refuses when any one of them is stale', () => {
    const current = fixture([`SUPABASE_SECRET_KEY=${VALUE_TWO}`]);
    const stale = fixture([`PUBLIC_SUPABASE_ANON_KEY=${VALUE_ONE}`]);
    const result = runGuard(current, stale);
    expect(result.status).toBe(1);
    const lines = linesOf(result.stderr);
    expect(lines).toHaveLength(1);
    expect(lines[0].startsWith(stale)).toBe(true);
  });

  it('never prints a value or a prefix of one', () => {
    const file = fixture([
      `PUBLIC_SUPABASE_ANON_KEY=${VALUE_ONE}`,
      `export SUPABASE_SERVICE_ROLE_KEY="${VALUE_TWO}"`,
      `SUPABASE_ANON_KEY='${VALUE_THREE}'`
    ]);
    const result = runGuard(file);
    const output = result.stdout + result.stderr;
    for (const value of [VALUE_ONE, VALUE_TWO, VALUE_THREE]) {
      expect(output).not.toContain(value);
      expect(output).not.toContain(value.slice(0, 12));
    }
  });

  it('refuses a SUPABASE_SECRET_KEY that holds a JWT, naming the line and the status line to copy, never the value', () => {
    const jwt = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${VALUE_ONE}.${VALUE_TWO}`;
    const file = fixture(['PUBLIC_SUPABASE_URL=http://127.0.0.1:54321', `SUPABASE_SECRET_KEY=${jwt}`]);
    const result = runGuard(file);
    expect(result.status).toBe(1);
    const lines = linesOf(result.stderr);
    expect(lines).toHaveLength(1);
    expect(lines[0].startsWith(`${file}:2: SUPABASE_SECRET_KEY holds a legacy JWT`)).toBe(true);
    expect(lines[0]).toContain('the SECRET_KEY line of `yarn workspace @openvaa/supabase supabase status -o env`');
    const output = result.stdout + result.stderr;
    for (const fragment of ['eyJ', VALUE_ONE, VALUE_TWO]) expect(output).not.toContain(fragment);
  });

  it('refuses a quoted or exported JWT secret key as well', () => {
    for (const line of [
      `SUPABASE_SECRET_KEY="eyJhbGciOiJIUzI1NiJ9.${VALUE_ONE}.${VALUE_TWO}"`,
      `export SUPABASE_SECRET_KEY='eyJhbGciOiJIUzI1NiJ9.${VALUE_ONE}.${VALUE_TWO}'`
    ]) {
      const result = runGuard(fixture([line]));
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('SUPABASE_SECRET_KEY holds a legacy JWT');
    }
  });

  it('passes an sb_secret_ key, an empty value and a template placeholder', () => {
    for (const value of [`sb_secret_${VALUE_ONE}`, '', '<your-supabase-secret-key>']) {
      const result = runGuard(fixture([`SUPABASE_SECRET_KEY=${value}`]));
      expect(result.stderr).toBe('');
      expect(result.status).toBe(0);
    }
  });

  it('tells a renamed SUPABASE_SERVICE_ROLE_KEY to take the stack secret key, not keep its value', () => {
    const result = runGuard(fixture([`SUPABASE_SERVICE_ROLE_KEY=${VALUE_TWO}`]));
    expect(result.stderr).toContain('the SECRET_KEY line of `yarn workspace @openvaa/supabase supabase status -o env`');
    expect(result.stderr).not.toMatch(/SUPABASE_SERVICE_ROLE_KEY.*value may stay/);
  });

  it('passes the two tracked env templates', () => {
    const result = runGuard(
      resolve(REPO_ROOT, '.env.example'),
      resolve(REPO_ROOT, 'apps/supabase/supabase/functions/.env.example')
    );
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
  });
});

describe('the entry points run the retired-name guard first', () => {
  const scripts = (
    JSON.parse(readFileSync(resolve(REPO_ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string> }
  ).scripts;

  it.each(['dev', 'db:seed', 'db:seed:teardown'])('`%s` runs it on the root .env before its own command', (key) => {
    expect(scripts[key].startsWith(`${GUARD_COMMAND} .env && `)).toBe(true);
  });

  it('`check:env-local` runs it on the root .env and the functions .env before its chain', () => {
    expect(
      scripts['check:env-local'].startsWith(`${GUARD_COMMAND} .env apps/supabase/supabase/functions/.env && `)
    ).toBe(true);
  });

  it('`assert:env-names-current` runs it on the two templates, as a link of `lint:check`', () => {
    const command = scripts['assert:env-names-current'];
    expect(command.startsWith(`${GUARD_COMMAND} `)).toBe(true);
    expect(command.split(' ')).toEqual(
      expect.arrayContaining(['.env.example', 'apps/supabase/supabase/functions/.env.example'])
    );
    const links = scripts['lint:check'].split('&&').map((link) => link.trim());
    expect(links).toContain('yarn assert:env-names-current');
  });

  it('the E2E wrapper runs it on the root .env before it prepares the database', () => {
    const lines = readFileSync(resolve(REPO_ROOT, 'tests/scripts/e2e-run.sh'), 'utf8').split('\n');
    function isCode(line: string): boolean {
      return line.trim() !== '' && !line.trim().startsWith('#');
    }
    const guardAt = lines.findIndex((line) => isCode(line) && line.includes('assert-env-names-current.mjs'));
    const preparationAt = lines.findIndex((line) => line.startsWith('if [ "$DB_RESET" = true ]; then'));
    expect(guardAt).toBeGreaterThan(-1);
    expect(preparationAt).toBeGreaterThan(-1);
    expect(guardAt).toBeLessThan(preparationAt);
  });
});

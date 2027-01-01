/**
 * Unit tests for the worker count `tests/scripts/e2e-run.sh` records as `expected_workers` in a run's `env-posture.txt`.
 *
 * The wrapper mirrors the `workers` expression of `tests/playwright.config.ts` in its `config_workers` function, with `CI` unset as the wrapper leaves it, and `expected_workers` prints `--workers` when one was given and that mirror otherwise. Both functions are taken out of the script with `sed` and run in `bash` under each environment, with every variable they read passed explicitly. The config's `workers` line is read as text and held to the exact expression the mirror copies, so changing one side without the other fails here.
 *
 * Run: yarn test:unit:tests e2eRunPosture
 */

import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { describe, expect, it } from 'vitest';

const TESTS_DIR = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');
const WRAPPER = path.join(TESTS_DIR, 'scripts/e2e-run.sh');
const CONFIG = path.join(TESTS_DIR, 'playwright.config.ts');

/** The `workers` expression of the config that `config_workers` mirrors. */
const CONFIG_WORKERS_EXPRESSION =
  "workers: process.env.CI ? 1 : process.env.GITHUB_ACTIONS === 'true' ? 4 : ON_SLOW_HOST ? 3 : 6,";

/** The environment variables the two functions may read; each case sets the ones it needs and leaves the others unset. */
interface PostureEnv {
  GITHUB_ACTIONS?: string;
  E2E_SLOW_HOST?: string;
  WORKERS?: string;
}

/** Runs one of the wrapper's worker functions in a clean `bash` and returns what it prints. */
function runFunction(name: 'config_workers' | 'expected_workers', env: PostureEnv): string {
  const extract = 'sed -n \'/^config_workers()/,/^}/p;/^expected_workers()/,/^}/p\' "$1"';
  const script = `eval "$(${extract})"\n${name}`;
  const result = spawnSync('bash', ['-c', script, 'posture', WRAPPER], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH ?? '/usr/bin:/bin', ...env }
  });
  expect(result.stderr, `${name} wrote to stderr`).toBe('');
  expect(result.status, `${name} exited non-zero`).toBe(0);
  return result.stdout.trim();
}

describe('config_workers', () => {
  it.each<[string, PostureEnv, string]>([
    ['GitHub Actions', { GITHUB_ACTIONS: 'true' }, '4'],
    ['GitHub Actions on a declared slow host', { GITHUB_ACTIONS: 'true', E2E_SLOW_HOST: '1' }, '4'],
    ['a declared slow host', { E2E_SLOW_HOST: '1' }, '3'],
    ['neither', {}, '6'],
    ['E2E_SLOW_HOST=0', { E2E_SLOW_HOST: '0' }, '6'],
    ['GITHUB_ACTIONS other than true', { GITHUB_ACTIONS: 'false' }, '6']
  ])('prints the config worker count under %s', (_label, env, expected) => {
    expect(runFunction('config_workers', env)).toBe(expected);
  });
});

describe('expected_workers', () => {
  it('prints --workers when one was given', () => {
    expect(runFunction('expected_workers', { WORKERS: '2', E2E_SLOW_HOST: '1' })).toBe('2');
    expect(runFunction('expected_workers', { WORKERS: '5', GITHUB_ACTIONS: 'true' })).toBe('5');
  });

  it('prints the config worker count when --workers was not given', () => {
    expect(runFunction('expected_workers', { E2E_SLOW_HOST: '1' })).toBe('3');
    expect(runFunction('expected_workers', { GITHUB_ACTIONS: 'true' })).toBe('4');
    expect(runFunction('expected_workers', { WORKERS: '' })).toBe('6');
  });

  it('is what the posture block records', () => {
    expect(fs.readFileSync(WRAPPER, 'utf8')).toContain('echo "expected_workers=$(expected_workers)"');
  });
});

describe('the mirrored expression', () => {
  it('matches the workers line of tests/playwright.config.ts', () => {
    // Only the config's own top-level `workers` property, indented one level inside `defineConfig`; a project's `workers` sits deeper, or above the call.
    const config = fs.readFileSync(CONFIG, 'utf8');
    const workersLines = config
      .slice(config.indexOf('export default defineConfig('))
      .split('\n')
      .filter((line) => /^ {2}workers:/.test(line))
      .map((line) => line.trim());
    expect(
      workersLines,
      'tests/playwright.config.ts changed its workers expression: change config_workers in tests/scripts/e2e-run.sh to match, then this expression'
    ).toEqual([CONFIG_WORKERS_EXPRESSION]);
  });
});

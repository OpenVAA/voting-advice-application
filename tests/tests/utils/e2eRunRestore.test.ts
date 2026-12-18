/**
 * Unit tests for the restore decision of `tests/scripts/e2e-run.sh`.
 *
 * At teardown the wrapper restores the checkout's stack (`yarn db:stop`, then `yarn db:start`) only when `restore_wanted` prints `yes`: the identity provider's function server was started, which replaced the stack's edge runtime, and `--no-restore` was not given. The function is taken out of the script with `sed` and run in `bash` with every variable it reads passed explicitly. The last case asks the wrapper's own usage text for the flag.
 *
 * Run: yarn test:unit:tests e2eRunRestore
 */

import { spawnSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import { describe, expect, it } from 'vitest';

const TESTS_DIR = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');
const WRAPPER = path.join(TESTS_DIR, 'scripts/e2e-run.sh');

/** The variables `restore_wanted` reads; each case sets both, or leaves one unset. */
interface RestoreEnv {
  IDP_STARTED?: string;
  RESTORE?: string;
}

/** Runs `restore_wanted` in a clean `bash` and returns what it prints. */
function restoreWanted(env: RestoreEnv): string {
  const script = 'eval "$(sed -n \'/^restore_wanted()/,/^}/p\' "$1")"\nrestore_wanted';
  const result = spawnSync('bash', ['-c', script, 'restore', WRAPPER], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH ?? '/usr/bin:/bin', ...env }
  });
  expect(result.stderr, 'restore_wanted wrote to stderr').toBe('');
  expect(result.status, 'restore_wanted exited non-zero').toBe(0);
  return result.stdout.trim();
}

describe('restore_wanted', () => {
  it('prints yes when the function server was started and --no-restore was not given', () => {
    expect(restoreWanted({ IDP_STARTED: 'true', RESTORE: 'true' })).toBe('yes');
  });

  it('prints no under --no-restore, whether or not the function server was started', () => {
    expect(restoreWanted({ IDP_STARTED: 'true', RESTORE: 'false' })).toBe('no');
    expect(restoreWanted({ IDP_STARTED: 'false', RESTORE: 'false' })).toBe('no');
  });

  it('prints no when the function server was not started', () => {
    expect(restoreWanted({ IDP_STARTED: 'false', RESTORE: 'true' })).toBe('no');
    expect(restoreWanted({ RESTORE: 'true' })).toBe('no');
  });
});

describe('e2e-run.sh --help', () => {
  it('lists --no-restore', () => {
    const result = spawnSync('bash', [WRAPPER, '--help'], { encoding: 'utf8' });
    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(/^# +--no-restore +OPTIONAL\./m);
  });
});

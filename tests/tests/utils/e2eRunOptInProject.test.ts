/**
 * Unit tests for the refusal of `tests/scripts/e2e-run.sh` to run in an opt-in mode without `--project`.
 *
 * Each mode variable makes the run serve what only its own opt-in projects expect, so a run that names no project is refused as a usage error before the wrapper touches anything: no run directory, no stack, no dev server.
 *
 * Run: yarn test:unit:tests e2eRunOptInProject
 */

import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { afterEach, describe, expect, it } from 'vitest';

const WRAPPER = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '../../scripts/e2e-run.sh');

const MODE_VARIABLES = ['PLAYWRIGHT_EDGE_HOST_MODE', 'PLAYWRIGHT_FRONTEND_HOST_MODE', 'PLAYWRIGHT_DOWNSTREAM_FIXTURE'];

const scratchDirs: Array<string> = [];

afterEach(() => {
  for (const dir of scratchDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function freshRunDir(): string {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-run-opt-in-'));
  scratchDirs.push(parent);
  return path.join(parent, 'run');
}

describe('e2e-run.sh in an opt-in mode', () => {
  it.each(MODE_VARIABLES)('refuses %s without --project, naming it, before creating the run directory', (variable) => {
    const runDir = freshRunDir();
    const env: NodeJS.ProcessEnv = { ...process.env, FRONTEND_PORT: '5173' };
    for (const name of MODE_VARIABLES) delete env[name];
    env[variable] = '1';
    const result = spawnSync('bash', [WRAPPER, '--run-dir', runDir, '--no-watch', '--no-db-reset'], {
      encoding: 'utf8',
      timeout: 30_000,
      env
    });
    expect(result.status).toBe(2);
    expect(result.stderr.split('\n')).toContain(
      `e2e-run.sh: --project <name> is needed with the opt-in variables set: ${variable}`
    );
    expect(fs.existsSync(runDir)).toBe(false);
  });
});

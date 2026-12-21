/**
 * Unit tests for the `PLAYWRIGHT_FRONTEND_HOST_MODE` opt-in of `tests/scripts/e2e-run.sh`.
 *
 * The opt-in run serves the frontend in host mode on `http://e2e.localhost:5173` and `http://admin.localhost:5173`, and the mock issuer registers the central callback on port 5173 alone, so on any other frontend port the wrapper refuses the run as a usage error before it touches anything: no run directory, no stack, no dev server. It is refused the same way together with `PLAYWRIGHT_DOWNSTREAM_FIXTURE`.
 *
 * Run: yarn test:unit:tests e2eRunFrontendHostMode
 */

import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { afterEach, describe, expect, it } from 'vitest';

const WRAPPER = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '../../scripts/e2e-run.sh');

const scratchDirs: Array<string> = [];

afterEach(() => {
  for (const dir of scratchDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function freshRunDir(): string {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-run-frontend-host-'));
  scratchDirs.push(parent);
  return path.join(parent, 'run');
}

function runWrapper(runDir: string, env: Record<string, string>): ReturnType<typeof spawnSync> {
  const base: NodeJS.ProcessEnv = { ...process.env };
  delete base.PLAYWRIGHT_EDGE_HOST_MODE;
  delete base.PLAYWRIGHT_DOWNSTREAM_FIXTURE;
  delete base.PLAYWRIGHT_FRONTEND_HOST_MODE;
  return spawnSync(
    'bash',
    [WRAPPER, '--run-dir', runDir, '--no-watch', '--no-db-reset', '--project', 'scratch-central-bank-id'],
    { encoding: 'utf8', timeout: 30_000, env: { ...base, ...env } }
  );
}

describe('e2e-run.sh PLAYWRIGHT_FRONTEND_HOST_MODE', () => {
  it('refuses the opt-in on a frontend port other than 5173, naming both, before creating the run directory', () => {
    const runDir = freshRunDir();
    const result = runWrapper(runDir, { PLAYWRIGHT_FRONTEND_HOST_MODE: '1', FRONTEND_PORT: '5273' });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('PLAYWRIGHT_FRONTEND_HOST_MODE');
    expect(result.stderr).toContain('FRONTEND_PORT=5273');
    expect(result.stderr).toContain('5173');
    expect(fs.existsSync(runDir)).toBe(false);
  });

  it('refuses the opt-in together with the downstream fixture, before creating the run directory', () => {
    const runDir = freshRunDir();
    const result = runWrapper(runDir, {
      PLAYWRIGHT_FRONTEND_HOST_MODE: '1',
      PLAYWRIGHT_DOWNSTREAM_FIXTURE: '1',
      FRONTEND_PORT: '5173'
    });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('PLAYWRIGHT_FRONTEND_HOST_MODE');
    expect(result.stderr).toContain('PLAYWRIGHT_DOWNSTREAM_FIXTURE');
    expect(fs.existsSync(runDir)).toBe(false);
  });

  it('documents the opt-in in the usage block', () => {
    const result = spawnSync('bash', [WRAPPER, '--help'], { encoding: 'utf8', timeout: 30_000 });
    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(/^#.*PLAYWRIGHT_FRONTEND_HOST_MODE/m);
    expect(result.stdout).toMatch(/^#.*frontend_mode=host/m);
  });
});

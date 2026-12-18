/**
 * Unit tests for the `PLAYWRIGHT_EDGE_HOST_MODE` opt-in of `tests/scripts/e2e-run.sh`.
 *
 * The opt-in run mails links on `http://<label>.localhost:5173` and `http://admin.localhost:5173`, which the local redirect entries of `config.toml` admit on port 5173 only. On any other frontend port the wrapper refuses the run as a usage error before it touches anything: no run directory, no stack, no dev server. The refusal of the opt-in without `--project` is the Playwright config's.
 *
 * Run: yarn test:unit:tests e2eRunEdgeHostMode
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
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-run-edge-host-'));
  scratchDirs.push(parent);
  return path.join(parent, 'run');
}

describe('e2e-run.sh PLAYWRIGHT_EDGE_HOST_MODE', () => {
  it('refuses the opt-in on a frontend port other than 5173, naming both, before creating the run directory', () => {
    const runDir = freshRunDir();
    const result = spawnSync(
      'bash',
      [WRAPPER, '--run-dir', runDir, '--no-watch', '--no-db-reset', '--project', 'edge-host-mode'],
      {
        encoding: 'utf8',
        timeout: 30_000,
        env: { ...process.env, PLAYWRIGHT_EDGE_HOST_MODE: '1', FRONTEND_PORT: '5273' }
      }
    );
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('PLAYWRIGHT_EDGE_HOST_MODE');
    expect(result.stderr).toContain('FRONTEND_PORT=5273');
    expect(result.stderr).toContain('5173');
    expect(fs.existsSync(runDir)).toBe(false);
  });

  it('documents the opt-in in the usage block', () => {
    const result = spawnSync('bash', [WRAPPER, '--help'], { encoding: 'utf8', timeout: 30_000 });
    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(/^#.*PLAYWRIGHT_EDGE_HOST_MODE/m);
    expect(result.stdout).toMatch(/^#.*E2E_EDGE_LOG/m);
  });
});

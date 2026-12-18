/**
 * Unit tests for the `--no-deps` flag of `tests/scripts/e2e-run.sh`.
 *
 * `--no-deps` runs one project without its dependency closure, so it is valid only beside `--project`. Given alone it must be refused as a usage error before the wrapper touches anything: no run directory, no stack, no dev server. The wrapper is run as a caller runs it, with `bash`, and its run directory is a path inside a fresh temporary directory that must still not exist afterwards.
 *
 * Run: yarn test:unit:tests e2eRunNoDeps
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
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-run-no-deps-'));
  scratchDirs.push(parent);
  return path.join(parent, 'run');
}

describe('e2e-run.sh --no-deps', () => {
  it('refuses --no-deps without --project as a usage error, before creating the run directory', () => {
    const runDir = freshRunDir();
    const result = spawnSync('bash', [WRAPPER, '--run-dir', runDir, '--no-watch', '--no-deps'], {
      encoding: 'utf8',
      timeout: 30_000
    });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('e2e-run.sh: --no-deps needs --project <name>');
    expect(fs.existsSync(runDir)).toBe(false);
  });

  it('lists --no-deps in the usage block', () => {
    const result = spawnSync('bash', [WRAPPER, '--help'], { encoding: 'utf8', timeout: 30_000 });
    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(/^#\s+--no-deps\s/m);
  });
});

// @vitest-environment node

// Node environment for the same reason as `vite.projectIdEnv.test.ts`: this file builds real directory trees and spawns child processes, neither of which wants the project-wide jsdom realm.
import { spawn } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { instanceAssetsDir, keepAssetsDirFresh } from './instanceAssets.js';
import type * as Fs from 'node:fs';
import type * as InstanceAssets from './instanceAssets.js';

/**
 * The instance static-asset layer: `instance/static/` laid over the frontend's `static/` by relative path.
 *
 * Each case builds a throwaway repo root holding a frontend directory, so nothing here depends on the checkout's own `instance/` or `apps/frontend/static/`.
 */
describe('instanceAssetsDir', () => {
  const roots: Array<string> = [];

  /** Make a repo root with a frontend dir whose `static/` holds `favicon.png` and `fonts/inter.css`. */
  function makeTree(): { repoRoot: string; frontendDir: string } {
    const repoRoot = mkdtempSync(join(tmpdir(), 'openvaa-instance-assets-'));
    roots.push(repoRoot);
    const frontendDir = join(repoRoot, 'apps', 'frontend');
    writeFile(join(frontendDir, 'static', 'favicon.png'), 'BASE');
    writeFile(join(frontendDir, 'static', 'fonts', 'inter.css'), 'BASE-FONT');
    writeFile(join(frontendDir, 'static', 'images', 'hero.png'), 'BASE-HERO');
    return { repoRoot, frontendDir };
  }

  /** Write `contents` to `path`, creating its parent directories. */
  function writeFile(path: string, contents: string): void {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, contents, 'utf8');
  }

  /** Every regular file under `dir`, as sorted relative paths. */
  function listFiles(dir: string): Array<string> {
    return readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => relative(dir, join(entry.parentPath, entry.name)))
      .sort();
  }

  /** The dir name a merged dir gets: `static-` and the sha256 hex digest of its inputs. */
  const MERGED_DIR = /^static-[0-9a-f]{64}$/;

  /** Set the modification time of `path` to `days` days ago. */
  function ageBy(path: string, days: number): void {
    const seconds = (Date.now() - days * 24 * 60 * 60 * 1000) / 1000;
    utimesSync(path, seconds, seconds);
  }

  /**
   * Load a fresh copy of `instanceAssets.js` whose `renameSync` is `renameSync`, so build()'s rename can be made to meet a dir another loader placed or to fail.
   */
  async function loadWithRename(
    renameSync: (fs: typeof Fs, from: string, to: string) => void
  ): Promise<typeof InstanceAssets> {
    vi.doMock('node:fs', async (importOriginal) => {
      const fs = await importOriginal<typeof Fs>();
      return { ...fs, renameSync: (from: string, to: string) => renameSync(fs, from, to) };
    });
    vi.resetModules();
    return import('./instanceAssets.js');
  }

  afterEach(() => {
    vi.doUnmock('node:fs');
    vi.resetModules();
    while (roots.length) rmSync(roots.pop() as string, { recursive: true, force: true });
  });

  it('returns static and creates nothing when there is no instance directory', () => {
    const { repoRoot, frontendDir } = makeTree();
    expect(instanceAssetsDir({ repoRoot, frontendDir })).toBe('static');
    expect(existsSync(join(frontendDir, '.instance'))).toBe(false);
  });

  it('returns static when instance/ holds only a README', () => {
    const { repoRoot, frontendDir } = makeTree();
    writeFile(join(repoRoot, 'instance', 'README.md'), '# Instance');
    expect(instanceAssetsDir({ repoRoot, frontendDir })).toBe('static');
    expect(existsSync(join(frontendDir, '.instance'))).toBe(false);
  });

  it('returns static when instance/static is empty or holds only empty directories', () => {
    const { repoRoot, frontendDir } = makeTree();
    mkdirSync(join(repoRoot, 'instance', 'static'), { recursive: true });
    expect(instanceAssetsDir({ repoRoot, frontendDir })).toBe('static');
    mkdirSync(join(repoRoot, 'instance', 'static', 'images', 'empty'), { recursive: true });
    expect(instanceAssetsDir({ repoRoot, frontendDir })).toBe('static');
    expect(existsSync(join(frontendDir, '.instance'))).toBe(false);
  });

  it('lays an instance file over the base file of the same path and keeps the base-only files', () => {
    const { repoRoot, frontendDir } = makeTree();
    writeFile(join(repoRoot, 'instance', 'static', 'favicon.png'), 'INSTANCE');
    const dir = instanceAssetsDir({ repoRoot, frontendDir });
    expect(dirname(dir)).toBe(resolve(frontendDir, '.instance'));
    expect(relative(dirname(dir), dir)).toMatch(MERGED_DIR);
    expect(readFileSync(join(dir, 'favicon.png'), 'utf8')).toBe('INSTANCE');
    expect(readFileSync(join(dir, 'fonts', 'inter.css'), 'utf8')).toBe('BASE-FONT');
    expect(readFileSync(join(frontendDir, 'static', 'favicon.png'), 'utf8')).toBe('BASE');
  });

  it('reads the static files of the directory OPENVAA_INSTANCE_DIR names instead of instance/static', () => {
    const { repoRoot, frontendDir } = makeTree();
    writeFile(join(repoRoot, 'instance', 'static', 'favicon.png'), 'REPO-INSTANCE');
    writeFile(join(repoRoot, 'tests', 'fixture', 'instance', 'static', 'ext', 'mark.svg'), 'FIXTURE-MARK');
    const dir = instanceAssetsDir({ repoRoot, frontendDir, env: { OPENVAA_INSTANCE_DIR: 'tests/fixture/instance' } });
    expect(readFileSync(join(dir, 'ext', 'mark.svg'), 'utf8')).toBe('FIXTURE-MARK');
    expect(readFileSync(join(dir, 'favicon.png'), 'utf8')).toBe('BASE');
  });

  it('overrides a nested file by path and adds instance-only files', () => {
    const { repoRoot, frontendDir } = makeTree();
    writeFile(join(repoRoot, 'instance', 'static', 'images', 'hero.png'), 'INSTANCE-HERO');
    writeFile(join(repoRoot, 'instance', 'static', 'images', 'logo.svg'), 'INSTANCE-LOGO');
    const dir = instanceAssetsDir({ repoRoot, frontendDir });
    expect(readFileSync(join(dir, 'images', 'hero.png'), 'utf8')).toBe('INSTANCE-HERO');
    expect(readFileSync(join(dir, 'images', 'logo.svg'), 'utf8')).toBe('INSTANCE-LOGO');
    expect(readFileSync(join(dir, 'favicon.png'), 'utf8')).toBe('BASE');
    expect(listFiles(dir)).toEqual(['favicon.png', 'fonts/inter.css', 'images/hero.png', 'images/logo.svg']);
  });

  it('adds new files under static/ext/ beside every base file while replacing a base file', () => {
    const { repoRoot, frontendDir } = makeTree();
    writeFile(join(repoRoot, 'instance', 'static', 'favicon.png'), 'INSTANCE');
    writeFile(join(repoRoot, 'instance', 'static', 'ext', 'mark.svg'), 'EXT-MARK');
    writeFile(join(repoRoot, 'instance', 'static', 'ext', 'icons', 'queue.svg'), 'EXT-QUEUE');
    const dir = instanceAssetsDir({ repoRoot, frontendDir });
    expect(listFiles(dir)).toEqual([
      'ext/icons/queue.svg',
      'ext/mark.svg',
      'favicon.png',
      'fonts/inter.css',
      'images/hero.png'
    ]);
    expect(readFileSync(join(dir, 'ext', 'mark.svg'), 'utf8')).toBe('EXT-MARK');
    expect(readFileSync(join(dir, 'favicon.png'), 'utf8')).toBe('INSTANCE');
    expect(readFileSync(join(dir, 'images', 'hero.png'), 'utf8')).toBe('BASE-HERO');
  });

  it('builds a new dir when the inputs change and leaves the earlier dir readable and unchanged', () => {
    const { repoRoot, frontendDir } = makeTree();
    writeFile(join(repoRoot, 'instance', 'static', 'favicon.png'), 'INSTANCE');
    writeFile(join(repoRoot, 'instance', 'static', 'extra.txt'), 'EXTRA');
    const first = instanceAssetsDir({ repoRoot, frontendDir });
    const firstFiles = listFiles(first);
    const firstIno = statSync(first).ino;

    rmSync(join(repoRoot, 'instance', 'static', 'extra.txt'));
    const second = instanceAssetsDir({ repoRoot, frontendDir });

    expect(second).not.toBe(first);
    expect(relative(dirname(second), second)).toMatch(MERGED_DIR);
    expect(existsSync(join(second, 'extra.txt'))).toBe(false);
    expect(readFileSync(join(second, 'favicon.png'), 'utf8')).toBe('INSTANCE');

    expect(statSync(first).ino).toBe(firstIno);
    expect(listFiles(first)).toEqual(firstFiles);
    expect(readFileSync(join(first, 'extra.txt'), 'utf8')).toBe('EXTRA');
  });

  it('reuses the merged dir untouched when the inputs are unchanged', () => {
    const { repoRoot, frontendDir } = makeTree();
    writeFile(join(repoRoot, 'instance', 'static', 'favicon.png'), 'INSTANCE');
    const dir = instanceAssetsDir({ repoRoot, frontendDir });
    const before = statSync(dir);
    const fileBefore = statSync(join(dir, 'favicon.png'));
    expect(instanceAssetsDir({ repoRoot, frontendDir })).toBe(dir);
    const after = statSync(dir);
    expect(after.ino).toBe(before.ino);
    expect(statSync(join(dir, 'favicon.png')).mtimeMs).toBe(fileBefore.mtimeMs);
    expect(readdirSync(join(frontendDir, '.instance'))).toEqual([relative(dirname(dir), dir)]);
  });

  it('gives concurrent loaders the same complete dir and leaves no temporary siblings', async () => {
    const { repoRoot, frontendDir } = makeTree();
    writeFile(join(repoRoot, 'instance', 'static', 'favicon.png'), 'INSTANCE');
    writeFile(join(repoRoot, 'instance', 'static', 'images', 'logo.svg'), 'INSTANCE-LOGO');
    const moduleUrl = pathToFileURL(fileURLToPath(new URL('./instanceAssets.js', import.meta.url))).href;
    const script = `import { instanceAssetsDir } from ${JSON.stringify(moduleUrl)};
process.stdout.write(instanceAssetsDir({ repoRoot: ${JSON.stringify(repoRoot)}, frontendDir: ${JSON.stringify(frontendDir)} }));`;

    function load(): Promise<{ code: number | null; out: string; err: string }> {
      return new Promise((done) => {
        const child = spawn(process.execPath, ['--input-type=module', '-e', script]);
        let out = '';
        let err = '';
        child.stdout.on('data', (chunk) => (out += chunk));
        child.stderr.on('data', (chunk) => (err += chunk));
        child.on('close', (code) => done({ code, out, err }));
      });
    }

    const results = await Promise.all([load(), load(), load(), load()]);
    const expected = results[0].out;
    expect(relative(resolve(frontendDir, '.instance'), expected)).toMatch(MERGED_DIR);
    for (const result of results) {
      expect(result.err).toBe('');
      expect(result.code).toBe(0);
      expect(result.out).toBe(expected);
    }
    expect(listFiles(expected)).toEqual(['favicon.png', 'fonts/inter.css', 'images/hero.png', 'images/logo.svg']);
    expect(readdirSync(join(frontendDir, '.instance'))).toEqual([relative(dirname(expected), expected)]);
  });

  it('reuses a dir already at the fingerprint path without replacing it', () => {
    const { repoRoot, frontendDir } = makeTree();
    writeFile(join(repoRoot, 'instance', 'static', 'favicon.png'), 'INSTANCE');
    const dir = instanceAssetsDir({ repoRoot, frontendDir });
    const files = listFiles(dir);
    const ino = statSync(dir).ino;
    // A marker the merged copy never holds shows whether the dir was kept or replaced.
    writeFile(join(dir, 'placed-by-other-loader.txt'), 'OTHER');
    expect(instanceAssetsDir({ repoRoot, frontendDir })).toBe(dir);
    expect(statSync(dir).ino).toBe(ino);
    expect(listFiles(dir)).toEqual([...files, 'placed-by-other-loader.txt'].sort());
    expect(readdirSync(join(frontendDir, '.instance'))).toEqual([relative(dirname(dir), dir)]);
  });

  it('keeps the dir another loader placed at the fingerprint path while this one was copying', async () => {
    const { repoRoot, frontendDir } = makeTree();
    writeFile(join(repoRoot, 'instance', 'static', 'favicon.png'), 'INSTANCE');
    let placedAt: string | undefined;
    const { instanceAssetsDir: load } = await loadWithRename((fs, from, to) => {
      placedAt = to;
      fs.mkdirSync(to, { recursive: true });
      fs.writeFileSync(join(to, 'placed-by-other-loader.txt'), 'OTHER');
      fs.renameSync(from, to);
    });
    const dir = load({ repoRoot, frontendDir });
    expect(dir).toBe(placedAt);
    expect(relative(resolve(frontendDir, '.instance'), dir)).toMatch(MERGED_DIR);
    expect(readFileSync(join(dir, 'placed-by-other-loader.txt'), 'utf8')).toBe('OTHER');
    expect(readdirSync(join(frontendDir, '.instance')).filter((name) => name.startsWith('static.tmp-'))).toEqual([]);
  });

  it('rethrows a rename error other than a dir already at the fingerprint path', async () => {
    const { repoRoot, frontendDir } = makeTree();
    writeFile(join(repoRoot, 'instance', 'static', 'favicon.png'), 'INSTANCE');
    const { instanceAssetsDir: load } = await loadWithRename(() => {
      throw Object.assign(new Error('permission denied'), { code: 'EACCES' });
    });
    expect(() => load({ repoRoot, frontendDir })).toThrow('permission denied');
  });

  it('prunes only the other dirs and leftovers that are more than a day old', () => {
    const { repoRoot, frontendDir } = makeTree();
    const instanceOut = join(frontendDir, '.instance');
    for (const name of ['static', 'static-00000000000000aa', 'static.tmp-old', 'project.inlang'])
      writeFile(join(instanceOut, name, 'file.txt'), name);
    writeFile(join(instanceOut, 'static-00000000000000bb', 'file.txt'), 'young');
    for (const name of ['static', 'static-00000000000000aa', 'static.tmp-old', 'project.inlang'])
      ageBy(join(instanceOut, name), 2);
    ageBy(join(instanceOut, 'static-00000000000000bb'), 0.5);

    writeFile(join(repoRoot, 'instance', 'static', 'favicon.png'), 'INSTANCE');
    const dir = instanceAssetsDir({ repoRoot, frontendDir });

    expect(readdirSync(instanceOut).sort()).toEqual(
      ['project.inlang', 'static', 'static-00000000000000bb', relative(instanceOut, dir)].sort()
    );
  });

  it('keeps a reused dir that is more than a day old and refreshes its modification time', () => {
    const { repoRoot, frontendDir } = makeTree();
    writeFile(join(repoRoot, 'instance', 'static', 'favicon.png'), 'INSTANCE');
    const dir = instanceAssetsDir({ repoRoot, frontendDir });
    ageBy(dir, 2);
    expect(instanceAssetsDir({ repoRoot, frontendDir })).toBe(dir);
    expect(Date.now() - statSync(dir).mtimeMs).toBeLessThan(60 * 60 * 1000);
    expect(readFileSync(join(dir, 'favicon.png'), 'utf8')).toBe('INSTANCE');
  });

  it('keeps the merged dir in use fresh on its interval until stopped, and ignores any other assets dir', () => {
    vi.useFakeTimers();
    try {
      const { repoRoot, frontendDir } = makeTree();
      writeFile(join(repoRoot, 'instance', 'static', 'favicon.png'), 'INSTANCE');
      const dir = instanceAssetsDir({ repoRoot, frontendDir });

      expect(keepAssetsDirFresh(undefined)).toBeTypeOf('function');
      expect(keepAssetsDirFresh('static')).toBeTypeOf('function');
      expect(keepAssetsDirFresh(join(frontendDir, 'static'))).toBeTypeOf('function');
      expect(vi.getTimerCount()).toBe(0);

      const stop = keepAssetsDirFresh(dir, 1000);
      ageBy(dir, 2);
      vi.advanceTimersByTime(1000);
      expect(Date.now() - statSync(dir).mtimeMs).toBeLessThan(60 * 1000);

      stop();
      ageBy(dir, 2);
      vi.advanceTimersByTime(5000);
      expect(Date.now() - statSync(dir).mtimeMs).toBeGreaterThan(24 * 60 * 60 * 1000);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('refuses a symlinked file, naming it, before writing anything', () => {
    const { repoRoot, frontendDir } = makeTree();
    const outside = join(repoRoot, 'secret.txt');
    writeFile(outside, 'SECRET');
    writeFile(join(repoRoot, 'instance', 'static', 'favicon.png'), 'INSTANCE');
    symlinkSync(outside, join(repoRoot, 'instance', 'static', 'link.png'));
    expect(() => instanceAssetsDir({ repoRoot, frontendDir })).toThrow(
      'instance/static/link.png is a symbolic link; symbolic links are not allowed in instance/static'
    );
    expect(existsSync(join(frontendDir, '.instance'))).toBe(false);
  });

  it('refuses a symlinked directory, naming it, and leaves an earlier merged dir intact', () => {
    const { repoRoot, frontendDir } = makeTree();
    writeFile(join(repoRoot, 'instance', 'static', 'favicon.png'), 'INSTANCE');
    const dir = instanceAssetsDir({ repoRoot, frontendDir });
    const outsideDir = join(repoRoot, 'outside');
    writeFile(join(outsideDir, 'secret.txt'), 'SECRET');
    mkdirSync(join(repoRoot, 'instance', 'static', 'images'), { recursive: true });
    symlinkSync(outsideDir, join(repoRoot, 'instance', 'static', 'images', 'linked'));
    expect(() => instanceAssetsDir({ repoRoot, frontendDir })).toThrow(
      'instance/static/images/linked is a symbolic link; symbolic links are not allowed in instance/static'
    );
    expect(readFileSync(join(dir, 'favicon.png'), 'utf8')).toBe('INSTANCE');
    expect(readdirSync(join(frontendDir, '.instance'))).toEqual([relative(dirname(dir), dir)]);
  });
});

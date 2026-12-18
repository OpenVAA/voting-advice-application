/**
 * The instance static-asset layer.
 *
 * SvelteKit serves, lists and copies exactly one assets directory (`kit.files.assets`). To let an instance replace single files of the frontend's own `static/` (a favicon, a hero image, a font stylesheet, a logo), this module builds a merged copy under `apps/frontend/.instance/`: the frontend's `static/` first, then every file of `instance/static/` laid over it by relative path, so an instance file wins over the base file of the same path and base-only files stay. The merged copies are generated and gitignored.
 *
 * Each merged copy lives in its own directory, `static-<fingerprint>`, named after the inputs it was built from. A finished directory is never changed, replaced or renamed, so a path handed to one loader stays readable while another loader builds a copy from newer inputs. Copies built from other inputs, and leftover temporary directories, are removed once they are more than a day old. A running dev server keeps the copy it serves from ageing past that by refreshing its modification time every hour (`keepAssetsDirFresh`).
 *
 * The layer is present only when `instance/static/` holds at least one regular file; the tracked `instance/README.md` alone does not make it present.
 *
 * `instance/` here is the overlay directory `instanceDir` resolves: the repository's `instance/` unless `OPENVAA_INSTANCE_DIR` names another.
 */
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  cpSync,
  existsSync,
  lstatSync as lstat,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  renameSync,
  rmSync,
  utimesSync
} from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { instanceDir } from './instanceDir.js';

/**
 * @typedef {object} FileEntry
 * @property {string} rel The path relative to the walked directory, with `/` separators.
 * @property {string} abs The absolute path.
 * @property {number} size The size in bytes.
 * @property {number} mtimeMs The modification time.
 */

/**
 * Resolve the assets directory SvelteKit should use.
 *
 * Returns `'static'`, SvelteKit's default, when `instance/static/` holds no regular file. Otherwise returns the absolute path of the merged dir `<frontendDir>/.instance/static-<fingerprint>`, where the fingerprint is the sha256 hex digest of the path, size and modification time of every file of both layers, so a dir's name alone proves which inputs it was built from.
 *
 * Every entry of `instance/static/` is checked before anything is written: a symbolic link, or anything that is neither a regular file nor a directory, throws an error naming its path, so no file from outside `instance/static/` can reach the public build.
 *
 * A dir that already exists for the fingerprint is reused untouched apart from its own modification time, which is refreshed so that pruning counts it as recently handed out. Otherwise the merged copy is built in a fresh temporary sibling and renamed to the fingerprint path; when a loader running at the same time (`svelte-kit sync`, vite, svelte-check) placed the dir first, that one is kept and the temporary build removed. Either way no loader ever sees a partly copied dir, and no dir a loader received is replaced. Finally, the other merged dirs and temporary leftovers in `.instance/` are removed when they are more than a day old.
 *
 * @param {{ repoRoot: string, frontendDir: string, env?: Record<string, string | undefined> }} options The repository root, the frontend workspace holding `static/`, and the environment `instanceDir` reads the overlay directory from (the process's by default).
 * @returns {string} `'static'`, or the absolute path of the merged dir.
 */
export function instanceAssetsDir({ repoRoot, frontendDir, env }) {
  const instanceStatic = join(instanceDir({ repoRoot, env }), 'static');
  const instanceFiles = existsSync(instanceStatic)
    ? walk(instanceStatic, relative(repoRoot, instanceStatic).split(sep).join('/'))
    : [];
  if (instanceFiles.length === 0) return 'static';

  const baseStatic = join(frontendDir, 'static');
  const baseFiles = walk(baseStatic, relative(repoRoot, baseStatic).split(sep).join('/'));
  const fingerprint = fingerprintOf(baseFiles, instanceFiles);

  const instanceOut = join(frontendDir, '.instance');
  const now = Date.now();
  const dest = resolve(instanceOut, `static-${fingerprint}`);
  if (existsSync(dest)) {
    const seconds = now / 1000;
    utimesSync(dest, seconds, seconds);
  } else {
    build({ baseStatic, instanceFiles, instanceOut, dest });
  }
  prune({ instanceOut, keep: dest, now });
  return dest;
}

/** How often `keepAssetsDirFresh` refreshes the modification time of the dir in use, well inside the prune age. */
export const KEEP_FRESH_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Refresh the modification time of the merged dir `dir` every `intervalMs`, so that pruning by another loader never counts a dir a running process still serves as unused.
 *
 * The timer does not keep the process alive. Does nothing unless `dir` is a merged dir, a `static-<hex>` dir inside `.instance/`.
 *
 * @param {string | undefined} dir The assets dir in use: `kit.files.assets`, or `undefined` when the default is used.
 * @param {number} [intervalMs] How often to refresh it.
 * @returns {() => void} Stops the refreshing.
 */
export function keepAssetsDirFresh(dir, intervalMs = KEEP_FRESH_INTERVAL_MS) {
  if (!dir || !MERGED_DIR.test(basename(dir)) || basename(dirname(dir)) !== '.instance') return () => {};
  const timer = setInterval(() => {
    const seconds = Date.now() / 1000;
    try {
      utimesSync(dir, seconds, seconds);
    } catch {
      // A dir that is gone or cannot be touched leaves nothing to keep; the server goes on serving what it can.
    }
  }, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}

/** The name of a merged dir. */
const MERGED_DIR = /^static-[0-9a-f]+$/;

/**
 * Collect the regular files under `dir`, refusing symbolic links and special files.
 *
 * @param {string} dir The directory to walk; it must exist.
 * @param {string} label The directory's repo-relative name, used in error messages.
 * @returns {Array<FileEntry>} The regular files, sorted by relative path.
 */
function walk(dir, label) {
  /** @type {Array<FileEntry>} */
  const files = [];
  const rootStat = lstat(dir);
  if (rootStat.isSymbolicLink())
    throw new Error(`${label} is a symbolic link; symbolic links are not allowed in ${label}`);
  if (!rootStat.isDirectory()) throw new Error(`${label} is not a directory`);

  /**
   * @param {string} abs The absolute directory path.
   * @param {string} rel Its path relative to `dir`, empty for `dir` itself.
   * @returns {void}
   */
  function visit(abs, rel) {
    for (const name of readdirSync(abs).sort()) {
      const childAbs = join(abs, name);
      const childRel = rel === '' ? name : `${rel}/${name}`;
      const stats = lstat(childAbs);
      if (stats.isSymbolicLink()) {
        throw new Error(`${label}/${childRel} is a symbolic link; symbolic links are not allowed in ${label}`);
      } else if (stats.isDirectory()) {
        visit(childAbs, childRel);
      } else if (stats.isFile()) {
        files.push({ rel: childRel, abs: childAbs, size: stats.size, mtimeMs: stats.mtimeMs });
      } else {
        throw new Error(
          `${label}/${childRel} is neither a regular file nor a directory; only those are allowed in ${label}`
        );
      }
    }
  }

  visit(dir, '');
  return files;
}

/**
 * Hash the path, size and modification time of every file of both layers.
 *
 * @param {Array<FileEntry>} baseFiles The files of the frontend's `static/`.
 * @param {Array<FileEntry>} instanceFiles The files of `instance/static/`.
 * @returns {string} A sha256 hex digest.
 */
function fingerprintOf(baseFiles, instanceFiles) {
  const hash = createHash('sha256');
  for (const [layer, files] of /** @type {const} */ ([
    ['base', baseFiles],
    ['instance', instanceFiles]
  ])) {
    for (const file of files) hash.update(`${layer}\0${file.rel}\0${file.size}\0${file.mtimeMs}\n`);
  }
  return hash.digest('hex');
}

/**
 * Build the merged copy in a temporary sibling of `dest` and rename it to `dest`.
 *
 * When another loader placed `dest` first, its dir is kept and the temporary build is removed: the fingerprint in the dir's name means it was built from the same inputs.
 *
 * @param {{ baseStatic: string, instanceFiles: Array<FileEntry>, instanceOut: string, dest: string }} options The frontend's `static/`, the files of `instance/static/`, the dir holding the merged dirs, and the merged dir's path.
 * @returns {void}
 */
function build({ baseStatic, instanceFiles, instanceOut, dest }) {
  mkdirSync(instanceOut, { recursive: true });
  const tmp = mkdtempSync(join(instanceOut, 'static.tmp-'));
  try {
    cpSync(baseStatic, tmp, { recursive: true });
    for (const file of instanceFiles) {
      const target = join(tmp, file.rel);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(file.abs, target);
    }
    try {
      renameSync(tmp, dest);
    } catch (error) {
      const code = errorCode(error);
      if (code !== 'ENOTEMPTY' && code !== 'EEXIST') throw error;
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/**
 * Remove the merged dirs other than `keep`, and leftover temporary dirs, that are more than a day old by modification time.
 *
 * A younger dir may be the one another running loader just received, so it stays. An entry another loader removes first is skipped.
 *
 * @param {{ instanceOut: string, keep: string, now: number }} options The dir holding the merged dirs, the merged dir to keep, and the current time in milliseconds.
 * @returns {void}
 */
function prune({ instanceOut, keep, now }) {
  for (const name of readdirSync(instanceOut)) {
    if (!OWNED_ENTRY.test(name)) continue;
    const path = join(instanceOut, name);
    if (path === keep) continue;
    let mtimeMs;
    try {
      mtimeMs = lstat(path).mtimeMs;
    } catch (error) {
      if (errorCode(error) === 'ENOENT') continue;
      throw error;
    }
    if (now - mtimeMs > PRUNE_AGE_MS) rmSync(path, { recursive: true, force: true });
  }
}

/** How old, by modification time, a merged dir from other inputs or a leftover temporary dir must be before it is removed. */
const PRUNE_AGE_MS = 24 * 60 * 60 * 1000;

/** The entries of `.instance/` that pruning considers: the `static-<hex>` merged dirs and the `static.tmp-*` temporary builds. */
const OWNED_ENTRY = /^static(?:-[0-9a-f]+$|\.tmp-)/;

/**
 * @param {unknown} error A thrown value.
 * @returns {string | undefined} Its Node.js error code, if any.
 */
function errorCode(error) {
  return error instanceof Error && 'code' in error ? String(error.code) : undefined;
}

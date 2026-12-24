/**
 * The one resolver of the instance overlay directory, the directory a deployment fills with its own files (`messages/`, `static/`, `admin/`). Every overlay reader the frontend's Vite configuration loads asks it, so they all read the same directory.
 */
import { existsSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { OVERLAY_DIR_VARIABLE } from './extensionContract.js';

/**
 * Resolve the overlay directory.
 *
 * It is `<repoRoot>/instance` unless the environment variable `OVERLAY_DIR_VARIABLE` (see `extensionContract.js`) names another directory, absolute or relative to the repository root.
 *
 * A named directory must lie inside the repository root: Vite's dev server answers only files under the workspace root (its default `server.fs.allow`), so the files of a directory outside it would be refused in `vite dev`.
 *
 * A named directory other than the default must not hold `staticSettings.json`. The `@openvaa/app-shared` build merges that file from the repository's own `instance/` only, so one in another overlay would be silently ignored.
 *
 * Turborepo's frontend build hashes only the repository's `instance/` and `tests/downstream-fixture/instance/`. For any other overlay directory the cache key holds only its name, not its files, so an edit inside it can be answered from the cache: build it directly (`yarn workspace @openvaa/frontend build`) or with `turbo --force`.
 *
 * @param {{ repoRoot: string, env?: Record<string, string | undefined> }} options The absolute repository root, and the environment to read the variable from (the process's by default).
 * @returns {string} The absolute overlay directory; it need not exist.
 * @throws {Error} When the named directory lies outside the repository root, or a named directory other than the default holds `staticSettings.json`.
 */
export function instanceDir({ repoRoot, env = process.env }) {
  const root = resolve(repoRoot);
  const defaultDir = join(root, DEFAULT_DIR_NAME);
  const value = env[OVERLAY_DIR_VARIABLE];
  if (value === undefined || value === '') return defaultDir;

  const dir = resolve(root, value);
  const fromRoot = relative(root, dir);
  if (fromRoot === '')
    throw new Error(
      `${OVERLAY_DIR_VARIABLE}='${value}' names the repository root itself. The overlay directory must be a directory inside the repository root.`
    );
  if (fromRoot === '..' || fromRoot.startsWith(`..${sep}`) || isAbsolute(fromRoot))
    throw new Error(
      `${OVERLAY_DIR_VARIABLE}='${value}' resolves to ${dir}, which is outside the repository (${root}). The overlay directory must lie inside the repository root.`
    );
  if (dir !== defaultDir && existsSync(join(dir, STATIC_SETTINGS_FILE)))
    throw new Error(
      `${fromRoot.split(sep).join('/')}/${STATIC_SETTINGS_FILE} would be ignored: the @openvaa/app-shared build reads ${STATIC_SETTINGS_FILE} from the repository's own ${DEFAULT_DIR_NAME}/ only. Move it there, or remove it from ${OVERLAY_DIR_VARIABLE}'s directory.`
    );
  return dir;
}

/** The overlay directory's name at the repository root, and the default overlay. */
const DEFAULT_DIR_NAME = 'instance';

/** The overlay file the `@openvaa/app-shared` build reads, from the repository's own `instance/` only. */
const STATIC_SETTINGS_FILE = 'staticSettings.json';

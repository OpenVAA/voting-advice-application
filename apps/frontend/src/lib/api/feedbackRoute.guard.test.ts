import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Standing assertion that feedback has one path, the browser's Supabase writer: there is no `/api/feedback` route and no API-route or local server feedback writer anywhere in the frontend source.
 *
 * The walk is rooted at this file's location, skips generated directories, excludes this file alone (it names the forbidden identifiers because they are its subject) and asserts that it found real source before asserting it found nothing forbidden.
 */

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SOURCE_ROOT = path.resolve(HERE, '..', '..');
const THIS_FILE = fileURLToPath(import.meta.url);
const PRUNED_DIRECTORIES = new Set(['node_modules', '.svelte-kit', 'paraglide']);
const SOURCE_EXTENSIONS = new Set(['.ts', '.svelte', '.js', '.mjs', '.cjs']);
const FORBIDDEN_IDENTIFIERS = ['ApiRouteDataFeedbackWriter', 'localServerFeedbackWriter'];

/** Far below the tree's source file count and far above what a mis-rooted walk returns. */
const NON_VACUITY_FLOOR = 1000;

/**
 * Every source file under `root`, generated directories pruned.
 * @param root - The directory to walk.
 */
function walk(root: string): Array<string> {
  const files: Array<string> = [];
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const full = path.join(root, entry.name);
    if (entry.isDirectory()) {
      if (!PRUNED_DIRECTORIES.has(entry.name)) files.push(...walk(full));
    } else if (SOURCE_EXTENSIONS.has(path.extname(entry.name)) && full !== THIS_FILE) {
      files.push(full);
    }
  }
  return files;
}

const sourceFiles = walk(SOURCE_ROOT);

describe('the feedback route stays absent', () => {
  it('scans real source', () => {
    expect(sourceFiles.length, 'the walk found too few files to measure anything').toBeGreaterThan(NON_VACUITY_FLOOR);
  });

  it('has no /api/feedback route', () => {
    expect(fs.existsSync(path.join(SOURCE_ROOT, 'routes', 'api', 'feedback'))).toBe(false);
  });

  it('has no API-route or local server feedback writer', () => {
    const offenders = sourceFiles.filter((file) => {
      const text = fs.readFileSync(file, 'utf8');
      return FORBIDDEN_IDENTIFIERS.some((identifier) => text.includes(identifier));
    });
    expect(offenders.map((file) => path.relative(SOURCE_ROOT, file))).toEqual([]);
  });
});

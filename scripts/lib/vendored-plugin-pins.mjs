/**
 * Read the npm releases the frontend vendors as inlang plugin bundles, from the records of
 * `apps/frontend/i18n-plugins/PROVENANCE.json`, as pins the npm bulk advisory query takes. Node built-ins only, no
 * build step: `scripts/assert-dependency-audit.mjs` imports it before anything is built.
 */

import { readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';

/**
 * Read one pin per bundle record.
 *
 * @param {string} provenancePath - The `PROVENANCE.json` to read.
 * @param {string} repoRoot - The directory each pin's `file` is relative to.
 * @returns {{ kind: 'pins', pins: Array<{ name: string, version: string, file: string, direct: boolean }> } | { kind: 'did-not-run', reason: string }}
 *   `file` is the bundle's path relative to `repoRoot`. `direct` is always true: the inlang SDK imports each bundle
 *   itself. A file that cannot be read or parsed, a record without a package, version or file, and a file with no
 *   record are each `did-not-run`: the frontend always vendors its plugins, so an empty read means a broken record.
 */
export function readVendoredPluginPins(provenancePath, repoRoot) {
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(provenancePath, 'utf8'));
  } catch (error) {
    return {
      kind: 'did-not-run',
      reason: `${provenancePath} could not be read (${error instanceof Error ? error.message : String(error)}).`
    };
  }

  const bundles = parsed?.bundles;
  if (!Array.isArray(bundles) || bundles.length === 0) {
    return { kind: 'did-not-run', reason: `${provenancePath} has no \`bundles\` records.` };
  }

  const pins = [];
  for (const record of bundles) {
    const { package: name, version, file } = record ?? {};
    if (![name, version, file].every((value) => typeof value === 'string' && value.length > 0)) {
      return {
        kind: 'did-not-run',
        reason: `${provenancePath} has a record without a package, version or file: ${JSON.stringify(record).slice(0, 200)}`
      };
    }
    pins.push({ name, version, file: relative(repoRoot, resolve(dirname(provenancePath), file)), direct: true });
  }
  return { kind: 'pins', pins };
}

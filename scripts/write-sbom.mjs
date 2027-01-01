#!/usr/bin/env node

/**
 * Writes a software bill of materials of the installed dependency tree, as CycloneDX 1.6 JSON.
 *
 * The list is what Yarn resolved from `yarn.lock`: every package of the npm registry with its exact
 * version, and each workspace of this repository. It holds no timestamp and no serial number, so
 * the same lockfile always gives the same file.
 *
 * Usage: node scripts/write-sbom.mjs [--out <file>]   (default: sbom.cdx.json)
 */

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** @param {Array<string>} argv */
function main(argv) {
  const outFlag = argv.indexOf('--out');
  const out = outFlag === -1 ? 'sbom.cdx.json' : argv[outFlag + 1];
  if (!out) throw new Error('--out needs a file name');
  const yarnInfo = execFileSync('yarn', ['info', '--all', '--recursive', '--json'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024
  });
  const { name, version } = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8'));
  const sbom = buildSbom(yarnInfo, { name: name ?? 'openvaa', version: version ?? '0.0.0' });
  writeFileSync(out, `${JSON.stringify(sbom, null, 2)}\n`);
  console.info(`sbom_components=${sbom.components.length}`);
  console.info(`sbom_file=${out}`);
}

/**
 * Builds the document from the lines `yarn info --all --recursive --json` printed.
 *
 * @param {string} yarnInfo
 * @param {{ name: string, version: string }} root The repository's own name and version.
 */
export function buildSbom(yarnInfo, root) {
  const seen = new Map();
  for (const line of yarnInfo.split('\n')) {
    if (!line.trim()) continue;
    const component = toComponent(JSON.parse(line));
    if (component) seen.set(component['bom-ref'], component);
  }
  const components = [...seen.values()].sort((a, b) => (a['bom-ref'] < b['bom-ref'] ? -1 : 1));
  if (components.length === 0) throw new Error('yarn listed no package: an empty list is not a bill of materials');
  return {
    bomFormat: 'CycloneDX',
    specVersion: '1.6',
    version: 1,
    metadata: { component: { type: 'application', name: root.name, version: root.version } },
    components
  };
}

/**
 * The CycloneDX component of one resolved package, or `undefined` for a workspace of the repository.
 *
 * @param {{ value: string, children?: { Version?: string } }} entry One line of `yarn info --json`.
 */
export function toComponent(entry) {
  const { name, protocol } = parseLocator(entry.value);
  if (protocol === 'workspace') return undefined;
  const version = entry.children?.Version ?? '';
  const [scope, bare] = name.startsWith('@') ? name.split('/') : [undefined, name];
  const purlName = scope ? `${encodeURIComponent(scope)}/${bare}` : bare;
  return {
    type: 'library',
    ...(scope ? { group: scope } : {}),
    name: bare,
    version,
    purl: `pkg:npm/${purlName}@${version}`,
    'bom-ref': `pkg:npm/${purlName}@${version}`
  };
}

/**
 * Reads one locator of `yarn info`, such as `@scope/name@npm:1.2.3` or `name@patch:name@npm%3A1.2.3#…`.
 *
 * @param {string} locator
 * @returns {{ name: string, protocol: string, reference: string }}
 */
export function parseLocator(locator) {
  const at = locator.indexOf('@', 1);
  const [protocol, ...rest] = decodeURIComponent(locator.slice(at + 1)).split(':');
  return { name: locator.slice(0, at), protocol, reference: rest.join(':') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));

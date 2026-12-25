#!/usr/bin/env node

/**
 * CHECK THAT THE VOTER'S PAGES LOAD NO PART OF THE ADMIN APP'S COMPONENT LIBRARY.
 *
 * The lint rule in `apps/frontend/eslint.config.mjs` keeps imports of `bits-ui` inside the Admin App's kit, but not a voter component's import of a kit component, nor a chunk the bundler shares between the two apps. This check reads the production build instead.
 *
 * A page's server node lists every file the page loads with it, imports of imports included. The files of the start script, the root layout and error page and every `(voters)` route are searched for the library's marker, and so are the Admin App's: when none of those hold it, the marker no longer finds the library, and the check fails rather than pass without looking.
 *
 * Usage, after `yarn workspace @openvaa/frontend build`:
 *   node scripts/check-voter-bundle.mjs [<app directory>]   # default: apps/frontend
 *
 * Exit codes: 0 when clean; 1 when a voter file holds the marker, or no Admin App file does; 2 when the build is absent or cannot be read.
 */

import fs from 'node:fs';
import path from 'node:path';

const SELF = 'scripts/check-voter-bundle.mjs';
/** What the library's own ids, attributes and CSS variables start with, which survives minification: `bits-`, `data-bits-` and `--bits-`. */
const MARKER = /(?<![\w-])(?:data-|--)?bits-/;

const build = path.join(process.argv[2] ?? 'apps/frontend', 'build');

function fail(code, message) {
  console.error(`${SELF}: ${message}`);
  process.exit(code);
}

/** The strings of a JSON array written after `prefix` in a source text. */
function listAfter(text, prefix) {
  const found = text.match(new RegExp(`${prefix}\\s*(\\[[^\\]]*\\])`));
  return found ? JSON.parse(found[1]) : undefined;
}

let nodes;
let startFiles;
try {
  const dir = path.join(build, 'server/nodes');
  nodes = fs
    .readdirSync(dir)
    .filter((file) => file.endsWith('.js'))
    .map((file) => {
      const text = fs.readFileSync(path.join(dir, file), 'utf8');
      return { index: Number(file.slice(0, -3)), text, files: listAfter(text, 'export const imports =') ?? [] };
    });
  startFiles = listAfter(fs.readFileSync(path.join(build, 'server/manifest.js'), 'utf8'), 'client: \\{[^}]*imports:');
} catch (error) {
  fail(2, `no readable build in ${build}: ${error.message}`);
}

// Node 0 is the root layout and node 1 the root error page, which every app loads.
const voter = nodes.filter(({ index, text }) => index <= 1 || text.includes('pages/(voters)/'));
const admin = nodes.filter(({ text }) => text.includes('pages/admin/'));
if (!startFiles?.length || voter.length <= 2 || !admin.length)
  fail(2, `the build in ${build} does not list its start files, voter pages and Admin App pages as expected`);

function holdsMarker(file) {
  return MARKER.test(fs.readFileSync(path.join(build, 'client', file), 'utf8'));
}
const voterFiles = new Set([...startFiles, ...voter.flatMap(({ files }) => files)]);
const adminFiles = new Set(admin.flatMap(({ files }) => files));

const leaked = [...voterFiles].filter(holdsMarker);
if (leaked.length)
  fail(
    1,
    `${leaked.length} of the ${voterFiles.size} files the voter's pages load hold ${MARKER}:\n${leaked.join('\n')}`
  );
if (![...adminFiles].some(holdsMarker))
  fail(1, `no Admin App file holds ${MARKER}, so this check cannot see the library. Update its marker.`);

console.info(`${SELF}: none of the ${voterFiles.size} files the voter's pages load hold ${MARKER}.`);

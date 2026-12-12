#!/usr/bin/env node
/**
 * Refuse an env file that still assigns a Supabase key variable nothing reads any more, or whose
 * SUPABASE_SECRET_KEY still holds the legacy service-role JWT.
 *
 * WHY. The Supabase key variables are named for the publishable and secret keys, and the names
 * that held the legacy keys are retired. A checkout whose root `.env` still carries a retired name
 * fails obscurely: supabase-js throws "supabaseKey is required." and dev-seed refuses a variable it
 * does not name. This guard runs first in `yarn dev`, the seed commands, `check:env-local` and the
 * E2E wrapper, and names each line to change:
 *
 *   PUBLIC_SUPABASE_ANON_KEY   → rename to PUBLIC_SUPABASE_PUBLISHABLE_KEY (the value may stay)
 *   SUPABASE_SERVICE_ROLE_KEY  → rename to SUPABASE_SECRET_KEY, set to the stack's secret key
 *   SUPABASE_ANON_KEY          → delete (the frontend and the E2E tests read PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 *                                the integration tests take SUPABASE_PUBLISHABLE_KEY from the shell)
 *
 * A SUPABASE_SECRET_KEY holding a JWT is the legacy service-role key. The Edge Functions accept it
 * only when the stack has no secret key, which a current stack always has, so `account-access`
 * drops every completion witness the E2E suite sends with it. The guard names the line and the
 * `SECRET_KEY` line of `supabase status` to copy instead.
 *
 * An assignment is a line of the form `NAME=` or `export NAME=`. A name in a comment, or inside
 * another variable's value, is not one.
 *
 * NON-DISCLOSURE. The files this guard reads hold secrets. It reports variable NAMES, paths and line
 * numbers only, never a value, a prefix, a length or a hash. `assert-edge-function-env.mjs` and
 * `assert-env-pairs-agree.mjs` hold the same rule.
 *
 * USAGE
 *   node scripts/assert-env-names-current.mjs <env-file> [<env-file> ...]
 *       Check each file. A path that does not exist passes: a checkout without a `.env` has nothing
 *       stale in it, and the tool that needs the file reports its absence itself. There is no
 *       default path.
 *
 * EXIT
 *   0 - no file handed in assigns a retired name or a JWT secret key, or none of them exists.
 *   1 - a file assigns a retired name or a JWT secret key (one line on stderr per finding, beginning
 *       with the file's path),
 *       or an existing path could not be read, which this guard cannot vouch for and so refuses.
 *   2 - usage error: no path was given.
 */

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnvAssignments } from './assert-env-pair-registry.mjs';

const SELF = 'scripts/assert-env-names-current.mjs';

const SECRET_KEY_SOURCE = 'the SECRET_KEY line of `yarn workspace @openvaa/supabase supabase status -o env`';

/** Three dot-separated base64url segments, the first a JSON header: the shape of a legacy API key. */
const JWT_RE = /^eyJ[\w-]*\.[\w-]+\.[\w-]+$/;

/** Each retired name, with what to do about it. */
export const RETIRED_NAMES = new Map([
  ['PUBLIC_SUPABASE_ANON_KEY', 'rename it to PUBLIC_SUPABASE_PUBLISHABLE_KEY (the value may stay)'],
  ['SUPABASE_SERVICE_ROLE_KEY', `rename it to SUPABASE_SECRET_KEY and set it to ${SECRET_KEY_SOURCE}`],
  [
    'SUPABASE_ANON_KEY',
    'delete it (the frontend and the E2E tests read PUBLIC_SUPABASE_PUBLISHABLE_KEY; the integration tests take SUPABASE_PUBLISHABLE_KEY from the shell)'
  ]
]);

/**
 * The retired names an env file's text assigns, each with the line of its first assignment.
 * @param {string} text - The file's contents.
 * @returns {Array<{ name: string, line: number }>} In the order the file assigns them.
 */
export function retiredAssignments(text) {
  const found = new Map();
  for (const { name, line } of parseEnvAssignments(text)) {
    if (RETIRED_NAMES.has(name) && !found.has(name)) found.set(name, line);
  }
  return [...found].map(([name, line]) => ({ name, line }));
}

/**
 * The lines of an env file's text that assign SUPABASE_SECRET_KEY a JWT.
 * @param {string} text - The file's contents.
 * @returns {Array<number>} The 1-based line of each such assignment.
 */
export function jwtSecretKeyLines(text) {
  return parseEnvAssignments(text)
    .filter(({ name, value }) => name === 'SUPABASE_SECRET_KEY' && JWT_RE.test(value))
    .map(({ line }) => line);
}

function main() {
  const files = process.argv.slice(2);
  if (files.length === 0) {
    console.error(`usage: node ${SELF} <env-file> [<env-file> ...]`);
    process.exitCode = 2;
    return;
  }

  let refused = false;
  for (const file of files) {
    if (!existsSync(file)) continue;
    let text;
    try {
      text = readFileSync(file, 'utf8');
    } catch (error) {
      // `error.code` names the errno, never contents: the file was not read.
      console.error(
        `${file}: could not be read (${error.code ?? 'unknown error'}), so ${SELF} cannot vouch for its names`
      );
      refused = true;
      continue;
    }
    for (const { name, line } of retiredAssignments(text)) {
      console.error(`${file}:${line}: ${name} is no longer read: ${RETIRED_NAMES.get(name)}`);
      refused = true;
    }
    for (const line of jwtSecretKeyLines(text)) {
      console.error(
        `${file}:${line}: SUPABASE_SECRET_KEY holds a legacy JWT, which the Edge Functions do not accept: set it to ${SECRET_KEY_SOURCE}`
      );
      refused = true;
    }
  }
  process.exitCode = refused ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();

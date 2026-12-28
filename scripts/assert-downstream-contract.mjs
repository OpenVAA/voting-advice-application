#!/usr/bin/env node

/**
 * The downstream contract guard.
 *
 * A downstream repository extends the frontend by adding files under the overlay directory and importing upstream code
 * only through the contract's two public modules. This guard holds those surfaces to their documentation: it
 * generates the description of every surface from the code and fails when it differs, line by line, from the block
 * the contract page documents. In upstream it also fails when upstream itself uses a name the contract keeps for a
 * downstream. A downstream checkout, recognised by the `.github/upstream.conf` it tracks, skips that part, so it runs
 * upstream's `yarn lint:check` unchanged; there the guard fails instead on an import of `instance/admin/` that the
 * contract does not allow.
 *
 * Usage: `node scripts/assert-downstream-contract.mjs [--print] [--root <dir>]`. `--print` prints the block the
 * contract page carries, generated from the code. `--root` names another checkout (the gate test's temporary roots).
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { contractShapeLines, renderBlock, runGuard } from './lib/downstreamContractShape.mjs';

const args = process.argv.slice(2);
const rootAt = args.indexOf('--root');
const repoRoot =
  rootAt >= 0 ? path.resolve(args[rootAt + 1]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

if (args.includes('--print')) {
  try {
    process.stdout.write(`${renderBlock(await contractShapeLines({ repoRoot }))}\n`);
  } catch (e) {
    console.error(`downstream_contract: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  }
} else {
  const { code, out } = await runGuard({ repoRoot });
  (code === 0 ? process.stdout : process.stderr).write(out.map((line) => `${line}\n`).join(''));
  process.exit(code);
}

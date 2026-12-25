/**
 * `scripts/check-voter-bundle.mjs` on small builds written to a temporary directory: it passes a build whose library is in the Admin App's files alone, and fails when a voter file holds it, when no file does and when there is no build.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const SCRIPT = path.resolve(__dirname, '../check-voter-bundle.mjs');
const LIBRARY = 'const id=(e,t)=>`bits-${e}-${t}`;';

let app: string;

beforeEach(() => {
  app = fs.mkdtempSync(path.join(os.tmpdir(), 'voter-bundle-'));
});

afterEach(() => fs.rmSync(app, { recursive: true, force: true }));

function write(file: string, text: string): void {
  const target = path.join(app, 'build', file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, text);
}

/** Write a build of one voter and one Admin App page, which share `shared.js`. */
function writeBuild({ voter = '', admin = LIBRARY, shared = '' }): void {
  function node(page: string, files: Array<string>): string {
    return `import '../entries/pages/${page}';\nexport const imports = ${JSON.stringify(files)};\n`;
  }
  write('server/manifest.js', 'export const manifest = { client: {start:"start.js",imports:["start.js"]} };');
  write('server/nodes/0.js', node('_layout.svelte.js', ['start.js']));
  write('server/nodes/1.js', node('_error.svelte.js', ['start.js']));
  write('server/nodes/2.js', node('(voters)/_page.svelte.js', ['voter.js', 'shared.js']));
  write('server/nodes/3.js', node('admin/_page.svelte.js', ['admin.js', 'shared.js']));
  for (const [file, text] of Object.entries({ start: '', voter, admin, shared })) write(`client/${file}.js`, text);
}

function run(): { status: number | null; stderr: string } {
  const { status, stderr } = spawnSync(process.execPath, [SCRIPT, app], { encoding: 'utf8' });
  return { status, stderr };
}

describe('check-voter-bundle', () => {
  it("passes when only the Admin App's files hold the library", () => {
    writeBuild({});
    expect(run().status).toBe(0);
  });

  it.each([
    ['a file of the voter page', { voter: LIBRARY }, 'voter.js'],
    ['a file both apps load', { shared: LIBRARY }, 'shared.js']
  ])('fails when %s holds the library, and names it', (_, files, name) => {
    writeBuild(files);
    const { status, stderr } = run();
    expect(status).toBe(1);
    expect(stderr).toContain(name);
  });

  it.each(['var(--bits-floating-anchor-width)', '"data-bits-day"'])('sees the library in %s', (text) => {
    writeBuild({ voter: text });
    expect(run().status).toBe(1);
  });

  it("takes no other word that ends in 'bits' for the library", () => {
    writeBuild({ voter: 'orbits-1 two-bits-3' });
    expect(run().status).toBe(0);
  });

  it('fails when no file holds the marker', () => {
    writeBuild({ admin: '' });
    expect(run()).toEqual({ status: 1, stderr: expect.stringContaining('cannot see the library') });
  });

  it('exits 2 without a build', () => {
    expect(run().status).toBe(2);
  });
});

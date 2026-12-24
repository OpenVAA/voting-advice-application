/**
 * The stack slot of a checkout: `scripts/lib/stack-slot.sh` and the `scripts/stack-slot.sh` command around it.
 *
 * Each case copies both scripts into a temporary tree, because the library finds the slot file from its own location, so no case
 * reads or writes the slot of the checkout running the suite.
 */

import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const CONFIG_TOML = readFileSync(resolve(REPO_ROOT, 'apps/supabase/supabase/config.toml'), 'utf8');

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'stack-slot-'));
  mkdirSync(join(root, 'scripts/lib'), { recursive: true });
  copyFileSync(resolve(REPO_ROOT, 'scripts/lib/stack-slot.sh'), join(root, 'scripts/lib/stack-slot.sh'));
  copyFileSync(resolve(REPO_ROOT, 'scripts/stack-slot.sh'), join(root, 'scripts/stack-slot.sh'));
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

/** The `scripts` of a package.json, by its path from the repository root. */
function scripts(path: string): Record<string, string> {
  return JSON.parse(readFileSync(resolve(REPO_ROOT, path), 'utf8')).scripts;
}

/** Runs `scripts/stack-slot.sh` of the temporary tree with a clean slot environment. */
function run(...args: Array<string>) {
  const env = { ...process.env };
  for (const name of Object.keys(env))
    if (/^(OPENVAA_STACK_SLOT|SUPABASE_|PUBLIC_SUPABASE_URL$|MAILPIT_URL$|DATABASE_URL$)/.test(name)) delete env[name];
  return spawnSync('bash', [join(root, 'scripts/stack-slot.sh'), ...args], { encoding: 'utf8', env });
}

/** The KEY=value lines `show` prints, as an object. */
function shown(): Record<string, string> {
  const result = run('show');
  expect(result.status).toBe(0);
  return Object.fromEntries(
    result.stdout
      .trim()
      .split('\n')
      .map((line) => line.split(/=(.*)/s).slice(0, 2))
  );
}

describe('stack slot', () => {
  it('exports nothing without a slot, so the checkout keeps the shared stack', () => {
    const result = run(
      'exec',
      'bash',
      '-c',
      'echo "[${SUPABASE_PROJECT_ID-}][${SUPABASE_API_PORT-}][${OPENVAA_STACK_SLOT-}]"'
    );
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe('[][][]');
    expect(run('show').stdout).toMatch(/no slot/);
  });

  it('moves the project id and every port by the slot, and points every address at the moved ports', () => {
    expect(run('set', '2').status).toBe(0);
    expect(readFileSync(join(root, '.stack-slot'), 'utf8').trim()).toBe('2');
    expect(shown()).toEqual({
      OPENVAA_STACK_SLOT: '2',
      SUPABASE_PROJECT_ID: 'openvaa-local-s2',
      SUPABASE_DB_SHADOW_PORT: '54520',
      SUPABASE_API_PORT: '54521',
      SUPABASE_DB_PORT: '54522',
      SUPABASE_STUDIO_PORT: '54523',
      SUPABASE_LOCAL_SMTP_PORT: '54524',
      SUPABASE_LOCAL_SMTP_SMTP_PORT: '54525',
      SUPABASE_LOCAL_SMTP_POP3_PORT: '54526',
      SUPABASE_ANALYTICS_PORT: '54527',
      SUPABASE_EDGE_RUNTIME_INSPECTOR_PORT: '54528',
      SUPABASE_DB_POOLER_PORT: '54529',
      SUPABASE_URL: 'http://127.0.0.1:54521',
      PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54521',
      MAILPIT_URL: 'http://127.0.0.1:54524',
      DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:54522/postgres'
    });
  });

  it.each([['set'], ['show']])(
    '%s prints both lines for the functions’ env file on stderr, at the slot’s ports',
    (command) => {
      run('set', '2');
      const lines = run(...(command === 'set' ? ['set', '2'] : [command])).stderr.split('\n');
      expect(lines).toContain('SITE_URL=http://localhost:5193');
      expect(lines).toContain('ASSETS_URL=http://127.0.0.1:54521');
    }
  );

  it('exports the slot into the command it runs, and moves the E2E ports by 10 per slot', () => {
    run('set', '3');
    const result = run(
      'exec',
      'bash',
      '-c',
      `. "${join(root, 'scripts/lib/stack-slot.sh')}"; echo "$SUPABASE_PROJECT_ID $SUPABASE_API_PORT $(stack_slot_port 5273) $(stack_slot_port 9443)"`
    );
    expect(result.stdout.trim()).toBe('openvaa-local-s3 54621 5303 9473');
  });

  it('moves each default port that config.toml sets, and only those, so no slot shares a port with the shared stack', () => {
    const configured = [...CONFIG_TOML.matchAll(/^\s*(?:port|shadow_port|smtp_port|pop3_port)\s*=\s*(\d+)/gm)].map(
      (m) => Number(m[1])
    );
    run('set', '1');
    const slotPorts = Object.entries(shown())
      .filter(([name]) => name.endsWith('_PORT'))
      .map(([, value]) => Number(value));
    for (const port of configured) expect(slotPorts).toContain(port + 100);
    for (const port of slotPorts) expect(configured).not.toContain(port);
  });

  it("admits every slot's dev-server confirm page, so a slotted checkout's mailed links are issued", () => {
    const redirectLine = CONFIG_TOML.match(/^additional_redirect_urls\s*=.*$/m)?.[0] ?? '';
    // One shell reads every slot, because a process per slot can outlast the test's time limit on a busy host.
    const result = spawnSync(
      'bash',
      [
        '-c',
        '. "$0/scripts/lib/stack-slot.sh"; for slot in {1..9}; do echo "$slot" > "$STACK_SLOT_FILE"; stack_slot_port 5173; done',
        root
      ],
      { encoding: 'utf8' }
    );
    expect(result.status).toBe(0);
    const slotPorts = result.stdout.trim().split('\n').map(Number);
    expect(slotPorts).toHaveLength(9);
    for (const port of slotPorts) {
      expect(redirectLine).toContain(`"http://localhost:${port}/auth/confirm"`);
      expect(redirectLine).toContain(`"http://localhost:${port}/*/auth/confirm"`);
    }
    const devServerPorts = [5173, ...slotPorts];
    const listedPorts = [...redirectLine.matchAll(/http:\/\/localhost:(\d+)\//g)].map((m) => Number(m[1]));
    for (const port of listedPorts) expect(devServerPorts).toContain(port);
  });

  it('refuses a malformed slot file instead of falling back to the shared stack', () => {
    writeFileSync(join(root, '.stack-slot'), '10\n');
    const result = run('exec', 'true');
    expect(result.status).toBe(4);
    expect(result.stderr).toMatch(/one number from 1 to 9/);
  });

  it('refuses a slot outside 1 to 9 and clears a slot', () => {
    expect(run('set', '0').status).toBe(2);
    run('set', '4');
    expect(run('clear').status).toBe(0);
    expect(run('show').stdout).toMatch(/no slot/);
  });

  it('unsets every Supabase CLI override of the slot, so a CLI run after it reads only its config.toml', () => {
    run('set', '5');
    const names = Object.keys(shown()).filter((name) => /^SUPABASE_(PROJECT_ID|\w+_PORT)$/.test(name));
    expect(names).toHaveLength(11);
    const result = run(
      'exec',
      'bash',
      '-c',
      `. "${join(root, 'scripts/lib/stack-slot.sh')}"; stack_slot_unset; env | grep -E '^(${names.join('|')})=' || true`
    );
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe('');
  });

  it('keeps every wrapped package script behind the slot runner', () => {
    const supabase = scripts('apps/supabase/package.json');
    for (const name of ['start', 'stop', 'reset', 'diff', 'status', 'lint:sql', 'lint:schema', 'test:db'])
      expect(supabase[name]).toMatch(/^\.\.\/\.\.\/scripts\/stack-slot\.sh exec /);
    expect(scripts('packages/supabase-types/package.json').generate).toMatch(
      /^\.\.\/\.\.\/scripts\/stack-slot\.sh exec supabase /
    );
    expect(scripts('apps/frontend/package.json').dev).toMatch(/^\.\.\/\.\.\/scripts\/stack-slot\.sh exec vite dev$/);
    const devSeed = scripts('packages/dev-seed/package.json');
    for (const name of ['seed', 'seed:teardown'])
      expect(devSeed[name]).toMatch(/^\.\.\/\.\.\/scripts\/stack-slot\.sh exec tsx /);
    expect(devSeed['test:unit']).toMatch(/^\.\.\/\.\.\/scripts\/stack-slot\.sh exec vitest run$/);
    const rootScripts = scripts('package.json');
    for (const name of ['test:unit', 'test:unit:tests', 'test:unit:watch', 'test:e2e', 'test:e2e:probes'])
      expect(rootScripts[name]).toContain('scripts/stack-slot.sh exec ');
    expect(execFileSync('git', ['check-ignore', '.stack-slot'], { cwd: REPO_ROOT, encoding: 'utf8' }).trim()).toBe(
      '.stack-slot'
    );
  });
});

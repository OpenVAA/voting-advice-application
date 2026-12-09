/**
 * Every CI job that starts a local Supabase stack first moves the runner's ephemeral port range off the stack's host ports.
 *
 * The stack binds fixed host ports (`apps/supabase/supabase/config.toml`, 54320 to 54329), the schema-equivalence check starts two
 * isolated instances on 55400 to 55409 and 55500 to 55509, the bootstrap check one on 55600 to 55609, and the contestant-access check one on
 * 55700 to 55709. All of them lie inside Linux's
 * default ephemeral range, 32768 to 60999, from which the kernel draws the local port of every outbound socket. An image pull or a
 * download earlier in the job can therefore hold one of them when the stack binds it, and `supabase start` fails with "address already
 * in use". Each such job runs `sudo sysctl -w net.ipv4.ip_local_port_range="<low> <high>"` before its first stack start, with a range
 * that contains none of those ports.
 */

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
/** `scripts/tests` → repo root. */
const REPO_ROOT = resolve(HERE, '../..');

const WORKFLOW_LINES = readFileSync(resolve(REPO_ROOT, '.github/workflows/main.yaml'), 'utf8')
  .split('\n')
  .filter((line) => !/^\s*#/.test(line));

/** The commands that bind the stack's or the isolated instances' host ports. */
const STACK_STARTS = [
  'supabase start',
  'yarn check:schema-equivalence',
  'bash infra/scripts/check-bootstrap.sh',
  'bash infra/scripts/check-contestant-access.sh'
];

const RANGE_STEP = /^(-\s+)?run:\s*sudo sysctl -w net\.ipv4\.ip_local_port_range="(\d+) (\d+)"$/;

/** Every top-level job of the workflow, with its lines down to the next job key. */
function jobs(): Array<{ name: string; lines: Array<string> }> {
  const start = WORKFLOW_LINES.indexOf('jobs:');
  const found: Array<{ name: string; lines: Array<string> }> = [];
  for (let i = start + 1; i < WORKFLOW_LINES.length; i++) {
    const key = /^ {2}([a-z0-9-]+):$/.exec(WORKFLOW_LINES[i]);
    if (!key) continue;
    const after = WORKFLOW_LINES.slice(i + 1);
    const next = after.findIndex((line) => /^ {2}\S/.test(line));
    found.push({ name: key[1], lines: (next === -1 ? after : after.slice(0, next)).map((line) => line.trim()) });
  }
  return found;
}

/** The host ports the stack binds: every `port` and `*_port` key of config.toml above 10000. */
function stackPorts(): Array<number> {
  const config = readFileSync(resolve(REPO_ROOT, 'apps/supabase/supabase/config.toml'), 'utf8');
  return [...config.matchAll(/^\s*(?:[a-z_]+_)?port\s*=\s*(\d+)\s*$/gm)]
    .map((match) => Number(match[1]))
    .filter((port) => port > 10000);
}

/** The scripts that start isolated instances, each declaring a `PORT_BASE_<NAME>=<port>` line per instance. */
const ISOLATED_INSTANCE_SCRIPTS = [
  'apps/supabase/scripts/check-schema-equivalence.sh',
  'infra/scripts/check-bootstrap.sh',
  'infra/scripts/check-contestant-access.sh'
];

/** The ports of the isolated instances the schema-equivalence, bootstrap and contestant-access checks start: ten from each port base. */
function isolatedInstancePorts(): Array<number> {
  const bases = ISOLATED_INSTANCE_SCRIPTS.flatMap((path) =>
    [...readFileSync(resolve(REPO_ROOT, path), 'utf8').matchAll(/^PORT_BASE_[A-Z_]+=(\d+)$/gm)].map((match) =>
      Number(match[1])
    )
  );
  return bases.flatMap((base) => Array.from({ length: 10 }, (_, offset) => base + offset));
}

const STACK_JOBS = jobs().filter(({ lines }) =>
  lines.some((line) => STACK_STARTS.some((command) => line.endsWith(`run: ${command}`)))
);

describe('CI keeps outbound sockets off the local stack ports', () => {
  it('finds the jobs that start a stack, and reads the ports from their sources', () => {
    expect(STACK_JOBS.map(({ name }) => name)).toEqual(
      expect.arrayContaining([
        'supabase-tests',
        'sql-lint',
        'dev-seed-integration',
        'supabase-types-drift',
        'e2e-tests',
        'e2e-visual'
      ])
    );
    expect(stackPorts()).toEqual(expect.arrayContaining([54320, 54321, 54322, 54323, 54324, 54325, 54327, 54329]));
    expect(isolatedInstancePorts()).toHaveLength(40);
    expect(isolatedInstancePorts()).toEqual(expect.arrayContaining([55400, 55509, 55600, 55609, 55700, 55709]));
    const sqlLint = STACK_JOBS.find(({ name }) => name === 'sql-lint');
    expect(sqlLint?.lines).toContain('run: bash infra/scripts/check-bootstrap.sh');
  });

  it.each(STACK_JOBS.map(({ name, lines }) => ({ name, lines })))(
    '$name narrows the ephemeral range before its first stack start, to a range holding none of those ports',
    ({ lines }) => {
      const firstStart = lines.findIndex((line) => STACK_STARTS.some((command) => line.endsWith(`run: ${command}`)));
      const rangeLine = lines.findIndex((line) => RANGE_STEP.test(line));
      expect(rangeLine).toBeGreaterThan(-1);
      expect(rangeLine).toBeLessThan(firstStart);

      const [, , low, high] = RANGE_STEP.exec(lines[rangeLine]) ?? [];
      const inRange = [...stackPorts(), ...isolatedInstancePorts()].filter(
        (port) => port >= Number(low) && port <= Number(high)
      );
      expect(inRange).toEqual([]);
    }
  );
});

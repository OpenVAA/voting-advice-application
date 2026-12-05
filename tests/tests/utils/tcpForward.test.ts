import { spawn } from 'child_process';
import crypto from 'crypto';
import { createServer as createHttpServer, request as httpRequest } from 'http';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';
import { afterEach, describe, expect, it } from 'vitest';
import type { ChildProcess } from 'child_process';
import type { Server } from 'http';

/**
 * Regression tests for `tests/scripts/tcp-forward.mjs`'s upstream-dial contract.
 *
 * ## The defect these guard
 *
 * The relay used to dial the upstream ONCE, with no deadline, and pipe the downstream into it immediately. On this arm64 macOS host the emulated `linux/amd64` container's egress to `host.docker.internal` intermittently drops the TCP SYN, so that single dial sat through Linux's exponential SYN-retransmission backoff — measured at 35.6–36.1 s and 68.0–68.4 s, on 0.82 % of connections. Every HTTP request that needed a fresh connection at that moment stalled for the whole backoff, and when one landed on an asset the app under test was blocked on (a SvelteKit route-node module, or the hydration entry `app.js`) the E2E run failed far away from the cause.
 *
 * The fix gives each dial a deadline and re-dials on expiry, bounded by an attempt count.
 *
 * ## Oracle
 *
 * DERIVED, not implicit — every assertion below is against the relay's stated contract (documented in the module header), not merely against "it did not crash":
 *   - bytes crossing the relay are delivered EXACTLY, which is the non-regression guard on the restructure that stopped piping before `connect`;
 *   - a dial that cannot connect is retried and RECOVERS when the upstream becomes reachable — the old code destroyed the downstream on the first failure;
 *   - the retry ladder is BOUNDED, so an unreachable upstream fails in `attempts x timeout`, not in Linux's multi-minute backoff.
 *
 * These run against a real relay process and real loopback sockets rather than mocks: the defect lived in socket lifecycle ordering, which a mock would have to reimplement to express.
 *
 * They live in `tests/utils/` because that is the repo's wired-up vitest location — see the note at the top of `preflight.test.ts`. Run with:
 *
 *   yarn vitest run --config tests/vitest.config.ts
 */

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const FORWARDER = path.join(REPO_ROOT, 'tests', 'scripts', 'tcp-forward.mjs');

/**
 * Short per-dial deadline so the bounded-give-up case finishes in well under a second.
 * The production defaults (1 000 ms x 6) are reasoned about in the module header; what is under test here is the BEHAVIOUR, which must hold for any setting.
 */
const TEST_CONNECT_TIMEOUT_MS = 200;
const TEST_CONNECT_ATTEMPTS = 3;

/**
 * The helper `startBlackhole` spawns: a loopback listener whose accept queue it has filled itself, so the kernel drops every further SYN to it unanswered. A dial to it cannot connect and is not refused, which is precisely the dropped-SYN shape this fix exists for, without having to induce packet loss — and without depending on how the host routes a non-loopback address, since an egress firewall that answers with a reset would turn a remote "unreachable" address into an instant refusal.
 */
const BLACKHOLE_LISTENER = path.join(path.dirname(fileURLToPath(import.meta.url)), 'blackholeListener.py');

const started: Array<ChildProcess> = [];
const servers: Array<Server | net.Server> = [];

afterEach(async () => {
  for (const child of started.splice(0)) child.kill('SIGKILL');
  for (const server of servers.splice(0)) await new Promise((resolve) => server.close(() => resolve(null)));
});

/**
 * Ports `freePort` draws from: above the registered services most hosts run, and below every kernel's ephemeral range (Linux 32768-60999, macOS and the BSDs 49152-65535), so no other process's `listen(0)` or outgoing connection can be handed the same port between the draw and the bind that follows it.
 */
const FREE_PORT_FIRST = 20_000;
const FREE_PORT_LAST = 32_767;

/** Whether `port` can be listened on at `host`, `undefined` meaning the relay's own dual-stack wildcard. */
async function canListen(port: number, host?: string): Promise<boolean> {
  const probe = net.createServer();
  const listening = await new Promise<boolean>((resolve) => {
    probe.once('error', () => resolve(false));
    probe.listen(port, host, () => resolve(true));
  });
  if (listening) await new Promise((resolve) => probe.close(() => resolve(null)));
  return listening;
}

/** Every port `freePort` has returned. A caller draws all its ports before binding any, so a port is handed out once only, or two of its listeners could be given the same one. */
const issuedPorts = new Set<number>();

/**
 * A loopback port no listener holds, on 127.0.0.1 or on the dual-stack wildcard the relay binds, and that `freePort` has not returned before. Both addresses are checked: on macOS a listener on 127.0.0.1 does not stop the relay from binding the wildcard, and would then take every connection to 127.0.0.1 from it.
 */
async function freePort(): Promise<number> {
  for (;;) {
    const port = FREE_PORT_FIRST + crypto.randomInt(FREE_PORT_LAST - FREE_PORT_FIRST + 1);
    if (issuedPorts.has(port)) continue;
    if ((await canListen(port, '127.0.0.1')) && (await canListen(port))) {
      issuedPorts.add(port);
      return port;
    }
  }
}

/** An echo server that returns the exact request body it was sent. */
async function startEchoUpstream(port: number): Promise<Server> {
  const server = createHttpServer((req, res) => {
    const chunks: Array<Buffer> = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
      res.end(body);
    });
  });
  await new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(null)));
  servers.push(server);
  return server;
}

/** Start a loopback port that drops every SYN, resolving its port once the helper has seen a dial to it hang. */
async function startBlackhole(): Promise<number> {
  const child = spawn('python3', [BLACKHOLE_LISTENER]);
  started.push(child);
  let output = '';
  child.stderr?.on('data', (d) => (output += String(d)));
  return new Promise<number>((resolve, reject) => {
    const deadline = setTimeout(
      () => reject(new Error(`blackhole listener never reported READY; output:\n${output}`)),
      10_000
    );
    child.on('error', (err) => {
      clearTimeout(deadline);
      reject(err);
    });
    child.on('exit', (code) => {
      clearTimeout(deadline);
      reject(new Error(`blackhole listener exited with ${code}; output:\n${output}`));
    });
    child.stdout?.on('data', (d) => {
      output += String(d);
      const ready = output.match(/READY (\d+)/);
      if (ready) {
        clearTimeout(deadline);
        resolve(Number(ready[1]));
      }
    });
  });
}

/** Spawn the relay and resolve once it reports ALL READY. Collects its output for assertions. */
async function startRelay(routes: Array<string>): Promise<{ output: () => string; child: ChildProcess }> {
  const child = spawn('node', [FORWARDER, ...routes], {
    env: {
      ...process.env,
      TCP_FORWARD_CONNECT_TIMEOUT_MS: String(TEST_CONNECT_TIMEOUT_MS),
      TCP_FORWARD_CONNECT_ATTEMPTS: String(TEST_CONNECT_ATTEMPTS)
    }
  });
  started.push(child);
  let output = '';
  child.stdout?.on('data', (d) => (output += String(d)));
  child.stderr?.on('data', (d) => (output += String(d)));
  await new Promise<void>((resolve, reject) => {
    const deadline = setTimeout(() => reject(new Error(`relay never reported ALL READY; output:\n${output}`)), 10_000);
    const poll = setInterval(() => {
      if (output.includes('ALL READY')) {
        clearInterval(poll);
        clearTimeout(deadline);
        resolve();
      }
    }, 25);
  });
  return { output: () => output, child };
}

/**
 * Resolve the first match of `pattern` in the relay's output, waiting for it: the relay's log reaches the test over a pipe, independently of the socket events the test observes, so a line written before a socket event can arrive after it.
 */
async function waitForOutput(output: () => string, pattern: RegExp, timeoutMs = 5_000): Promise<RegExpMatchArray> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const match = output().match(pattern);
    if (match) return match;
    if (Date.now() > deadline) throw new Error(`no ${pattern} in relay output:\n${output()}`);
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

/** POST `body` through the relay on `port`, resolving the echoed bytes. */
function postThroughRelay(port: number, body: Buffer, timeoutMs = 15_000): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const req = httpRequest(
      {
        host: '127.0.0.1',
        port,
        method: 'POST',
        path: '/echo',
        agent: false,
        headers: { Connection: 'close', 'Content-Length': body.length }
      },
      (res) => {
        const chunks: Array<Buffer> = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => resolve(Buffer.concat(chunks)));
      }
    );
    req.on('error', reject);
    req.setTimeout(timeoutMs, () => req.destroy(new Error('client timeout')));
    req.end(body);
  });
}

const sha = (b: Buffer): string => crypto.createHash('sha256').update(b).digest('hex');

describe('tcp-forward.mjs — upstream dial contract (answer-surface-wait-timeout regression)', () => {
  // Boundary neighbours around the payload-size equivalence class the "pipe only after connect" restructure could have broken: the empty body, the single byte, and a payload large enough to span many TCP segments and exercise stream backpressure.
  it.each([
    { label: 'empty body (0 bytes)', size: 0 },
    { label: 'single byte', size: 1 },
    { label: 'one segment boundary', size: 1460 },
    { label: 'multi-segment payload', size: 1_000_000 }
  ])('relays $label byte-for-byte', async ({ size }) => {
    const upstreamPort = await freePort();
    const relayPort = await freePort();
    await startEchoUpstream(upstreamPort);
    await startRelay([`${relayPort}:127.0.0.1:${upstreamPort}`]);

    const body = crypto.randomBytes(size);
    const echoed = await postThroughRelay(relayPort, body);

    expect(echoed).toHaveLength(size);
    expect(sha(echoed)).toBe(sha(body));
  });

  it('re-dials and RECOVERS when the upstream is not yet accepting', async () => {
    // The old relay destroyed the downstream on the first upstream failure, so this request could never succeed. The upstream starts listening only AFTER the first dial has already failed, which is exactly the "the connection is retryable, the request is not lost" property the fix adds.
    const upstreamPort = await freePort();
    const relayPort = await freePort();
    const relay = await startRelay([`${relayPort}:127.0.0.1:${upstreamPort}`]);

    const body = Buffer.from('recovered');
    const inFlight = postThroughRelay(relayPort, body);
    await new Promise((resolve) => setTimeout(resolve, TEST_CONNECT_TIMEOUT_MS + 50));
    await startEchoUpstream(upstreamPort);

    expect(sha(await inFlight)).toBe(sha(body));
    // The recovery must have gone through the retry path, not through a lucky first dial.
    expect(relay.output()).toMatch(/re-dialling|dial \d+\/\d+/);
  });

  // Two upstream shapes, because a host decides which one a loopback black hole produces: a dial that hangs until its deadline (dropped SYN), or a dial that fails at once (refused). The relay must give up after the full ladder in both.
  it.each([
    { label: 'an unreachable', startUpstream: startBlackhole },
    { label: 'a refusing', startUpstream: freePort }
  ])('gives up on $label upstream in BOUNDED time rather than hanging', async ({ startUpstream }) => {
    // Without the deadline a dropped-SYN dial sits in Linux SYN backoff for minutes — the defect.
    // With it, the ladder is attempts x timeout and then the downstream is destroyed.
    const upstreamPort = await startUpstream();
    const relayPort = await freePort();
    const relay = await startRelay([`${relayPort}:127.0.0.1:${upstreamPort}`]);

    const startedAt = Date.now();
    await expect(postThroughRelay(relayPort, Buffer.from('x'), 30_000)).rejects.toThrow();
    const elapsed = Date.now() - startedAt;

    // The relay ran the whole ladder: every dial but the last re-dialled, and the last one gave up.
    const giveUp = await waitForOutput(relay.output, /upstream connect to \S+ failed \((.*?)\) while relaying/);
    expect(relay.output().match(/-- re-dialling\./g) ?? [], relay.output()).toHaveLength(TEST_CONNECT_ATTEMPTS - 1);

    // Each re-dial starts no sooner than the end of its predecessor's window, so the ladder lasts at least (attempts - 1) windows; the last dial adds a full window only when it expired on its deadline rather than failing at once.
    const lastDialExpired = giveUp[1].startsWith('no connection after');
    const floor = (lastDialExpired ? TEST_CONNECT_ATTEMPTS : TEST_CONNECT_ATTEMPTS - 1) * TEST_CONNECT_TIMEOUT_MS;
    expect(elapsed).toBeGreaterThanOrEqual(floor - 50);
    // Bounded by the ladder, not by SYN backoff, whose sums run from 3 s to 36 s and beyond. The 2 s over attempts x timeout is slack for scheduling: on a host saturated well past its core count the ladder overruns its windows by tens of milliseconds.
    expect(elapsed).toBeLessThan(TEST_CONNECT_ATTEMPTS * TEST_CONNECT_TIMEOUT_MS + 2_000);
  });

  it('reports dial statistics on shutdown so a run log carries the evidence', async () => {
    const blackholePort = await startBlackhole();
    const relayPort = await freePort();
    const relay = await startRelay([`${relayPort}:127.0.0.1:${blackholePort}`]);
    await postThroughRelay(relayPort, Buffer.from('x'), 30_000).catch(() => null);

    relay.child.kill('SIGTERM');
    await new Promise((resolve) => setTimeout(resolve, 400));

    const summary = relay.output().match(/connections=(\d+) re-dialled=(\d+) gave-up=(\d+)/);
    expect(summary, `no statistics line in relay output:\n${relay.output()}`).not.toBeNull();
    expect(Number(summary?.[1])).toBeGreaterThanOrEqual(1);
    // One connection, TEST_CONNECT_ATTEMPTS dials: the last one gives up rather than re-dialling.
    expect(Number(summary?.[2])).toBe(TEST_CONNECT_ATTEMPTS - 1);
    expect(Number(summary?.[3])).toBe(1);
  });
});

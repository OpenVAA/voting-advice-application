/**
 * The load check, without Docker and without traffic: the wrapper's refusals through its own self-test, the figure on synthetic summaries of the shape k6 2.4.0 writes, the journey and step rules, the k6 script read as text, and the journey extractor on synthetic trace lines.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { PAGE_P95_MS, RELAY_P95_MS, STEP_ERROR_RATE } from './load-check/figure.mjs';
import { journeyProblem, parseSteps, REFUSED_PATHS } from './load-check/journey.js';
import { EventSchema, isSensitiveEvent } from '../../apps/frontend/src/lib/analytics/events.schema';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '../..');
const WRAPPER = join(HERE, 'load-check.sh');
const FIGURE = join(HERE, 'load-check', 'figure.mjs');
const K6_SCRIPT = join(HERE, 'load-check', 'voter-journey.js');
const EXTRACTOR = join(HERE, 'load-check', 'journey-from-trace.mjs');

const STRIPPED_ENV = {
  PATH: process.env.PATH ?? '',
  HOME: process.env.HOME ?? '',
  TMPDIR: process.env.TMPDIR ?? '/tmp'
};

type Run = { status: number | null; stdout: string; stderr: string };

function run(command: string, args: Array<string>, input?: string): Run {
  const result = spawnSync(command, args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    env: STRIPPED_ENV,
    input,
    timeout: 60_000
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

/** Base URLs that are neither a strict https origin nor the local form, each refused even when `--confirm-target` repeats it. */
const MALFORMED_BASE_URLS = [
  'http://example.org',
  'http://localhost',
  'http://10.0.0.1:5274',
  'http://staging.openvaa.org',
  'http://127.0.0.1:5275',
  'https://',
  'https://deploy.example.org/questions',
  'https://deploy.example.org?x=1',
  'https://deploy.example.org#x',
  'https://user@deploy.example.org',
  'https://Deploy.example.org',
  'https://deploy.example.org.',
  'https://-deploy.example.org',
  'https://[::1]:5274',
  'https://deploy.example.org:0',
  'https://deploy.example.org:443',
  'https://deploy.example.org:65536',
  'https://deploy.example.org//',
  ' https://deploy.example.org',
  'https://deploy.example.org\n',
  'https://deploy.example.org\t'
];

const scratch = mkdtempSync(join(tmpdir(), 'openvaa-load-check-vitest-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

/** A trend sub-metric as k6 2.4.0 writes it in the summary. */
function trend(p95: number): Record<string, unknown> {
  return { type: 'trend', contains: 'time', values: { avg: p95 / 2, min: 1, med: p95 / 2, max: p95, 'p(95)': p95 } };
}

/** A rate sub-metric as k6 2.4.0 writes it: `passes` counts the failed requests. */
function rate(failed: number, total: number): Record<string, unknown> {
  return { type: 'rate', contains: 'default', values: { passes: failed, fails: total - failed, rate: failed / total } };
}

/** A counter sub-metric as k6 2.4.0 writes it. */
function counter(count: number): Record<string, unknown> {
  return { type: 'counter', contains: 'default', values: { count, rate: count / 300 } };
}

function summary(
  steps: Array<{ rate: number; page: number; relay: number; failed: number; dropped?: number }>
): string {
  const metrics: Record<string, unknown> = {};
  steps.forEach((step, index) => {
    const i = index + 1;
    metrics[`http_req_duration{kind:page,step:${i}}`] = trend(step.page);
    metrics[`http_req_duration{kind:relay,step:${i}}`] = trend(step.relay);
    metrics[`http_req_failed{step:${i}}`] = rate(step.failed, 1000);
    if (step.dropped !== undefined) metrics[`dropped_iterations{scenario:step_${i}}`] = counter(step.dropped);
  });
  return JSON.stringify({
    options: {},
    state: {},
    root_group: {},
    metrics,
    load_check: { steps: steps.map((step) => step.rate), step_seconds: 300 }
  });
}

function figure(name: string, content: string): Run {
  const file = join(scratch, `${name}.json`);
  writeFileSync(file, content);
  return run('node', [FIGURE, file]);
}

describe('load-check.sh', () => {
  it('refuses every unsafe target, step, journey and output with exit 2, before Docker', () => {
    const { status, stdout } = run('bash', [WRAPPER, '--self-test']);
    const cases = stdout.split('\n').filter((line) => /^self_test \S+ (PASS|FAIL)$/.test(line));
    expect(cases.filter((line) => line.endsWith(' FAIL'))).toEqual([]);
    for (const name of [
      'https-origin-without-confirm-target-is-refused',
      'confirm-target-that-differs-is-refused',
      'step-above-max-rate-is-refused',
      'steps-that-fall-are-refused',
      'repeated-step-is-refused',
      'foreign-host-in-journey-is-refused',
      'existing-out-is-refused',
      'non-https-base-url-is-refused',
      'base-url-with-path-is-refused',
      'asset-off-base-host-is-refused',
      'unknown-kind-is-refused',
      'auth-path-in-journey-is-refused',
      'function-path-in-journey-is-refused',
      'data-request-without-key-is-refused',
      'retired-key-name-only-is-refused',
      'secret-key-is-refused',
      'service-role-jwt-is-refused',
      'unreadable-jwt-is-refused',
      'valid-run-names-key-without-value',
      'valid-run-uses-pinned-image',
      'valid-run-keeps-key-off-command-line-and-output',
      'https-origin-with-confirm-target-runs',
      'https-origin-reaches-k6-without-trailing-slash'
    ]) {
      expect(cases).toContain(`self_test ${name} PASS`);
    }
    expect(stdout).toMatch(/^self_test summary cases=\d+ failed=0$/m);
    expect(status).toBe(0);
  }, 60_000);

  it('exits 2 on an unknown flag', () => {
    expect(run('bash', [WRAPPER, '--bogus']).status).toBe(2);
  });

  it.each(['https://staging.openvaa.org', 'https://deploy.example.org'])(
    'exits 2 on an https run without --confirm-target: %s',
    (base) => {
      const result = run('bash', [
        WRAPPER,
        '--base-url',
        base,
        '--journey',
        join(HERE, 'load-check', 'local-journey.json'),
        '--steps',
        '1',
        '--max-rate',
        '5',
        '--out',
        join(scratch, 'never-created')
      ]);
      expect(result.status).toBe(2);
      expect(result.stderr).toContain('needs --confirm-target');
    }
  );

  it.each(MALFORMED_BASE_URLS)('exits 2 naming the accepted shape for a confirmed base URL %j', (base) => {
    const out = join(scratch, 'never-created-malformed');
    const result = run('bash', [
      WRAPPER,
      '--base-url',
      base,
      '--confirm-target',
      base,
      '--journey',
      join(HERE, 'load-check', 'local-journey.json'),
      '--steps',
      '1',
      '--max-rate',
      '5',
      '--out',
      out
    ]);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('--base-url must be');
    expect(existsSync(out)).toBe(false);
  });
});

describe('figure.mjs', () => {
  it('gives the rate of the highest step that met every threshold', () => {
    const { status, stdout } = figure(
      'three-steps',
      summary([
        { rate: 5, page: 220, relay: 40, failed: 0 },
        { rate: 10, page: 610, relay: 90, failed: 3 },
        { rate: 20, page: 1450, relay: 120, failed: 4 }
      ])
    );
    expect(status).toBe(0);
    expect(stdout.trim().split('\n')).toEqual([
      'step=1 rate_per_min=5 page_p95_ms=220.0 relay_p95_ms=40.0 error_rate=0.0000 dropped=0 met=yes',
      'step=2 rate_per_min=10 page_p95_ms=610.0 relay_p95_ms=90.0 error_rate=0.0030 dropped=0 met=yes',
      'step=3 rate_per_min=20 page_p95_ms=1450.0 relay_p95_ms=120.0 error_rate=0.0040 dropped=0 met=no',
      'figure_journeys_per_minute=10',
      'figure_step=2'
    ]);
  });

  it('fails a step on the relay threshold and on the error threshold', () => {
    const { stdout } = figure(
      'relay-and-errors',
      summary([
        { rate: 5, page: 200, relay: 300, failed: 0 },
        { rate: 10, page: 200, relay: 50, failed: 10 }
      ])
    );
    expect(stdout).toContain(
      'step=1 rate_per_min=5 page_p95_ms=200.0 relay_p95_ms=300.0 error_rate=0.0000 dropped=0 met=no'
    );
    expect(stdout).toContain(
      'step=2 rate_per_min=10 page_p95_ms=200.0 relay_p95_ms=50.0 error_rate=0.0100 dropped=0 met=no'
    );
  });

  it('fails a step that dropped a journey, and reads an absent dropped count as none dropped', () => {
    const { status, stdout } = figure(
      'dropped',
      summary([
        { rate: 5, page: 220, relay: 40, failed: 0, dropped: 0 },
        { rate: 10, page: 230, relay: 45, failed: 0 },
        { rate: 20, page: 240, relay: 50, failed: 0, dropped: 1 },
        { rate: 40, page: 250, relay: 55, failed: 0, dropped: 0 }
      ])
    );
    expect(status).toBe(0);
    expect(stdout.trim().split('\n')).toEqual([
      'step=1 rate_per_min=5 page_p95_ms=220.0 relay_p95_ms=40.0 error_rate=0.0000 dropped=0 met=yes',
      'step=2 rate_per_min=10 page_p95_ms=230.0 relay_p95_ms=45.0 error_rate=0.0000 dropped=0 met=yes',
      'step=3 rate_per_min=20 page_p95_ms=240.0 relay_p95_ms=50.0 error_rate=0.0000 dropped=1 met=no',
      'step=4 rate_per_min=40 page_p95_ms=250.0 relay_p95_ms=55.0 error_rate=0.0000 dropped=0 met=yes',
      'figure_journeys_per_minute=10',
      'figure_step=2'
    ]);
  });

  it('gives 0 when no step met', () => {
    const { status, stdout } = figure('none-met', summary([{ rate: 5, page: 2000, relay: 40, failed: 0 }]));
    expect(status).toBe(0);
    expect(stdout).toMatch(/^figure_journeys_per_minute=0$/m);
    expect(stdout).toMatch(/^figure_step=none$/m);
  });

  it('does not meet a step the summary holds no values for', () => {
    const content = JSON.parse(summary([{ rate: 5, page: 200, relay: 40, failed: 0 }]));
    content.load_check.steps.push(10);
    const { stdout } = figure('aborted', JSON.stringify(content));
    expect(stdout).toContain(
      'step=2 rate_per_min=10 page_p95_ms=none relay_p95_ms=none error_rate=none dropped=0 met=no'
    );
    expect(stdout).toMatch(/^figure_journeys_per_minute=5$/m);
  });

  it('ends the figure at the first step that did not meet the thresholds, though a higher step met them', () => {
    const { status, stdout } = figure(
      'failed-middle-step',
      summary([
        { rate: 5, page: 220, relay: 40, failed: 0 },
        { rate: 10, page: 1200, relay: 60, failed: 0 },
        { rate: 20, page: 400, relay: 70, failed: 0 },
        { rate: 40, page: 500, relay: 80, failed: 0 }
      ])
    );
    expect(status).toBe(0);
    expect(stdout).toContain(
      'step=2 rate_per_min=10 page_p95_ms=1200.0 relay_p95_ms=60.0 error_rate=0.0000 dropped=0 met=no'
    );
    expect(stdout).toContain(
      'step=4 rate_per_min=40 page_p95_ms=500.0 relay_p95_ms=80.0 error_rate=0.0000 dropped=0 met=yes'
    );
    expect(stdout).toMatch(/^figure_journeys_per_minute=5$/m);
    expect(stdout).toMatch(/^figure_step=1$/m);
  });

  it('gives 0 when the first step did not meet the thresholds, whatever the steps above it did', () => {
    const { stdout } = figure(
      'failed-first-step',
      summary([
        { rate: 5, page: 220, relay: 400, failed: 0 },
        { rate: 10, page: 220, relay: 40, failed: 0 }
      ])
    );
    expect(stdout).toMatch(/^figure_journeys_per_minute=0$/m);
    expect(stdout).toMatch(/^figure_step=none$/m);
  });

  it.each([
    ['falling', [20, 10]],
    ['repeated', [5, 10, 10]],
    ['zero', [0, 5]],
    ['not numbers', ['5', '10']]
  ])('exits 1 on steps that do not rise strictly: %s', (name, steps) => {
    const content = JSON.parse(summary(steps.map(() => ({ rate: 1, page: 200, relay: 40, failed: 0 })))) as {
      load_check: { steps: Array<unknown> };
    };
    content.load_check.steps = steps;
    const { status, stdout, stderr } = figure(`unordered-${name.replace(/ /g, '-')}`, JSON.stringify(content));
    expect(status).toBe(1);
    expect(stdout).toBe('');
    expect(stderr).toMatch(/^figure\.mjs: load_check\.steps /m);
  });

  it('exits 1 on a summary without load_check', () => {
    expect(figure('no-steps', JSON.stringify({ metrics: {} })).status).toBe(1);
  });
});

describe('voter-journey.js', () => {
  const text = readFileSync(K6_SCRIPT, 'utf8');

  it('defines the three per-step thresholds', () => {
    expect(text).toContain('http_req_duration{kind:page,step:${step}}');
    expect(text).toContain('http_req_duration{kind:relay,step:${step}}');
    expect(text).toContain('http_req_failed{step:${step}}');
    for (const [name, value] of Object.entries({ PAGE_P95_MS, RELAY_P95_MS, STEP_ERROR_RATE })) {
      expect(text, name).toContain(`const ${name} = ${value};`);
    }
  });

  it('fails a step that dropped an iteration, on the scenario tag k6 gives the drop', () => {
    expect(text).toContain("thresholds[`dropped_iterations{scenario:step_${step}}`] = ['count<1'];");
    expect(text).toContain('scenarios[`step_${step}`]');
  });

  it('keeps the per-step p95 of the data requests under a bound no step reaches', () => {
    expect(text).toContain('http_req_duration{kind:data,step:${step}}');
    expect(text).toMatch(/const DATA_P95_OBSERVED_MS = 3600000;/);
  });

  it('aborts the run on the global error rate after a minute', () => {
    expect(text).toContain('abortOnFail: true');
    expect(text).toContain("executor: 'constant-arrival-rate'");
  });

  it('writes its summary with handleSummary', () => {
    expect(text).toMatch(/export function handleSummary\(/);
    expect(text).toContain("'/out/summary.json'");
  });

  it('refuses the steps and the journey with the rules of journey.js', () => {
    expect(text).toContain("import { journeyProblem, parseSteps } from './journey.js';");
    expect(text).toContain('parseSteps(text)');
    expect(text).toContain("journeyProblem(JOURNEY, BASE_URL, PUBLISHABLE_KEY !== '')");
  });

  it('holds no literal key', () => {
    expect(text).toContain('__ENV.SUPABASE_PUBLISHABLE_KEY');
    expect(text).not.toContain('SUPABASE_ANON_KEY');
    expect(text).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}/);
    expect(text).not.toMatch(/sb_(publishable|secret)_[A-Za-z0-9_-]+/);
  });

  it('posts a relay batch after page requests only', () => {
    expect(text).toMatch(
      /send\(entry\);\s*if \(entry\.kind === 'page'\) \{\s*http\.post\(`\$\{BASE_URL\}\$\{RELAY_PATH\}`/
    );
    expect(text).toContain('tags: { kind: entry.kind }');
  });

  it('posts a relay event the relay keeps, with its visit id', () => {
    const source = (name: string): string => {
      const match = new RegExp(`^function ${name}\\([^)]*\\) \\{\\n[\\s\\S]*?^\\}$`, 'm').exec(text);
      if (match === null) throw new Error(`voter-journey.js defines no function ${name}`);
      return match[0];
    };
    const build = new Function(
      'JOURNEY',
      `${source('visitId')}\n${source('relayBody')}\nreturn relayBody(visitId());`
    ) as (journey: { routeId: string; locale: string }) => string;
    const body = JSON.parse(build({ routeId: '/(voters)', locale: 'en' })) as { events: Array<unknown> };
    expect(body.events).toHaveLength(1);
    const event = EventSchema.safeParse(body.events[0]);
    expect(event.success).toBe(true);
    expect(event.data).toMatchObject({ name: 'question_next', visitId: expect.stringMatching(/^[0-9a-f-]{36}$/) });
    expect(isSensitiveEvent('question_next')).toBe(false);
  });
});

describe('journey.js', () => {
  const base = 'https://staging.openvaa.org';
  const supabase = 'https://abcdefghijklmnop.supabase.co';
  function journeyOf(...requests: Array<Record<string, unknown>>): Record<string, unknown> {
    return { base, routeId: '/(voters)', locale: 'en', requests };
  }

  it('refuses Supabase Auth, Edge Functions, the relay and the immutable assets', () => {
    expect(REFUSED_PATHS).toEqual(['/auth/v1/', '/functions/v1/', '/api/usage', '/_app/immutable/']);
    expect(
      journeyProblem(
        journeyOf({ method: 'GET', url: `${base}/_app/immutable/entry/start.js`, kind: 'asset' }),
        base,
        true
      )
    ).toBe('request 0 asks a refused path');
  });

  it('accepts pages and assets on the base origin and reads on one Supabase host', () => {
    const journey = journeyOf(
      { method: 'GET', url: `${base}/`, kind: 'page' },
      { method: 'GET', url: `${base}/fonts/inter.css`, kind: 'asset' },
      { method: 'GET', url: `${supabase}/rest/v1/elections?select=id`, kind: 'data' },
      { method: 'POST', url: `${supabase}/rest/v1/rpc/get_nominations`, kind: 'data', body: '{}' }
    );
    expect(journeyProblem(journey, base, true)).toBeNull();
    expect(journeyProblem(journey, base, false)).toBe(
      'the journey holds a data request and SUPABASE_PUBLISHABLE_KEY is empty'
    );
  });

  it.each([
    [
      'a second Supabase host',
      { method: 'GET', url: 'https://qrstuvwxyzabcdef.supabase.co/rest/v1/x', kind: 'data' },
      'more than one Supabase host'
    ],
    [
      'an asset off the base host',
      { method: 'GET', url: `${supabase}/storage/v1/object/public/x.png`, kind: 'asset' },
      'asset request 1 is not on the base host'
    ],
    [
      'a foreign host',
      { method: 'GET', url: 'https://example.org/', kind: 'page' },
      'neither the base host nor a Supabase host'
    ],
    [
      'user info',
      { method: 'GET', url: 'https://user@staging.openvaa.org/', kind: 'page' },
      'has no absolute http(s) URL'
    ],
    ['a write method', { method: 'DELETE', url: `${supabase}/rest/v1/x`, kind: 'data' }, 'has method DELETE'],
    ['an unknown kind', { method: 'GET', url: `${base}/`, kind: 'font' }, 'has kind font']
  ])('refuses %s', (_name, request, reason) => {
    const journey = journeyOf({ method: 'GET', url: `${supabase}/rest/v1/elections`, kind: 'data' }, request);
    expect(journeyProblem(journey, base, true)).toContain(reason);
  });

  it('refuses a journey whose base is not the base URL', () => {
    expect(journeyProblem(journeyOf({ method: 'GET', url: `${base}/`, kind: 'page' }), `${base}/`, true)).toBe(
      'the journey base is not the base URL'
    );
  });

  it('parses steps that rise strictly up to the maximum rate', () => {
    expect(parseSteps('5,10,20', 20)).toEqual([5, 10, 20]);
    expect(parseSteps('5,10,20')).toEqual([5, 10, 20]);
  });

  it.each([
    ['', 5, '--steps is empty'],
    ['5,,10', 50, 'not a positive whole number'],
    ['0,5', 50, 'not a positive whole number'],
    ['5, 10', 50, 'not a positive whole number'],
    ['20,10', 50, '--steps must rise strictly; 10 follows 20'],
    ['5,10,10', 50, '--steps must rise strictly; 10 follows 10'],
    ['1,6', 5, '--steps holds 6, above --max-rate 5']
  ])('refuses the steps %j at a maximum rate of %d', (text, maxRate, reason) => {
    expect(() => parseSteps(text, maxRate)).toThrow(reason);
  });
});

const BASE = 'https://staging.openvaa.org';
const SUPABASE = 'https://abcdefghijklmnop.supabase.co';
const FAKE_KEY = 'fixture-fake-publishable-key-0123456789';
const FAKE_COOKIE = 'sb-fixture-auth-token=fixture-cookie-value';

/** One trace line: a resource snapshot of one request, with the headers and cookies a browser sends. */
function snapshot(
  monotonicTime: number,
  method: string,
  url: string,
  postData?: { text?: string; _sha1?: string; _file?: string },
  resourceType?: string
): string {
  return JSON.stringify({
    type: 'resource-snapshot',
    snapshot: {
      _monotonicTime: monotonicTime,
      ...(resourceType ? { _resourceType: resourceType } : {}),
      startedDateTime: new Date(Date.UTC(2026, 10, 18, 12, 0, 0, monotonicTime)).toISOString(),
      request: {
        method,
        url,
        httpVersion: 'HTTP/2.0',
        cookies: [{ name: 'sb-fixture-auth-token', value: 'fixture-cookie-value' }],
        headers: [
          { name: 'cookie', value: FAKE_COOKIE },
          { name: 'apikey', value: FAKE_KEY },
          { name: 'authorization', value: `Bearer ${FAKE_KEY}` },
          { name: 'user-agent', value: 'fixture-agent' }
        ],
        queryString: [],
        ...(postData ? { postData: { mimeType: 'application/json', ...postData } } : {})
      },
      response: { status: 200, headers: [{ name: 'set-cookie', value: FAKE_COOKIE }] }
    }
  });
}

const RPC_BODY = '{"_project_id":"00000000-0000-0000-0000-000000000001"}';

/** The lines of one recorded voter run, written out of start order as a trace writes them on each response's end. */
const TRACE_LINES = [
  JSON.stringify({ type: 'context-options', options: {} }),
  snapshot(20, 'GET', `${SUPABASE}/rest/v1/elections?select=id,name&project_id=eq.1`),
  snapshot(10, 'GET', `${BASE}/`),
  snapshot(15, 'GET', `${BASE}/_app/immutable/entry/start.js`),
  snapshot(30, 'POST', `${SUPABASE}/rest/v1/rpc/get_nominations`, { text: RPC_BODY }),
  snapshot(35, 'POST', `${SUPABASE}/auth/v1/token?grant_type=password`, { text: '{"password":"x"}' }),
  snapshot(36, 'POST', `${SUPABASE}/functions/v1/account-access`, { text: '{"op":"check-code"}' }),
  snapshot(37, 'POST', `${BASE}/api/usage`, { text: '{"routeId":"/(voters)"}' }),
  snapshot(38, 'GET', 'https://example.org/tracker.js'),
  snapshot(39, 'GET', `wss://abcdefghijklmnop.supabase.co/realtime/v1/websocket?apikey=${FAKE_KEY}`),
  snapshot(40, 'POST', `${SUPABASE}/rest/v1/feedback`, { text: '{"rating":5}' }),
  snapshot(41, 'OPTIONS', `${SUPABASE}/rest/v1/elections`),
  snapshot(50, 'GET', `${BASE}/questions`),
  ''
];

function extract(lines: Array<string>, ...extra: Array<string>): Run {
  return run('node', [EXTRACTOR, '--base', BASE, '--supabase', SUPABASE, ...extra], lines.join('\n'));
}

describe('journey-from-trace.mjs', () => {
  it('keeps the base-host pages and the Supabase reads, in request order', () => {
    const { status, stdout, stderr } = extract(TRACE_LINES);
    expect(status).toBe(0);
    const journey = JSON.parse(stdout);
    expect(journey.base).toBe(BASE);
    expect(journey.routeId).toBe('/(voters)');
    expect(journey.locale).toBe('en');
    expect(journey.requests).toEqual([
      { method: 'GET', url: `${BASE}/`, kind: 'page' },
      { method: 'GET', url: `${SUPABASE}/rest/v1/elections?select=id,name&project_id=eq.1`, kind: 'data' },
      { method: 'POST', url: `${SUPABASE}/rest/v1/rpc/get_nominations`, kind: 'data', body: RPC_BODY },
      { method: 'GET', url: `${BASE}/questions`, kind: 'page' }
    ]);
    expect(stderr).toMatch(/^journey_requests=4$/m);
  });

  it('copies no header, cookie or key, and drops the relay posts', () => {
    const { stdout } = extract(TRACE_LINES);
    expect(stdout).not.toContain(FAKE_KEY);
    expect(stdout).not.toContain('fixture-cookie-value');
    expect(stdout).not.toContain('fixture-agent');
    expect(stdout.toLowerCase()).not.toContain('authorization');
    expect(stdout.toLowerCase()).not.toContain('cookie');
    expect(stdout).not.toContain('headers');
    expect(stdout).not.toContain('/api/usage');
    expect(stdout).not.toContain('/auth/v1/');
    expect(stdout).not.toContain('/functions/v1/');
    expect(stdout).not.toContain('/_app/immutable/');
    expect(stdout).not.toContain('example.org');
  });

  it('tags a document navigation as a page and every other base-origin read as an asset', () => {
    const { status, stdout } = extract([
      snapshot(1, 'GET', `${BASE}/`, undefined, 'document'),
      snapshot(2, 'GET', `${BASE}/fonts/inter.css`, undefined, 'stylesheet'),
      snapshot(3, 'GET', `${BASE}/fonts/inter-latin-400-normal.woff2`, undefined, 'font'),
      snapshot(4, 'GET', `${BASE}/results/__data.json?x-sveltekit-invalidated=01`, undefined, 'fetch'),
      snapshot(5, 'GET', `${BASE}/api/health`, undefined, 'fetch'),
      snapshot(6, 'GET', `${BASE}/questions?electionId=1`, undefined, 'document'),
      snapshot(7, 'GET', `${BASE}/elections`, undefined, 'fetch')
    ]);
    expect(status).toBe(0);
    expect(JSON.parse(stdout).requests.map((entry: { kind: string }) => entry.kind)).toEqual([
      'page',
      'asset',
      'asset',
      'asset',
      'asset',
      'page',
      'asset'
    ]);
  });

  it('without a resource type, tags a path with no file extension and outside /api/ as a page', () => {
    const { stdout } = extract([
      snapshot(1, 'GET', `${BASE}/`),
      snapshot(2, 'GET', `${BASE}/fonts/inter.css`),
      snapshot(3, 'GET', `${BASE}/fonts/inter-latin-700-normal.woff2`),
      snapshot(4, 'GET', `${BASE}/constituencies?electionId=1`),
      snapshot(5, 'GET', `${BASE}/api/health`),
      snapshot(6, 'HEAD', `${BASE}/favicon.png`)
    ]);
    expect(JSON.parse(stdout).requests.map((entry: { kind: string }) => entry.kind)).toEqual([
      'page',
      'asset',
      'asset',
      'page',
      'asset',
      'asset'
    ]);
  });

  it('takes the route id and the locale from its flags', () => {
    const { stdout } = extract(TRACE_LINES, '--route-id', '/(voters)/(located)/questions', '--locale', 'fi');
    const journey = JSON.parse(stdout);
    expect(journey.routeId).toBe('/(voters)/(located)/questions');
    expect(journey.locale).toBe('fi');
  });

  it('reads an RPC body a trace stores as a resource', () => {
    const resources = join(scratch, 'resources');
    mkdirSync(resources, { recursive: true });
    writeFileSync(join(resources, 'abc123.json'), RPC_BODY);
    const lines = [snapshot(1, 'POST', `${SUPABASE}/rest/v1/rpc/get_nominations`, { _sha1: 'abc123.json' })];
    const withResources = extract(lines, '--resources', resources);
    expect(withResources.status).toBe(0);
    expect(JSON.parse(withResources.stdout).requests[0].body).toBe(RPC_BODY);
    const without = extract(lines);
    expect(without.status).toBe(1);
    expect(without.stderr).toMatch(/^journey_bodies_missing=1$/m);
  });

  it('reads an RPC body stored as a resource file beside an empty text', () => {
    const resources = join(scratch, 'resources');
    mkdirSync(resources, { recursive: true });
    writeFileSync(join(resources, 'def456.json'), RPC_BODY);
    const lines = [
      snapshot(1, 'POST', `${SUPABASE}/rest/v1/rpc/get_questions`, { text: '', _file: 'resources/def456.json' })
    ];
    const withResources = extract(lines, '--resources', resources);
    expect(withResources.status).toBe(0);
    expect(JSON.parse(withResources.stdout).requests[0].body).toBe(RPC_BODY);
    const without = extract(lines);
    expect(without.status).toBe(1);
    expect(without.stderr).toMatch(/^journey_bodies_missing=1$/m);
  });

  it('refuses a resource file outside the resources directory', () => {
    const resources = join(scratch, 'resources');
    mkdirSync(resources, { recursive: true });
    writeFileSync(join(scratch, 'outside.json'), RPC_BODY);
    for (const name of ['resources/../outside.json', '../outside.json', 'other/outside.json']) {
      const lines = [snapshot(1, 'POST', `${SUPABASE}/rest/v1/rpc/get_questions`, { text: '', _file: name })];
      const { status, stderr } = extract(lines, '--resources', resources);
      expect(status).toBe(1);
      expect(stderr).toMatch(/^journey_bodies_missing=1$/m);
    }
  });

  it('exits 1 with journey_requests=0 on a trace that yields no request', () => {
    const { status, stdout, stderr } = extract([
      snapshot(1, 'GET', `${BASE}/_app/immutable/entry/start.js`),
      snapshot(2, 'POST', `${SUPABASE}/auth/v1/token`, { text: '{}' })
    ]);
    expect(status).toBe(1);
    expect(stdout).toBe('');
    expect(stderr).toMatch(/^journey_requests=0$/m);
  });

  it('exits 2 without --base or --supabase', () => {
    expect(run('node', [EXTRACTOR, '--base', BASE], '').status).toBe(2);
    expect(run('node', [EXTRACTOR, '--supabase', SUPABASE], '').status).toBe(2);
  });
});

type JourneyFile = { base: string; requests: Array<{ url: string; kind: string }> };

describe('the committed journeys', () => {
  it.each(['staging-journey.json', 'local-journey.json'])(
    '%s tags its base-origin reads by the extractor rule for a trace without a resource type',
    (name) => {
      const journey = JSON.parse(readFileSync(join(HERE, 'load-check', name), 'utf8')) as JourneyFile;
      const base = new URL(journey.base).origin;
      for (const entry of journey.requests) {
        const url = new URL(entry.url);
        if (url.origin !== base) {
          expect(entry.kind, entry.url).toBe('data');
          continue;
        }
        const navigation = !url.pathname.startsWith('/api/') && !(url.pathname.split('/').at(-1) ?? '').includes('.');
        expect(entry.kind, entry.url).toBe(navigation ? 'page' : 'asset');
      }
    }
  );
});

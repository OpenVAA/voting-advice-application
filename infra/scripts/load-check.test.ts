/**
 * The load checks, without Docker and without traffic: the voter and candidate wrappers' refusals through their own self-tests, the figure on synthetic summaries of the shape k6 2.4.0 writes, the journey and step rules, the k6 scripts read as text, the journey extractor on synthetic trace lines, and the candidate command the README documents.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { PAGE_P95_MS, RELAY_P95_MS, STEP_ERROR_RATE } from './load-check/figure.mjs';
import { journeyProblem, LOCAL_SUPABASE_ORIGIN, parseSteps, REFUSED_PATHS } from './load-check/journey.js';
import { EventSchema, isSensitiveEvent } from '../../apps/frontend/src/lib/analytics/events.schema';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '../..');
const WRAPPER = join(HERE, 'load-check.sh');
const COMMON = join(HERE, 'load-check', 'common.sh');
const FIGURE = join(HERE, 'load-check', 'figure.mjs');
const K6_SCRIPT = join(HERE, 'load-check', 'voter-journey.js');
const EXTRACTOR = join(HERE, 'load-check', 'journey-from-trace.mjs');
const CANDIDATE_WRAPPER = join(HERE, 'load-check', 'candidate-load-check.sh');
const CANDIDATE_SCRIPT = join(HERE, 'load-check', 'candidate-journey.js');
const CANDIDATE_SHAPE = join(HERE, 'load-check', 'candidate-journey-shape.json');
const README = join(HERE, 'load-check', 'README.md');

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
      'https-origin-reaches-k6-without-trailing-slash',
      'https-origin-admits-one-supabase-ref',
      'local-supabase-origin-refused-for-https-base',
      'local-supabase-origin-admitted-for-local-base',
      'local-supabase-origin-refused-for-staging-base',
      'local-other-port-refused',
      'staging-other-supabase-ref-refused',
      'staging-pinned-supabase-ref-admitted',
      'staging-supabase-origin-passed-to-k6',
      'local-supabase-origin-passed-to-k6',
      'add-host-passed-to-docker',
      'relay-on-by-default',
      'no-relay-passed-to-k6'
    ]) {
      expect(cases).toContain(`self_test ${name} PASS`);
    }
    expect(stdout).toMatch(/^self_test summary cases=\d+ failed=0$/m);
    expect(status).toBe(0);
  }, 60_000);

  it('takes the pinned k6 image from common.sh alone', () => {
    const common = readFileSync(COMMON, 'utf8');
    const wrapper = readFileSync(WRAPPER, 'utf8');
    expect(common.match(/^K6_IMAGE=/gm)).toHaveLength(1);
    expect(wrapper).not.toMatch(/^K6_IMAGE=/m);
    expect(wrapper).toMatch(/^\. "\$SCRIPT_DIR\/load-check\/common\.sh"$/m);
  });

  it('pins the staging Supabase ref to the project_ref of the staging Supabase root', () => {
    const pinned = /^STAGING_SUPABASE_REF="([a-z0-9]+)"$/m.exec(readFileSync(COMMON, 'utf8'))?.[1];
    const tfvars = readFileSync(join(REPO_ROOT, 'infra', 'envs', 'staging', 'supabase', 'terraform.tfvars'), 'utf8');
    const projectRef = /^project_ref\s*=\s*"([a-z0-9]+)"/m.exec(tfvars)?.[1];
    expect(projectRef).toBeDefined();
    expect(pinned).toBe(projectRef);
  });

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
      'figure_step=2',
      'bytes_received_per_journey=none',
      'storage_bytes_per_journey=none'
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
      'figure_step=2',
      'bytes_received_per_journey=none',
      'storage_bytes_per_journey=none'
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

  it('gives the bytes received per journey, data_received over iterations, rounded', () => {
    const content = JSON.parse(summary([{ rate: 5, page: 220, relay: 40, failed: 0 }]));
    content.metrics.data_received = { type: 'counter', contains: 'data', values: { count: 11717574206, rate: 1 } };
    content.metrics.iterations = { type: 'counter', contains: 'default', values: { count: 387, rate: 1 } };
    const { status, stdout } = figure('bytes-received', JSON.stringify(content));
    expect(status).toBe(0);
    expect(stdout).toMatch(/^bytes_received_per_journey=30277970$/m);
    expect(stdout).toMatch(/^storage_bytes_per_journey=none$/m);
  });

  it('gives the Storage bytes per journey from the storage_bytes counter', () => {
    const content = JSON.parse(summary([{ rate: 5, page: 220, relay: 40, failed: 0 }]));
    content.metrics.data_received = { type: 'counter', contains: 'data', values: { count: 500000, rate: 1 } };
    content.metrics.iterations = { type: 'counter', contains: 'default', values: { count: 100, rate: 1 } };
    content.metrics.storage_bytes = { type: 'counter', contains: 'default', values: { count: 340000, rate: 1 } };
    const { stdout } = figure('storage-bytes', JSON.stringify(content));
    expect(stdout.trim().split('\n').slice(-4)).toEqual([
      'figure_journeys_per_minute=5',
      'figure_step=1',
      'bytes_received_per_journey=5000',
      'storage_bytes_per_journey=3400'
    ]);
  });

  it('gives none per journey without iterations, whatever was received', () => {
    const content = JSON.parse(summary([{ rate: 5, page: 220, relay: 40, failed: 0 }]));
    content.metrics.data_received = { type: 'counter', contains: 'data', values: { count: 500000, rate: 1 } };
    content.metrics.storage_bytes = { type: 'counter', contains: 'default', values: { count: 340000, rate: 1 } };
    const { stdout } = figure('no-iterations', JSON.stringify(content));
    expect(stdout).toMatch(/^bytes_received_per_journey=none$/m);
    expect(stdout).toMatch(/^storage_bytes_per_journey=none$/m);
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
    expect(text).toContain("journeyProblem(JOURNEY, BASE_URL, PUBLISHABLE_KEY !== '', SUPABASE_ORIGIN)");
  });

  it('holds no literal key', () => {
    expect(text).toContain('__ENV.SUPABASE_PUBLISHABLE_KEY');
    expect(text).not.toContain('SUPABASE_ANON_KEY');
    expect(text).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}/);
    expect(text).not.toMatch(/sb_(publishable|secret)_[A-Za-z0-9_-]+/);
  });

  it('posts a relay batch after page requests only', () => {
    expect(text).toMatch(
      /send\(entry\);\s*if \(RELAY && entry\.kind === 'page'\) \{\s*http\.post\(`\$\{BASE_URL\}\$\{RELAY_PATH\}`/
    );
    expect(text).toContain('tags: { kind: entry.kind }');
  });

  it('posts relay batches unless RELAY is off, and records the switch in its summary', () => {
    expect(text).toContain("const RELAY = __ENV.RELAY !== 'off';");
    expect(text).toContain('load_check: { steps: STEPS, step_seconds: STEP_SECONDS, relay: RELAY }');
  });

  it('counts the Content-Length of the Storage responses in a storage_bytes counter, logging nothing', () => {
    expect(text).toContain("import { Counter } from 'k6/metrics';");
    expect(text).toContain("new Counter('storage_bytes')");
    expect(text).toContain("pathOf(entry.url).startsWith('/storage/v1/')");
    expect(text).toContain("response.headers['Content-Length']");
    expect(text).toContain('discardResponseBodies: true');
    expect(text).not.toMatch(/console\.log/);
  });

  it('checks the journey against the one Supabase origin load-check.sh admits for its base', () => {
    expect(text).toContain("const SUPABASE_ORIGIN = String(__ENV.SUPABASE_ORIGIN ?? '') || null;");
    expect(text).not.toContain('STAGING_SUPABASE_REF');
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

  it('admits only the given Supabase origin when one is given, the local Supabase API among them', () => {
    const pinned = 'https://cofbsatfrdysyphajsky.supabase.co';
    const pinnedJourney = journeyOf({ method: 'GET', url: `${pinned}/rest/v1/elections`, kind: 'data' });
    expect(journeyProblem(pinnedJourney, base, true, pinned)).toBeNull();
    expect(
      journeyProblem(
        journeyOf({ method: 'GET', url: `${supabase}/rest/v1/elections`, kind: 'data' }),
        base,
        true,
        pinned
      )
    ).toBe(`the journey asks ${supabase}, and ${pinned} is the only Supabase host admitted for this base`);
    const local = 'http://host.docker.internal:5275';
    const localJourney = {
      base: local,
      routeId: '/(voters)',
      locale: 'en',
      requests: [{ method: 'GET', url: `${LOCAL_SUPABASE_ORIGIN}/rest/v1/elections`, kind: 'data' }]
    };
    expect(journeyProblem(localJourney, local, true, LOCAL_SUPABASE_ORIGIN)).toBeNull();
  });

  it('refuses the local Supabase API when no Supabase origin is given', () => {
    const journey = journeyOf({ method: 'GET', url: `${LOCAL_SUPABASE_ORIGIN}/rest/v1/elections`, kind: 'data' });
    expect(journeyProblem(journey, base, true)).toBe(
      `the journey asks ${LOCAL_SUPABASE_ORIGIN}, and only a <ref>.supabase.co host is admitted for this base`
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

  it('the staging journey asks the 50 portraits as 100x100 renditions, and no original', () => {
    const journey = JSON.parse(readFileSync(join(HERE, 'load-check', 'staging-journey.json'), 'utf8')) as JourneyFile;
    const renditions = journey.requests.filter((entry) =>
      new URL(entry.url).pathname.startsWith('/storage/v1/render/image/public/public-assets/')
    );
    expect(renditions).toHaveLength(50);
    for (const entry of renditions) {
      expect(new URL(entry.url).search, entry.url).toBe('?width=100&height=100&resize=cover');
      expect(entry.kind).toBe('data');
    }
    expect(journey.requests.filter((entry) => entry.url.includes('/object/public/'))).toEqual([]);
  });
});

describe('candidate-load-check.sh', () => {
  it('refuses every unsafe target, account file, password, key, step and output with exit 2, before Docker', () => {
    const { status, stdout } = run('bash', [CANDIDATE_WRAPPER, '--self-test']);
    const cases = stdout.split('\n').filter((line) => /^self_test \S+ (PASS|FAIL)$/.test(line));
    expect(cases.filter((line) => line.endsWith(' FAIL'))).toEqual([]);
    for (const name of [
      'staging-without-confirm-target-is-refused',
      'confirm-target-that-differs-is-refused',
      'step-above-max-rate-is-refused',
      'steps-that-fall-are-refused',
      'repeated-step-is-refused',
      'existing-out-is-refused',
      'base-url-outside-allowlist-is-refused',
      'loopback-base-url-is-refused',
      'key-missing-is-refused',
      'retired-key-name-only-is-refused',
      'secret-key-is-refused',
      'service-role-jwt-is-refused',
      'unreadable-jwt-is-refused',
      'accounts-inside-repo-refused',
      'accounts-missing-refused',
      'too-few-accounts-refused',
      'more-questions-than-the-accounts-file-refused',
      'first-sign-in-without-link-tokens-refused',
      'password-empty-refused',
      'supabase-url-not-matching-base-refused',
      'staging-other-supabase-ref-refused',
      'staging-pinned-supabase-ref-admitted',
      'valid-run-calls-docker',
      'valid-run-uses-pinned-image',
      'add-host-passed-to-docker',
      'password-named-without-value',
      'key-named-without-value',
      'secrets-kept-off-command-line-and-output',
      'accounts-mounted-read-only',
      'k6-container-named',
      'first-sign-in-passed',
      'password-sign-in-by-default',
      'valid-run-prints-exit-and-figure'
    ]) {
      expect(cases).toContain(`self_test ${name} PASS`);
    }
    expect(stdout).toMatch(/^self_test summary cases=\d+ failed=0$/m);
    expect(status).toBe(0);
  }, 60_000);

  it('takes the pinned k6 image and the shared checks from common.sh', () => {
    const wrapper = existsSync(CANDIDATE_WRAPPER) ? readFileSync(CANDIDATE_WRAPPER, 'utf8') : '';
    expect(wrapper).toMatch(/^\. "\$SCRIPT_DIR\/common\.sh"$/m);
    expect(wrapper).not.toContain('sha256:');
    expect(wrapper).not.toMatch(/^K6_IMAGE=/m);
    expect(wrapper).toContain('check_base_and_target');
    expect(wrapper).toContain('"$KEY_CHECK_JS"');
    expect(wrapper).toContain('$LOCAL_SUPABASE_ORIGIN');
  });

  it('passes the password and the key by name only, and mounts the accounts file read-only', () => {
    const wrapper = existsSync(CANDIDATE_WRAPPER) ? readFileSync(CANDIDATE_WRAPPER, 'utf8') : '';
    expect(wrapper).toMatch(/^\s+-e LOAD_CANDIDATE_PASSWORD \\$/m);
    expect(wrapper).toMatch(/^\s+-e SUPABASE_PUBLISHABLE_KEY \\$/m);
    expect(wrapper).toContain(':/accounts/accounts.json:ro"');
  });

  it('exits 2 on an unknown flag', () => {
    expect(run('bash', [CANDIDATE_WRAPPER, '--bogus']).status).toBe(2);
  });
});

/** A candidate summary as `candidate-journey.js` writes it, with the sub-metrics it sets thresholds on. */
function candidateSummary(
  steps: Array<{
    rate: number;
    sessions: number;
    signin: number;
    save: number;
    page: number;
    success: number;
    failed: number;
    dropped?: number;
    changed?: number;
    journeyFailed?: number;
  }>
): Record<string, unknown> {
  const metrics: Record<string, unknown> = {};
  steps.forEach((step, index) => {
    const i = index + 1;
    metrics[`signed_in_sessions{step:${i}}`] = counter(step.sessions);
    metrics[`http_req_duration{kind:signin,step:${i}}`] = trend(step.signin);
    metrics[`http_req_duration{kind:save,step:${i}}`] = trend(step.save);
    metrics[`http_req_duration{kind:page,step:${i}}`] = trend(step.page);
    metrics[`signin_success{step:${i}}`] = {
      type: 'rate',
      contains: 'default',
      values: { passes: step.success * 100, fails: 100 - step.success * 100, rate: step.success }
    };
    metrics[`http_req_failed{step:${i}}`] = rate(step.failed, 1000);
    if (step.dropped !== undefined) metrics[`dropped_iterations{scenario:step_${i}}`] = counter(step.dropped);
    if (step.changed !== undefined) metrics[`save_changed{step:${i}}`] = counter(step.changed);
    if (step.journeyFailed !== undefined) metrics[`journey_failed{step:${i}}`] = counter(step.journeyFailed);
  });
  return {
    metrics,
    load_check: {
      kind: 'candidate',
      steps: steps.map((step) => step.rate),
      step_seconds: 300,
      questions: 20,
      think_seconds: 15,
      autosaves: 3,
      first_sign_in: false,
      assumptions: { candidates: 5000, first_hour_share: 0.2, peak_factor: 3, peak_per_minute: 50 }
    }
  };
}

describe('figure.mjs on a candidate summary', () => {
  it('prints one line per step, the sessions-per-minute figure and the assumptions', () => {
    const { status, stdout } = figure(
      'candidate-three-steps',
      JSON.stringify(
        candidateSummary([
          { rate: 5, sessions: 25, signin: 800, save: 120, page: 300, success: 1, failed: 0 },
          { rate: 10, sessions: 50, signin: 1500, save: 300, page: 600, success: 1, failed: 2, dropped: 0 },
          { rate: 25, sessions: 90, signin: 1900, save: 400, page: 700, success: 0.72, failed: 80 }
        ])
      )
    );
    expect(status).toBe(0);
    expect(stdout.trim().split('\n')).toEqual([
      'step=1 rate_per_min=5 signed_in_sessions=25 signin_p95_ms=800.0 save_p95_ms=120.0 page_p95_ms=300.0 signin_success=1.0000 signin_attempts=100 signin_refused=0 error_rate=0.0000 save_changed=0 journey_failed=0 dropped=0 met=yes',
      'step=2 rate_per_min=10 signed_in_sessions=50 signin_p95_ms=1500.0 save_p95_ms=300.0 page_p95_ms=600.0 signin_success=1.0000 signin_attempts=100 signin_refused=0 error_rate=0.0020 save_changed=0 journey_failed=0 dropped=0 met=yes',
      'step=3 rate_per_min=25 signed_in_sessions=90 signin_p95_ms=1900.0 save_p95_ms=400.0 page_p95_ms=700.0 signin_success=0.7200 signin_attempts=100 signin_refused=28 error_rate=0.0800 save_changed=0 journey_failed=0 dropped=0 met=no',
      'figure_sessions_per_minute=10',
      'figure_step=2',
      'figure_meets_assumed_peak=no',
      'assumed_candidates=5000',
      'assumed_first_hour_share=0.2',
      'assumed_peak_factor=3',
      'assumed_peak_per_minute=50',
      'session_questions=20',
      'session_think_seconds=15',
      'session_autosaves=3',
      'session_first_sign_in=no'
    ]);
  });

  it("counts a step's sign-in attempts and refusals from k6's own passes and fails of signin_success", () => {
    const content = candidateSummary([
      { rate: 50, sessions: 149, signin: 400, save: 110, page: 490, success: 1, failed: 0 }
    ]);
    (content.metrics as Record<string, unknown>)['signin_success{step:1}'] = {
      type: 'rate',
      contains: 'default',
      values: { passes: 149, fails: 102, rate: 149 / 251 }
    };
    const { status, stdout } = figure('candidate-refusals', JSON.stringify(content));
    expect(status).toBe(0);
    expect(stdout).toMatch(/^step=1 .* signin_success=0\.5936 signin_attempts=251 signin_refused=102 error_rate=/m);
    expect(stdout).toMatch(/ met=no$/m);
  });

  it('fails a step on each candidate threshold', () => {
    const base = { rate: 5, sessions: 10, signin: 800, save: 120, page: 300, success: 1, failed: 0 };
    const cases: Array<
      [string, Partial<typeof base> & { dropped?: number; changed?: number; journeyFailed?: number }]
    > = [
      ['signin', { signin: 2000 }],
      ['save', { save: 1000 }],
      ['page', { page: 1000 }],
      ['success', { success: 0.98 }],
      ['errors', { failed: 10 }],
      ['dropped', { dropped: 1 }],
      ['changed', { changed: 1 }],
      ['journey', { journeyFailed: 1 }]
    ];
    for (const [name, change] of cases) {
      const { stdout } = figure(`candidate-fails-${name}`, JSON.stringify(candidateSummary([{ ...base, ...change }])));
      expect(stdout, name).toMatch(/ met=no$/m);
      expect(stdout, name).toMatch(/^figure_sessions_per_minute=0$/m);
    }
    const { stdout } = figure('candidate-meets', JSON.stringify(candidateSummary([base])));
    expect(stdout).toMatch(/ met=yes$/m);
  });

  it('reads the peak as met when the figure reaches the assumed peak minute', () => {
    const { stdout } = figure(
      'candidate-peak',
      JSON.stringify(
        candidateSummary([
          { rate: 25, sessions: 100, signin: 800, save: 120, page: 300, success: 1, failed: 0 },
          { rate: 50, sessions: 200, signin: 900, save: 130, page: 320, success: 1, failed: 0 }
        ])
      )
    );
    expect(stdout).toMatch(/^figure_sessions_per_minute=50$/m);
    expect(stdout).toMatch(/^figure_meets_assumed_peak=yes$/m);
  });

  it('prints none for a step the summary holds no values for, and does not meet it', () => {
    const content = candidateSummary([
      { rate: 5, sessions: 10, signin: 800, save: 120, page: 300, success: 1, failed: 0 }
    ]);
    (content.load_check as { steps: Array<number> }).steps.push(10);
    const { stdout } = figure('candidate-aborted', JSON.stringify(content));
    expect(stdout).toContain(
      'step=2 rate_per_min=10 signed_in_sessions=0 signin_p95_ms=none save_p95_ms=none page_p95_ms=none signin_success=none signin_attempts=0 signin_refused=0 error_rate=none save_changed=0 journey_failed=0 dropped=0 met=no'
    );
    expect(stdout).toMatch(/^figure_sessions_per_minute=5$/m);
  });
});

describe('candidate-journey.js', () => {
  const text = existsSync(CANDIDATE_SCRIPT) ? readFileSync(CANDIDATE_SCRIPT, 'utf8') : '';

  it('defines the candidate thresholds as literals', () => {
    expect(text).toMatch(/const SIGNIN_P95_MS = 2000;/);
    expect(text).toMatch(/const SAVE_P95_MS = 1000;/);
    expect(text).toMatch(/const PAGE_P95_MS = 1000;/);
    expect(text).toMatch(/const STEP_ERROR_RATE = 0\.01;/);
    expect(text).toMatch(/const SIGNIN_SUCCESS_RATE = 0\.99;/);
    expect(text).toContain('http_req_duration{kind:signin,step:${step}}');
    expect(text).toContain('http_req_duration{kind:save,step:${step}}');
    expect(text).toContain('http_req_duration{kind:page,step:${step}}');
    expect(text).toContain('signin_success{step:${step}}');
    expect(text).toContain('signed_in_sessions{step:${step}}');
    expect(text).toContain('save_changed{step:${step}}');
    expect(text).toContain("thresholds[`journey_failed{step:${step}}`] = ['count<1'];");
    expect(text).toContain("thresholds[`dropped_iterations{scenario:step_${step}}`] = ['count<1'];");
    expect(text).toContain("executor: 'constant-arrival-rate'");
    expect(text).toContain("timeUnit: '1m'");
  });

  it('reads its inputs from the environment and holds no key, token or password', () => {
    for (const name of ['SUPABASE_PUBLISHABLE_KEY', 'LOAD_CANDIDATE_PASSWORD', 'SUPABASE_URL', 'ACCOUNTS'])
      expect(text).toContain(`__ENV.${name}`);
    expect(text).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}/);
    expect(text).not.toMatch(/sb_(publishable|secret)_/);
    expect(text).not.toMatch(/password\s*[:=]\s*['"`][^'"`]/i);
    expect(text).not.toMatch(/console\.log/);
  });

  it('refuses Auth, Edge Function, Storage and relay paths, and posts only to the sign-in forms and its fixed RPCs', () => {
    expect(text).toContain("const REFUSED_PATHS = ['/auth/v1/', '/functions/v1/', '/storage/v1/', '/api/usage'];");
    expect(text).toContain("const FORM_POSTS = ['/contestant/login/email', '/auth/confirm'];");
    expect(text).toContain("const WRITE_RPCS = ['upsert_answers'];");
    expect(text).toContain("const READ_RPCS = ['get_entity_user_data', 'get_entity_notices'];");
  });

  it('sends the measured shape, chains each save from the previous reply and counts a changed save', () => {
    expect(text).toContain("open('./candidate-journey-shape.json')");
    expect(text).toContain('SHAPE.perMove.requests');
    expect(text).toContain('p_expected_version: version');
    expect(text).toContain("responseType: 'text'");
    expect(text).toContain("'OV007'");
    expect(text).toContain("new Counter('save_changed')");
    expect(text).toContain('discardResponseBodies: true');
  });

  it('counts a session that ends without a failed request in journey_failed, and ends it there', () => {
    expect(text).toContain("new Counter('journey_failed')");
    // A 200 whose reply holds no version, from the version read or a save.
    expect(text).toMatch(/if \(version === null && response\.status === 200\) journeyFailed\.add\(1\);/);
    expect(text).toContain('return versionOrFailure(response);');
    expect(text.match(/return versionOrFailure\(response\);/g)).toHaveLength(2);
    // A protected __data.json, sent with a session, answering a redirect node.
    expect(text).toContain("token !== null && entry.path.endsWith('/__data.json')");
    expect(text).toMatch(/REDIRECT_NODE\.test\(/);
    for (const list of ['HOME', 'PROFILE', 'QUESTIONS_LIST', 'PER_MOVE'])
      expect(text, list).toContain(`if (!sendAll(${list}, ids, token)) return;`);
  });

  it('signs in through the frontend form with Origin and no redirect, and reads the token from the session cookie', () => {
    expect(text).toContain('Origin: BASE_URL');
    expect(text).toContain('redirects: 0');
    expect(text).toContain('status === 303');
    expect(text).toContain("'base64-'");
    expect(text).toContain('b64decode(');
    expect(text).toContain("'rawurl'");
    expect(text).toContain('cookiesForURL(BASE_URL)');
    expect(text).toContain('__ENV.FIRST_SIGN_IN');
  });

  it('writes its summary with the candidate kind and the launch-day assumptions', () => {
    expect(text).toMatch(/export function handleSummary\(/);
    expect(text).toContain("'/out/summary.json'");
    expect(text).toContain("kind: 'candidate'");
    expect(text).toContain('ASSUMED_CANDIDATES = 5000');
    expect(text).toContain('FIRST_HOUR_SHARE = 0.2');
    expect(text).toContain('PEAK_FACTOR = 3');
  });
});

describe('candidate-journey-shape.json', () => {
  const shape = JSON.parse(readFileSync(CANDIDATE_SHAPE, 'utf8'));

  it('holds the measured per-move counts and the sign-in, home and profile lists', () => {
    expect(Number.isInteger(shape.perMove.dataJsonPerMove)).toBe(true);
    expect(Number.isInteger(shape.perMove.invalidatedDataJsonPerMove)).toBe(true);
    expect(shape.perMove.saves).toEqual(['upsert_answers']);
    for (const list of ['signIn', 'home', 'profile']) expect(Array.isArray(shape[list])).toBe(true);
    const dataJson = shape.perMove.requests.filter((entry: { path: string }) => entry.path.endsWith('/__data.json'));
    expect(dataJson).toHaveLength(shape.perMove.dataJsonPerMove);
    expect(
      dataJson.filter((entry: { search: string }) => entry.search.includes('x-sveltekit-invalidated='))
    ).toHaveLength(shape.perMove.invalidatedDataJsonPerMove);
  });

  it('holds templates only, no id', () => {
    expect(readFileSync(CANDIDATE_SHAPE, 'utf8')).not.toMatch(
      /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/
    );
  });
});

describe('the candidate load test in the README', () => {
  const readme = readFileSync(README, 'utf8');
  const blocks = [...readme.matchAll(/```bash\n([\s\S]*?)```/g)].map((match) => match[1]);

  it('documents the staging run as one command with the confirmed target and the default steps', () => {
    const staging = blocks.find((block) =>
      block.includes(
        'infra/scripts/load-check/candidate-load-check.sh --base-url https://staging.openvaa.org --confirm-target https://staging.openvaa.org'
      )
    );
    expect(staging).toBeDefined();
    expect(staging).toContain('--steps 5,10,25,50,75 --max-rate 75');
    expect(staging).toContain('--supabase-url https://cofbsatfrdysyphajsky.supabase.co');
    for (const step of [
      'load-accounts ensure-project',
      'yarn db:seed --template load',
      'load-accounts create',
      'load-accounts teardown',
      'yarn db:seed:teardown --prefix load_',
      'load-accounts drop-project',
      'load-accounts verify-clean'
    ])
      expect(staging, step).toContain(step);
    expect(staging).toContain('--allow-remote --confirm-ref cofbsatfrdysyphajsky');
  });

  it('documents the local run with the local Supabase origin', () => {
    const local = blocks.find((block) =>
      block.includes('infra/scripts/load-check/candidate-load-check.sh --base-url http://host.docker.internal:')
    );
    expect(local).toBeDefined();
    expect(local).toContain('--supabase-url http://host.docker.internal:54321');
    expect(local).toContain('load-accounts verify-clean');
  });
});

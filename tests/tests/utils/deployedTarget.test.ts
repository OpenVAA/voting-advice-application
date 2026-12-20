import fs from 'fs';
import { createServer } from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  assertSmokeProjects,
  dedicatedSupabaseTfvars,
  DEFAULT_CENTRAL_HOST_LABEL,
  DEFAULT_SMOKE_DEPLOYMENT,
  evaluateGate,
  extractServedEnv,
  GATE_CHECK_ORDER,
  gateFailureMessage,
  gateTargetLine,
  hostGateFailureMessage,
  readCentralHostLabel,
  readCommittedTenantZone,
  readDedicatedTarget,
  readPublicOrigin,
  readSmokeAccessCallerMax,
  readSmokeDeployment,
  readSmokeHostAllowance,
  readSmokeHosts,
  requireCredentialOrigin,
  requireSmokeInputs,
  runDeployedGate,
  runHostGates,
  servedSupabaseRef,
  smokeBaseUrl,
  smokeHostsFor
} from './deployedTarget';
import deployedGlobalSetup from '../../deployed-global-setup';
import type { FullConfig } from '@playwright/test';
import type { IncomingMessage, Server, ServerResponse } from 'http';
import type { AddressInfo } from 'net';
import type {
  DedicatedTarget,
  FetchedDocument,
  GateCheckName,
  GateEnv,
  GateResult,
  SmokeHost,
  SmokeHostAllowance
} from './deployedTarget';

/**
 * Unit tests for the deployed-target gate.
 *
 * The gate takes its target, its environment and its repository root as arguments, so every check runs here against a stub HTTP server on the loopback and the committed tfvars, with no network beyond it.
 */

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
/** The tfvars of the default deployment, staging, relative to the repository root. */
const STAGING_TFVARS = 'infra/envs/staging/supabase/terraform.tfvars';
/** The public_origin of the staging tfvars. */
const STAGING_ORIGIN = 'https://staging.openvaa.org';
const DEDICATED: DedicatedTarget = readDedicatedTarget(
  fs.readFileSync(path.join(REPO_ROOT, STAGING_TFVARS), 'utf8'),
  STAGING_TFVARS
);
const DEDICATED_URL = `https://${DEDICATED.projectRef}.supabase.co`;
/** A tfvars path no deployment has, so an error naming it can only have come from the argument. */
const OTHER_TFVARS = 'infra/envs/other/supabase/terraform.tfvars';
const SHA = '712947a1bd44a735f66ee8f51610f4748d76cd30';
const OTHER_SHA = 'ffffffffffffffffffffffffffffffffffffffff';
const MADE_UP_KEY_VALUE = 'made-up-secret-key-value';

/**
 * Builds an `https://` URL that carries user info, joining the user info and the rest of the URL at the `@`.
 *
 * @param userInfo - The part before the `@`: a user, a password after a colon, or both.
 * @param rest - The host and anything after it.
 * @returns `https://<userInfo>@<rest>`.
 */
function httpsWithUserInfo(userInfo: string, rest: string): string {
  return `https://${userInfo}@${rest}`;
}

/** What a stub route answers: a status and a body, or `'hang'` to accept the request and never answer it. */
type StubAnswer = { status: number; body: string } | 'hang';

let server: Server | null = null;
/** The temporary repository roots a test wrote, removed after it. */
const hostTrees: Array<string> = [];

/**
 * Writes a flat environment the way SvelteKit 3 inlines it, through devalue's `uneval`: identifier keys bare, strings double-quoted with `<` escaped, `undefined` as `void 0`.
 *
 * @param env - The environment to write.
 * @returns The object literal.
 */
function kitEnvLiteral(env: Record<string, unknown>): string {
  const entries = Object.entries(env).map(([key, value]) => {
    const literal =
      typeof value === 'string'
        ? JSON.stringify(value).replaceAll('<', '\\u003C')
        : value === undefined
          ? 'void 0'
          : String(value);
    return `${/^[_$a-zA-Z][_$a-zA-Z0-9]*$/.test(key) ? key : JSON.stringify(key)}:${literal}`;
  });
  return `{${entries.join(',')}}`;
}

/** The document SvelteKit renders, with the env line written the way its renderer writes it. */
function servedPage({
  projectId = DEDICATED.publicProjectId,
  supabaseUrl = DEDICATED_URL,
  envLine
}: {
  projectId?: string | null;
  supabaseUrl?: unknown;
  envLine?: string;
} = {}): string {
  const env = {
    PUBLIC_DEBUG: undefined,
    PUBLIC_PROJECT_ID: projectId ?? undefined,
    PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'not-a-key',
    PUBLIC_SUPABASE_URL: supabaseUrl
  };
  const line = envLine ?? `\t\t\t\t\t\tenv: ${kitEnvLiteral(env)}`;
  const attribute = projectId === null ? '' : ` data-project-id="${projectId}"`;
  return [
    '<!doctype html>',
    '<html lang="en">',
    `<body${attribute}>`,
    '\t\t<script>',
    '\t\t\t{',
    '\t\t\t\t__sveltekit_x8y83y = {',
    '\t\t\t\t\t\tbase: new URL(".", location).pathname.slice(0, -1),',
    line,
    '\t\t\t\t\t};',
    '\t\t\t}',
    '\t\t</script>',
    '</body>',
    '</html>'
  ].join('\n');
}

/** A 200 health answer naming the given build. */
function healthAnswer(build: unknown = SHA): StubAnswer {
  return { status: 200, body: JSON.stringify({ status: 'ok', build }) };
}

function startStub({
  health = healthAnswer(),
  page = { status: 200, body: servedPage() }
}: {
  health?: StubAnswer;
  page?: StubAnswer;
} = {}): Promise<string> {
  const answer = (res: ServerResponse, value: StubAnswer, contentType: string): void => {
    if (value === 'hang') return;
    res.writeHead(value.status, { 'content-type': contentType });
    res.end(value.body);
  };
  return new Promise((resolve) => {
    server = createServer((req: IncomingMessage, res: ServerResponse) => {
      if (req.url === '/api/health') answer(res, health, 'application/json');
      else if (req.url === '/') answer(res, page, 'text/html');
      else answer(res, { status: 404, body: 'not found' }, 'text/plain');
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server?.address() as AddressInfo;
      resolve(`http://127.0.0.1:${port}`);
    });
  });
}

async function gate(
  baseURL: string,
  env: GateEnv = { SMOKE_EXPECTED_SHA: SHA },
  timeoutMs = 5000
): Promise<GateResult> {
  return runDeployedGate({ env, baseURL, repoRoot: REPO_ROOT, timeoutMs });
}

/** The names of the checks that failed, in order. */
function failedNames(result: GateResult): Array<string> {
  return result.checks.filter((check) => !check.pass).map((check) => check.name);
}

/** The line of one check, found by its name. */
function lineOf(result: GateResult, name: GateCheckName): string {
  return result.lines[result.checks.findIndex((check) => check.name === name)];
}

/** The observed value of one check, found by its name. */
function observedOf(checks: GateResult['checks'], name: GateCheckName): string {
  return checks.find((check) => check.name === name)?.observed ?? '(no such check)';
}

/** A second loopback server that answers every request with a redirect to the same path on `target`. */
const redirectors: Array<Server> = [];
function startRedirector(target: string): Promise<string> {
  return new Promise((resolve) => {
    const redirector = createServer((req: IncomingMessage, res: ServerResponse) => {
      res.writeHead(302, { location: `${target}${req.url ?? '/'}` });
      res.end();
    });
    redirectors.push(redirector);
    redirector.listen(0, '127.0.0.1', () => {
      const { port } = redirector.address() as AddressInfo;
      resolve(`http://127.0.0.1:${port}`);
    });
  });
}

/** A fetch that records every request and makes none. */
function recordingFetch(): { fetchImpl: typeof fetch; requested: Array<string> } {
  const requested: Array<string> = [];
  const fetchImpl = (async (input: string | URL | Request) => {
    requested.push(String(input));
    throw new Error('no request is made in this test');
  }) as typeof fetch;
  return { fetchImpl, requested };
}

afterEach(async () => {
  for (const dir of hostTrees.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
  const current = server;
  server = null;
  for (const open of [...(current ? [current] : []), ...redirectors.splice(0)]) {
    open.closeAllConnections();
    await new Promise<void>((resolve) => open.close(() => resolve()));
  }
});

describe('readDedicatedTarget', () => {
  it('reads the ref and the project id of the committed tfvars', () => {
    expect(DEDICATED).toEqual({
      projectRef: 'cofbsatfrdysyphajsky',
      publicProjectId: '00000000-0000-0000-0000-000000000001'
    });
  });
});

describe('runDeployedGate against a stub target', () => {
  it('passes all five checks, in order, against the dedicated identity', async () => {
    const result = await gate(await startStub());
    expect(result.checks.map((check) => check.name)).toEqual([...GATE_CHECK_ORDER]);
    expect(GATE_CHECK_ORDER).toEqual(['privileged-credentials-absent', 'origin', 'sha', 'ref', 'project-id']);
    expect(result.lines).toEqual([
      'PASS privileged-credentials-absent',
      'PASS origin',
      'PASS sha',
      'PASS ref',
      'PASS project-id'
    ]);
    expect(result.failed).toBe(0);
    expect(result.dedicated).toEqual(DEDICATED);
  });

  it('fails only the sha check when the expected commit differs from the served build', async () => {
    const result = await gate(await startStub(), { SMOKE_EXPECTED_SHA: OTHER_SHA });
    expect(result.failed).toBe(1);
    expect(failedNames(result)).toEqual(['sha']);
    expect(lineOf(result, 'sha').startsWith(`FAIL sha: observed ${SHA}, expected ${OTHER_SHA}`)).toBe(true);
    expect(result.lines.filter((line) => line.startsWith('PASS '))).toEqual([
      'PASS privileged-credentials-absent',
      'PASS origin',
      'PASS ref',
      'PASS project-id'
    ]);
  });

  it('fails only the ref check when the page names a made-up ref', async () => {
    const page = { status: 200, body: servedPage({ supabaseUrl: 'https://aaaaaaaaaaaaaaaaaaaa.supabase.co' }) };
    const result = await gate(await startStub({ page }));
    expect(failedNames(result)).toEqual(['ref']);
    expect(result.failed).toBe(1);
  });

  it('fails only the project-id check when the page carries another project id', async () => {
    const page = { status: 200, body: servedPage({ projectId: '00000000-0000-0000-0000-0000000000ff' }) };
    const result = await gate(await startStub({ page }));
    expect(failedNames(result)).toEqual(['project-id']);
    expect(result.failed).toBe(1);
  });

  it('fails only the privileged-credentials-absent check when the secret key is set, naming the variable and not its value', async () => {
    const result = await gate(await startStub(), {
      SMOKE_EXPECTED_SHA: SHA,
      SUPABASE_SECRET_KEY: MADE_UP_KEY_VALUE
    });
    expect(failedNames(result)).toEqual(['privileged-credentials-absent']);
    expect(lineOf(result, 'privileged-credentials-absent')).toContain('SUPABASE_SECRET_KEY');
    expect(lineOf(result, 'privileged-credentials-absent')).not.toContain(MADE_UP_KEY_VALUE);
  });
});

describe('gateFailureMessage', () => {
  it('heads the message with the failure count and indents each FAIL line', async () => {
    const result = await gate(await startStub(), { SMOKE_EXPECTED_SHA: OTHER_SHA });
    const message = gateFailureMessage(result);
    expect(message.startsWith('DEPLOYED SMOKE GATE FAILED — 1 of 5 checks failed')).toBe(true);
    const failLine = lineOf(result, 'sha');
    expect(message).toContain(`\n  ${failLine}`);
    expect(message.split('\n').filter((line) => /^(PASS|FAIL) /.test(line))).toEqual([]);
  });
});

describe('the ref check fails closed', () => {
  it.each([
    ['a made-up ref', 'https://aaaaaaaaaaaaaaaaaaaa.supabase.co'],
    ['the deleted throwaway project', 'https://begckvkapaopoztbreqc.supabase.co'],
    ['the local stack by address', 'http://127.0.0.1:54321'],
    ['the local stack by name', 'http://localhost:54321'],
    ['the ref under a foreign domain', 'https://cofbsatfrdysyphajsky.supabase.co.evil.example'],
    ['the ref as user info of a foreign host', 'https://cofbsatfrdysyphajsky.supabase.co@evil.example'],
    ['a port', 'https://cofbsatfrdysyphajsky.supabase.co:8443'],
    ['plain http', 'http://cofbsatfrdysyphajsky.supabase.co'],
    ['a path', 'https://cofbsatfrdysyphajsky.supabase.co/rest/v1'],
    ['a query', 'https://cofbsatfrdysyphajsky.supabase.co/?x=1'],
    ['a host outside supabase.co', 'https://evil.example'],
    ['two labels before supabase.co', 'https://a.cofbsatfrdysyphajsky.supabase.co'],
    ['a numeric value', 54321],
    ['a value that is not a URL', 'not a url']
  ])('refuses %s', async (_label, supabaseUrl) => {
    const page = { status: 200, body: servedPage({ supabaseUrl }) };
    const result = await gate(await startStub({ page }));
    expect(failedNames(result)).toEqual(['ref']);
  });

  it.each([
    ['a document with no env line', ''],
    ['env: null', '\t\t\t\t\t\tenv: null,'],
    ['an env line that is not JSON', '\t\t\t\t\t\tenv: {PUBLIC_SUPABASE_URL: nope},'],
    [
      'an env object without PUBLIC_SUPABASE_URL',
      `\t\t\t\t\t\tenv: ${JSON.stringify({ PUBLIC_PROJECT_ID: '00000000-0000-0000-0000-000000000001' })},`
    ],
    [
      'a SvelteKit 3 env object without PUBLIC_SUPABASE_URL',
      `\t\t\t\t\t\tenv: ${kitEnvLiteral({ PUBLIC_PROJECT_ID: DEDICATED.publicProjectId })}`
    ],
    ['PUBLIC_SUPABASE_URL served as undefined', `\t\t\t\t\t\tenv: ${kitEnvLiteral({ PUBLIC_SUPABASE_URL: undefined })}`]
  ])('refuses %s', async (_label, envLine) => {
    const page = { status: 200, body: servedPage({ envLine }) };
    const result = await gate(await startStub({ page }));
    expect(failedNames(result)).toEqual(['ref']);
  });

  it('accepts the dedicated URL with a trailing slash', async () => {
    const page = { status: 200, body: servedPage({ supabaseUrl: `${DEDICATED_URL}/` }) };
    const result = await gate(await startStub({ page }));
    expect(result.failed).toBe(0);
  });

  it.each([
    ['no env block', null, '(no readable env block in the served document)'],
    ['no URL in the block', {}, '(PUBLIC_SUPABASE_URL absent from the env block)'],
    ['a numeric URL', { PUBLIC_SUPABASE_URL: 1 }, '(PUBLIC_SUPABASE_URL is not a string)'],
    ['an unparsable URL', { PUBLIC_SUPABASE_URL: 'not a url' }, '(unparsable URL: not a url)'],
    [
      'a foreign shape',
      { PUBLIC_SUPABASE_URL: 'http://localhost:54321' },
      'http://localhost:54321 (not https://<ref>.supabase.co)'
    ]
  ])('names why no ref was read from %s', (_label, env, observed) => {
    expect(servedSupabaseRef(env)).toEqual({ ref: null, observed });
  });

  it('reads no env from an array or a missing line', () => {
    expect(extractServedEnv('\tenv: [{}],')).toBeNull();
    expect(extractServedEnv('<html></html>')).toBeNull();
    expect(extractServedEnv(`\tenv: ${JSON.stringify({ PUBLIC_SUPABASE_URL: DEDICATED_URL })}`)).toEqual({
      PUBLIC_SUPABASE_URL: DEDICATED_URL
    });
  });
});

describe('the env line as SvelteKit 3 serves it', () => {
  /** The line as staging serves it from SvelteKit 3.4, with a made-up publishable key. */
  const stagingLine = [
    '\t\t\t\t\t\tenv: {PUBLIC_DEBUG:void 0,',
    'PUBLIC_IDENTITY_PROVIDER_CLIENT_ID:"urn:my:application:identifier:498295",PUBLIC_IDENTITY_PROVIDER_TYPE:"idura-ftn",',
    `PUBLIC_LOG_LEVEL:"warn",PUBLIC_PROJECT_ID:"${DEDICATED.publicProjectId}",`,
    `PUBLIC_SUPABASE_PUBLISHABLE_KEY:"sb_publishable_made-up",PUBLIC_SUPABASE_URL:"${DEDICATED_URL}"}`
  ].join('');

  it('reads the staging line', () => {
    expect(extractServedEnv(`<script>\n${stagingLine}\n</script>`)).toEqual({
      PUBLIC_DEBUG: undefined,
      PUBLIC_IDENTITY_PROVIDER_CLIENT_ID: 'urn:my:application:identifier:498295',
      PUBLIC_IDENTITY_PROVIDER_TYPE: 'idura-ftn',
      PUBLIC_LOG_LEVEL: 'warn',
      PUBLIC_PROJECT_ID: DEDICATED.publicProjectId,
      PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_made-up',
      PUBLIC_SUPABASE_URL: DEDICATED_URL
    });
  });

  it('passes the gate on the staging line', async () => {
    const page = { status: 200, body: servedPage({ envLine: stagingLine }) };
    const result = await gate(await startStub({ page }));
    expect(result.failed).toBe(0);
    expect(lineOf(result, 'ref')).toBe('PASS ref');
  });

  it('fails only the ref check when the staging line names another project', async () => {
    const page = {
      status: 200,
      body: servedPage({ envLine: stagingLine.replace(DEDICATED_URL, 'https://aaaaaaaaaaaaaaaaaaaa.supabase.co') })
    };
    const result = await gate(await startStub({ page }));
    expect(failedNames(result)).toEqual(['ref']);
  });

  it('reads quoted keys, escaped strings, null and booleans', () => {
    expect(
      extractServedEnv('\tenv: {"PUBLIC-X":"a\\u003Cb\\"c\\\\d\\n",PUBLIC_A:null,PUBLIC_B:true,PUBLIC_C:false}')
    ).toEqual({ 'PUBLIC-X': 'a<b"c\\d\n', PUBLIC_A: null, PUBLIC_B: true, PUBLIC_C: false });
    expect(extractServedEnv('\tenv: {}')).toEqual({});
  });

  it.each([
    ['a bare identifier as a value', '{PUBLIC_SUPABASE_URL:nope}'],
    ['a call as a value', `{PUBLIC_SUPABASE_URL:(()=>"${DEDICATED_URL}")()}`],
    ['a template literal', `{PUBLIC_SUPABASE_URL:\`${DEDICATED_URL}\`}`],
    ['a single-quoted string', `{PUBLIC_SUPABASE_URL:'${DEDICATED_URL}'}`],
    ['a concatenation', `{PUBLIC_SUPABASE_URL:"${DEDICATED_URL}"+""}`],
    ['a key given twice', `{PUBLIC_SUPABASE_URL:"${DEDICATED_URL}",PUBLIC_SUPABASE_URL:"${DEDICATED_URL}"}`],
    ['a __proto__ key', `{__proto__:null,PUBLIC_SUPABASE_URL:"${DEDICATED_URL}"}`],
    ['a trailing comma', `{PUBLIC_SUPABASE_URL:"${DEDICATED_URL}",}`],
    ['a missing comma', `{PUBLIC_A:"x" PUBLIC_SUPABASE_URL:"${DEDICATED_URL}"}`],
    ['text after the object', `{PUBLIC_SUPABASE_URL:"${DEDICATED_URL}"};alert(1);{}`],
    ['a raw tab in a string', `{PUBLIC_SUPABASE_URL:"${DEDICATED_URL}\t"}`]
  ])('reads no env from %s', (_label, literal) => {
    expect(extractServedEnv(`\t\t\t\t\t\tenv: ${literal}`)).toBeNull();
  });

  it('names the unreadable block when the ref check reads none', async () => {
    const page = { status: 200, body: servedPage({ envLine: '\t\t\t\t\t\tenv: {PUBLIC_SUPABASE_URL:nope}' }) };
    const result = await gate(await startStub({ page }));
    expect(lineOf(result, 'ref')).toContain('(no readable env block in the served document)');
  });
});

describe('no input widens the ref', () => {
  const foreignRef = 'aaaaaaaaaaaaaaaaaaaa';
  const foreignUrl = `https://${foreignRef}.supabase.co`;
  const foreignId = '00000000-0000-0000-0000-0000000000aa';
  const crowded: GateEnv = {
    SMOKE_EXPECTED_SHA: SHA,
    SUPABASE_URL: foreignUrl,
    PUBLIC_SUPABASE_URL: foreignUrl,
    SMOKE_BASE_URL: foreignUrl,
    SMOKE_EXPECTED_REF: foreignRef,
    SUPABASE_REF: foreignRef,
    DEDICATED_REF: foreignRef,
    SMOKE_PROJECT_REF: foreignRef,
    PROJECT_REF: foreignRef,
    SUPABASE_PROJECT_REF: foreignRef,
    SMOKE_SUPABASE_URL: foreignUrl,
    TF_VAR_project_ref: foreignRef,
    EXPECTED_SUPABASE_URL: foreignUrl,
    PUBLIC_PROJECT_ID: foreignId,
    SMOKE_EXPECTED_PROJECT_ID: foreignId,
    SUPABASE_PROJECT_ID: foreignId,
    TF_VAR_public_project_id: foreignId
  };

  it('still refuses a foreign ref when every input names it', async () => {
    const page = { status: 200, body: servedPage({ supabaseUrl: foreignUrl }) };
    const result = await gate(await startStub({ page }), crowded);
    expect(failedNames(result)).toEqual(['ref']);
    expect(result.dedicated).toEqual(DEDICATED);
  });

  it('gives the same checks for a crowded environment as for the expected commit alone', async () => {
    const baseURL = await startStub();
    const crowdedResult = await gate(baseURL, crowded);
    const plainResult = await gate(baseURL, { SMOKE_EXPECTED_SHA: SHA });
    expect(crowdedResult.checks).toEqual(plainResult.checks);
    expect(plainResult.failed).toBe(0);
  });
});

describe('the project-id check', () => {
  it.each([
    ['an absent attribute', null, '(attribute absent)'],
    ['the unsubstituted placeholder', '%projectId%', '(unsubstituted %projectId% placeholder)'],
    ['another project id', '00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000e2']
  ])('refuses %s', async (_label, projectId, observed) => {
    const page = { status: 200, body: servedPage({ projectId }) };
    const result = await gate(await startStub({ page }));
    expect(failedNames(result)).toEqual(['project-id']);
    expect(observedOf(result.checks, 'project-id')).toBe(observed);
  });

  it('accepts the dedicated id in upper case', async () => {
    const page = { status: 200, body: servedPage({ projectId: DEDICATED.publicProjectId.toUpperCase() }) };
    const result = await gate(await startStub({ page }));
    expect(result.failed).toBe(0);
  });
});

describe('the sha check', () => {
  const notFullSha = '(SMOKE_EXPECTED_SHA is not a full 40-hex commit id)';

  it.each([
    ['unset', undefined],
    ['empty', ''],
    ['39 characters', SHA.slice(0, 39)],
    ['41 characters', `${SHA}0`],
    ['upper case', SHA.toUpperCase()]
  ])('refuses an expected commit that is %s', async (_label, expectedSha) => {
    const result = await gate(await startStub(), { SMOKE_EXPECTED_SHA: expectedSha });
    expect(failedNames(result)).toEqual(['sha']);
    expect(lineOf(result, 'sha')).toBe(`FAIL sha: observed ${SHA}, expected ${notFullSha}`);
  });

  it.each([
    ['status 500', { status: 500, body: JSON.stringify({ build: SHA }) }, '(status 500)'],
    ['a body that is not JSON', { status: 200, body: 'not json' }, '(body is not JSON)'],
    ['JSON without build', { status: 200, body: JSON.stringify({ status: 'ok' }) }, '(no build field)'],
    ['a numeric build', healthAnswer(7), '(no build field)']
  ])('refuses a health answer with %s', async (_label, health, reason) => {
    const result = await gate(await startStub({ health }));
    expect(failedNames(result)).toEqual(['sha']);
    expect(lineOf(result, 'sha')).toBe(`FAIL sha: observed ${reason}, expected ${SHA}`);
  });
});

describe('the privileged-credentials-absent check', () => {
  it.each([
    [{ SUPABASE_SERVICE_ROLE_KEY: MADE_UP_KEY_VALUE }, 'SUPABASE_SERVICE_ROLE_KEY is set (value withheld)'],
    [{ SUPABASE_SECRET_KEY: MADE_UP_KEY_VALUE }, 'SUPABASE_SECRET_KEY is set (value withheld)'],
    [{ SUPABASE_ACCESS_TOKEN: MADE_UP_KEY_VALUE }, 'SUPABASE_ACCESS_TOKEN is set (value withheld)'],
    [{ SUPABASE_DB_PASSWORD: MADE_UP_KEY_VALUE }, 'SUPABASE_DB_PASSWORD is set (value withheld)'],
    [{ TF_VAR_database_password: MADE_UP_KEY_VALUE }, 'TF_VAR_database_password is set (value withheld)'],
    [{ PGPASSWORD: MADE_UP_KEY_VALUE }, 'PGPASSWORD is set (value withheld)'],
    [
      { SUPABASE_SERVICE_ROLE_KEY: MADE_UP_KEY_VALUE, SUPABASE_SECRET_KEY: MADE_UP_KEY_VALUE },
      'SUPABASE_SERVICE_ROLE_KEY is set (value withheld), SUPABASE_SECRET_KEY is set (value withheld)'
    ]
  ])('refuses %o without printing the value', async (keys, observed) => {
    const result = await gate(await startStub(), { SMOKE_EXPECTED_SHA: SHA, ...keys });
    expect(failedNames(result)).toEqual(['privileged-credentials-absent']);
    expect(lineOf(result, 'privileged-credentials-absent')).toBe(
      `FAIL privileged-credentials-absent: observed ${observed}, expected unset`
    );
    expect(JSON.stringify(result)).not.toContain(MADE_UP_KEY_VALUE);
    expect(gateFailureMessage(result)).not.toContain(MADE_UP_KEY_VALUE);
  });

  it('passes a key variable that is empty or blank', async () => {
    const result = await gate(await startStub(), {
      SMOKE_EXPECTED_SHA: SHA,
      SUPABASE_SERVICE_ROLE_KEY: '',
      SUPABASE_SECRET_KEY: '  \t',
      SUPABASE_ACCESS_TOKEN: '',
      PGPASSWORD: ' '
    });
    expect(result.failed).toBe(0);
  });
});

describe('every check is evaluated', () => {
  it('reports the four failures in order when every check but origin fails', async () => {
    const page = {
      status: 200,
      body: servedPage({
        supabaseUrl: 'https://begckvkapaopoztbreqc.supabase.co',
        projectId: '00000000-0000-0000-0000-0000000000e2'
      })
    };
    const result = await gate(await startStub({ page }), { SUPABASE_SERVICE_ROLE_KEY: MADE_UP_KEY_VALUE });
    expect(result.failed).toBe(4);
    expect(result.lines.map((line) => line.split(':')[0])).toEqual([
      'FAIL privileged-credentials-absent',
      'PASS origin',
      'FAIL sha',
      'FAIL ref',
      'FAIL project-id'
    ]);
    expect(gateFailureMessage(result).startsWith('DEPLOYED SMOKE GATE FAILED — 4 of 5 checks failed')).toBe(true);
  });

  it('evaluates a failed page request without a thrown error', () => {
    const checks = evaluateGate({
      env: { SMOKE_EXPECTED_SHA: SHA },
      baseURL: STAGING_ORIGIN,
      health: { status: 200, body: JSON.stringify({ build: SHA }), url: `${STAGING_ORIGIN}/api/health` },
      page: { error: 'refused' },
      dedicated: DEDICATED
    });
    expect(checks.map((check) => check.pass)).toEqual([true, true, true, false, false]);
    expect(observedOf(checks, 'ref')).toBe('(request to / failed: refused)');
  });
});

describe('an unreachable target', () => {
  it('fails the three checks that need the target when nothing listens', async () => {
    const probe = createServer();
    const port = await new Promise<number>((resolve) =>
      probe.listen(0, '127.0.0.1', () => resolve((probe.address() as AddressInfo).port))
    );
    await new Promise<void>((resolve) => probe.close(() => resolve()));
    const result = await gate(`http://127.0.0.1:${port}`);
    expect(failedNames(result)).toEqual(['sha', 'ref', 'project-id']);
    expect(observedOf(result.checks, 'sha')).toContain('request to /api/health failed');
  });

  it('fails the page checks when the page never answers', async () => {
    const result = await gate(await startStub({ page: 'hang' }), { SMOKE_EXPECTED_SHA: SHA }, 200);
    expect(failedNames(result)).toEqual(['ref', 'project-id']);
    expect(observedOf(result.checks, 'ref')).toContain('failed');
    expect(observedOf(result.checks, 'project-id')).toContain('failed');
  });
});

describe('the origin check', () => {
  const originExpected =
    'an https origin, or http on a loopback host, with no user info, that answers /api/health and / itself';

  /** The two documents a target at `origin` serves when it passes every other check. */
  function servedFrom(origin: string): { health: FetchedDocument; page: FetchedDocument } {
    return {
      health: { status: 200, body: JSON.stringify({ build: SHA }), url: `${origin}/api/health` },
      page: { status: 200, body: servedPage(), url: `${origin}/` }
    };
  }

  function evaluate(baseURL: string, documents = servedFrom(new URL(baseURL).origin)): GateResult['checks'] {
    return evaluateGate({ env: { SMOKE_EXPECTED_SHA: SHA }, baseURL, ...documents, dedicated: DEDICATED });
  }

  it.each([
    ['the dedicated https origin', STAGING_ORIGIN],
    ['an https origin with a path', `${STAGING_ORIGIN}/en`],
    ['http on 127.0.0.1', 'http://127.0.0.1:3186'],
    ['http on localhost', 'http://localhost:5173'],
    ['http on the IPv6 loopback', 'http://[::1]:3186']
  ])('accepts %s', (_label, baseURL) => {
    expect(evaluate(baseURL).every((check) => check.pass)).toBe(true);
  });

  it.each([
    ['plain http on a public host', 'http://staging.openvaa.org', 'http://staging.openvaa.org'],
    ['plain http on another loopback address', 'http://127.0.0.2:3186', 'http://127.0.0.2:3186'],
    ['a scheme that is not http', 'ftp://staging.openvaa.org', 'ftp://staging.openvaa.org']
  ])('refuses %s, and only the origin check', (_label, baseURL, origin) => {
    const checks = evaluate(baseURL, servedFrom(origin));
    expect(checks.filter((check) => !check.pass).map((check) => check.name)).toEqual(['origin']);
    expect(observedOf(checks, 'origin')).toBe(`${origin} (not https, and not http on a loopback host)`);
    expect(checks.find((check) => check.name === 'origin')?.expected).toBe(originExpected);
  });

  it('accepts a redirect that stays on the origin', () => {
    const documents = {
      health: { status: 200, body: JSON.stringify({ build: SHA }), url: `${STAGING_ORIGIN}/api/health` },
      page: { status: 200, body: servedPage(), url: `${STAGING_ORIGIN}/en` }
    };
    expect(evaluate(STAGING_ORIGIN, documents).every((check) => check.pass)).toBe(true);
  });

  it('fails every check that read a document answered from another origin', () => {
    const elsewhere = 'https://elsewhere.example';
    const documents = {
      health: { status: 200, body: JSON.stringify({ build: SHA }), url: `${elsewhere}/api/health` },
      page: { status: 200, body: servedPage(), url: `${STAGING_ORIGIN}/` }
    };
    const checks = evaluate(STAGING_ORIGIN, documents);
    expect(checks.filter((check) => !check.pass).map((check) => check.name)).toEqual(['origin', 'sha']);
    expect(observedOf(checks, 'origin')).toBe(`${STAGING_ORIGIN}; /api/health answered from ${elsewhere}`);
    expect(observedOf(checks, 'sha')).toBe(
      `(request to /api/health failed: answered from another origin, ${elsewhere})`
    );
  });

  it('refuses a target that redirects to the dedicated deployment, on every check that read it', async () => {
    const dedicatedStub = await startStub();
    const front = await startRedirector(dedicatedStub);
    const result = await gate(front);
    expect(failedNames(result)).toEqual(['origin', 'sha', 'ref', 'project-id']);
    expect(lineOf(result, 'origin')).toBe(
      `FAIL origin: observed ${front}; /api/health answered from ${dedicatedStub}; / answered from ${dedicatedStub}, expected ${originExpected}`
    );
  });

  it('passes the stub target, answered from its own origin', async () => {
    const result = await gate(await startStub());
    expect(lineOf(result, 'origin')).toBe('PASS origin');
  });
});

describe('a base URL the gate cannot request', () => {
  it.each([
    ['no scheme', 'staging.openvaa.org', '(not an absolute URL: staging.openvaa.org)'],
    ['an empty string', '', '(not an absolute URL: )'],
    ['spaces', 'https://staging openvaa org', '(not an absolute URL: https://staging openvaa org)']
  ])(
    'fails every check that needs the target, with no request and no thrown error, for %s',
    async (_label, baseURL, observed) => {
      const { fetchImpl, requested } = recordingFetch();
      const result = await runDeployedGate({
        env: { SMOKE_EXPECTED_SHA: SHA },
        baseURL,
        repoRoot: REPO_ROOT,
        fetchImpl
      });
      expect(requested).toEqual([]);
      expect(failedNames(result)).toEqual(['origin', 'sha', 'ref', 'project-id']);
      expect(observedOf(result.checks, 'origin')).toBe(observed);
      expect(observedOf(result.checks, 'sha')).toBe(
        '(request to /api/health failed: not requested, the origin check refused the base URL)'
      );
      expect(gateFailureMessage(result).startsWith('DEPLOYED SMOKE GATE FAILED — 4 of 5 checks failed')).toBe(true);
    }
  );

  it('withholds user info in the base URL and requests nothing', async () => {
    const madeUpSecret = 'made-up-userinfo-secret';
    const { fetchImpl, requested } = recordingFetch();
    const result = await runDeployedGate({
      env: { SMOKE_EXPECTED_SHA: SHA },
      baseURL: httpsWithUserInfo(`someone:${madeUpSecret}`, 'staging.openvaa.org'),
      repoRoot: REPO_ROOT,
      fetchImpl
    });
    expect(requested).toEqual([]);
    expect(observedOf(result.checks, 'origin')).toBe('(the base URL carries user info, value withheld)');
    expect(JSON.stringify(result)).not.toContain(madeUpSecret);
    expect(gateFailureMessage(result)).not.toContain(madeUpSecret);
  });
});

describe('gateTargetLine', () => {
  it('names a base URL without user info as given', () => {
    expect(gateTargetLine(STAGING_ORIGIN)).toBe('DEPLOYED SMOKE GATE https://staging.openvaa.org');
  });

  it.each([
    ['a user and a password', httpsWithUserInfo('someone:made-up-userinfo-secret', 'staging.openvaa.org')],
    ['a password alone', httpsWithUserInfo(':made-up-userinfo-secret', 'staging.openvaa.org')],
    ['a user alone', 'https://made-up-userinfo-secret@staging.openvaa.org']
  ])('withholds user info made of %s', (_label, baseURL) => {
    const line = gateTargetLine(baseURL);
    expect(line).toBe('DEPLOYED SMOKE GATE https://staging.openvaa.org/ (user info withheld)');
    expect(line).not.toContain('made-up-userinfo-secret');
    expect(line).not.toContain('someone');
  });

  it.each([
    ['no scheme', 'made-up-userinfo-secret@staging.openvaa.org'],
    ['a space in the host', httpsWithUserInfo('someone:made-up-userinfo-secret', 'staging openvaa.org')]
  ])('does not print a value with %s that is not an absolute URL', (_label, baseURL) => {
    expect(gateTargetLine(baseURL)).toBe('DEPLOYED SMOKE GATE (not an absolute URL, value withheld)');
  });
});

describe('readPublicOrigin', () => {
  it('reads the origin of the committed tfvars', () => {
    expect(readPublicOrigin(fs.readFileSync(path.join(REPO_ROOT, STAGING_TFVARS), 'utf8'), STAGING_TFVARS)).toBe(
      STAGING_ORIGIN
    );
  });

  it.each([
    ['a missing key', 'project_ref = "cofbsatfrdysyphajsky"'],
    ['plain http', 'public_origin = "http://staging.openvaa.org"'],
    ['a trailing slash', 'public_origin = "https://staging.openvaa.org/"'],
    ['a path', 'public_origin = "https://staging.openvaa.org/en"'],
    ['a repeated key', 'public_origin = "https://a.example"\npublic_origin = "https://b.example"']
  ])('throws on %s', (_label, text) => {
    expect(() => readPublicOrigin(text, OTHER_TFVARS)).toThrow(OTHER_TFVARS);
  });
});

describe('requireCredentialOrigin', () => {
  it.each([
    ['the dedicated origin', STAGING_ORIGIN],
    ['the dedicated origin with a trailing slash', `${STAGING_ORIGIN}/`]
  ])('accepts %s', (_label, baseURL) => {
    expect(() => requireCredentialOrigin(baseURL, REPO_ROOT, 'staging')).not.toThrow();
  });

  it.each([
    ['a local build', 'http://127.0.0.1:3186', 'http://127.0.0.1:3186'],
    ['a local dev server', 'http://localhost:5173', 'http://localhost:5173'],
    ['plain http on the dedicated host', 'http://staging.openvaa.org', 'http://staging.openvaa.org'],
    ['another port', 'https://staging.openvaa.org:8443', 'https://staging.openvaa.org:8443'],
    [
      'the host under a foreign domain',
      'https://staging.openvaa.org.evil.example',
      'https://staging.openvaa.org.evil.example'
    ],
    ['a foreign host', 'https://evil.example', 'https://evil.example'],
    ['no base URL', undefined, '(none)'],
    ['a value that is not a URL', 'staging.openvaa.org', '(not an absolute URL)']
  ])('refuses %s before any page action', (_label, baseURL, origin) => {
    expect(() => requireCredentialOrigin(baseURL, REPO_ROOT, 'staging')).toThrow(
      `SMOKE TARGET REFUSED: the contestant's credentials are sent only to ${STAGING_ORIGIN}, public_origin of ${STAGING_TFVARS}; the base URL's origin is ${origin}`
    );
  });

  it('names the missing tfvars of an unknown deployment', () => {
    expect(() => requireCredentialOrigin(STAGING_ORIGIN, REPO_ROOT, 'nosuchkey')).toThrow(
      'infra/envs/nosuchkey/supabase/terraform.tfvars'
    );
  });
});

describe('readDedicatedTarget refusals', () => {
  const ref = 'project_ref     = "cofbsatfrdysyphajsky"';
  const id = 'public_project_id = "00000000-0000-0000-0000-000000000001"';

  it.each([
    ['a missing project_ref', [id]],
    ['a missing public_project_id', [ref]],
    ['a repeated key', [ref, ref, id]],
    ['a ref of 19 characters', ['project_ref = "cofbsatfrdysyphajsk"', id]],
    ['an upper-case ref', ['project_ref = "COFBSATFRDYSYPHAJSKY"', id]],
    ['a non-canonical id', [ref, 'public_project_id = "00000000000000000000000000000001"']],
    ['an upper-case id', [ref, 'public_project_id = "0000000A-0000-0000-0000-000000000001"']]
  ])('throws on %s', (_label, lines) => {
    expect(() => readDedicatedTarget(lines.join('\n'), OTHER_TFVARS)).toThrow(OTHER_TFVARS);
  });

  it('ignores a commented-out line', () => {
    const text = ['# project_ref = "aaaaaaaaaaaaaaaaaaaa"', '// project_ref = "bbbbbbbbbbbbbbbbbbbb"', ref, id].join(
      '\n'
    );
    expect(readDedicatedTarget(text, STAGING_TFVARS)).toEqual(DEDICATED);
  });
});

describe('assertSmokeProjects', () => {
  it('passes one project named deployed-smoke', () => {
    expect(() => assertSmokeProjects([{ name: 'deployed-smoke', testMatch: /\.smoke\.ts$/ }])).not.toThrow();
  });

  it.each([
    ['no project', []],
    ['two projects', [{ name: 'deployed-smoke' }, { name: 'deployed-smoke' }]],
    ['another name', [{ name: 'chromium' }]],
    ['a dependency', [{ name: 'deployed-smoke', dependencies: ['x'] }]],
    ['a teardown', [{ name: 'deployed-smoke', teardown: 'x' }]],
    ['a name holding setup', [{ name: 'deployed-smoke-Setup' }]],
    ['a testMatch holding teardown', [{ name: 'deployed-smoke', testMatch: /base\.teardown\.ts/ }]]
  ])('refuses %s', (_label, projects) => {
    expect(() => assertSmokeProjects(projects)).toThrow(/^DEPLOYED SMOKE CONFIG REFUSED: /);
  });

  it('names the offending project', () => {
    expect(() => assertSmokeProjects([{ name: 'deployed-smoke', dependencies: ['data-setup-base'] }])).toThrow(
      'deployed-smoke'
    );
  });
});

describe('requireSmokeInputs', () => {
  const names = ['SMOKE_CONTESTANT_EMAIL', 'SMOKE_CONTESTANT_PASSWORD'];
  const missingBoth =
    'SMOKE INPUT MISSING: SMOKE_CONTESTANT_EMAIL, SMOKE_CONTESTANT_PASSWORD (read from the environment only, never printed)';

  it('returns the named values when set', () => {
    expect(
      requireSmokeInputs(names, {
        SMOKE_CONTESTANT_EMAIL: 'made-up-address',
        SMOKE_CONTESTANT_PASSWORD: 'made-up-word'
      })
    ).toEqual({ SMOKE_CONTESTANT_EMAIL: 'made-up-address', SMOKE_CONTESTANT_PASSWORD: 'made-up-word' });
  });

  it.each([
    ['unset', {}],
    ['blank', { SMOKE_CONTESTANT_EMAIL: '', SMOKE_CONTESTANT_PASSWORD: '  ' }]
  ])('names every missing input when they are %s', (_label, env) => {
    expect(() => requireSmokeInputs(names, env)).toThrow(missingBoth);
  });

  it('holds no value in its message', () => {
    expect(() => requireSmokeInputs(names, { SMOKE_CONTESTANT_PASSWORD: 'made-up-word' })).toThrow(
      /^SMOKE INPUT MISSING: SMOKE_CONTESTANT_EMAIL \(/
    );
    let message = '';
    try {
      requireSmokeInputs(names, { SMOKE_CONTESTANT_PASSWORD: 'made-up-word' });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).not.toContain('made-up-word');
  });
});

describe('readSmokeAccessCallerMax', () => {
  it.each([
    ['unset', {}],
    ['blank', { SMOKE_ACCESS_CALLER_MAX: '  ' }]
  ])('defaults to 30 when it is %s', (_label, env) => {
    expect(readSmokeAccessCallerMax(env)).toBe(30);
  });

  it.each([
    ['1', 1],
    ['30', 30],
    [' 120 ', 120],
    ['999999999', 999999999]
  ])('reads %j as %d', (value, expected) => {
    expect(readSmokeAccessCallerMax({ SMOKE_ACCESS_CALLER_MAX: value })).toBe(expected);
  });

  it.each(['0', '-5', '030', '2.5', '1e3', '30abc', 'thirty', '99999999999999999999'])('refuses %j', (value) => {
    expect(() => readSmokeAccessCallerMax({ SMOKE_ACCESS_CALLER_MAX: value })).toThrow(
      `SMOKE INPUT INVALID: SMOKE_ACCESS_CALLER_MAX must be a whole number of at least 1, got ${JSON.stringify(value)}`
    );
  });
});

describe('readSmokeDeployment', () => {
  it.each([
    ['unset', {}],
    ['blank', { SMOKE_DEPLOYMENT: '  ' }],
    ['padded', { SMOKE_DEPLOYMENT: ' staging ' }]
  ])('reads staging when it is %s', (_label, env) => {
    expect(readSmokeDeployment(env)).toBe('staging');
    expect(DEFAULT_SMOKE_DEPLOYMENT).toBe('staging');
  });

  it.each(['other', 'nuorten-2027', 'abcdefghijklmno'])('reads %j', (value) => {
    expect(readSmokeDeployment({ SMOKE_DEPLOYMENT: value })).toBe(value);
  });

  it.each(['Bad_Key', 'abcdefghijklmnop', '1staging', '../staging', 'staging/x', 'stag.ing', '-staging'])(
    'refuses %j',
    (value) => {
      expect(() => readSmokeDeployment({ SMOKE_DEPLOYMENT: value })).toThrow(
        `SMOKE INPUT INVALID: SMOKE_DEPLOYMENT must be a deployment key of lower-case letters, digits and hyphens, at most 15 characters, got ${JSON.stringify(value)}`
      );
    }
  );
});

describe('dedicatedSupabaseTfvars', () => {
  it("names a deployment's Supabase tfvars relative to the repository root", () => {
    expect(dedicatedSupabaseTfvars('staging')).toBe(STAGING_TFVARS);
    expect(dedicatedSupabaseTfvars('other')).toBe(OTHER_TFVARS);
  });
});

describe('smokeBaseUrl', () => {
  it('targets the public_origin of the default deployment when nothing is set', () => {
    expect(smokeBaseUrl({}, REPO_ROOT)).toBe(STAGING_ORIGIN);
    expect(smokeBaseUrl({ SMOKE_DEPLOYMENT: 'staging', SMOKE_BASE_URL: '' }, REPO_ROOT)).toBe(STAGING_ORIGIN);
  });

  it('takes SMOKE_BASE_URL when it is set', () => {
    expect(smokeBaseUrl({ SMOKE_BASE_URL: 'http://127.0.0.1:3186' }, REPO_ROOT)).toBe('http://127.0.0.1:3186');
  });

  it('names the missing tfvars of an unknown deployment', () => {
    expect(() => smokeBaseUrl({ SMOKE_DEPLOYMENT: 'nosuchkey' }, REPO_ROOT)).toThrow(
      'infra/envs/nosuchkey/supabase/terraform.tfvars'
    );
  });

  it('refuses a malformed deployment key before reading a file', () => {
    expect(() => smokeBaseUrl({ SMOKE_DEPLOYMENT: '../staging' }, REPO_ROOT)).toThrow('SMOKE INPUT INVALID');
  });
});

describe('runDeployedGate with SMOKE_DEPLOYMENT', () => {
  it('refuses an unknown deployment before any request, naming its tfvars', async () => {
    await expect(
      runDeployedGate({ env: { SMOKE_DEPLOYMENT: 'nosuchkey' }, baseURL: STAGING_ORIGIN, repoRoot: REPO_ROOT })
    ).rejects.toThrow('infra/envs/nosuchkey/supabase/terraform.tfvars');
  });
});

/** The committed deployment map, relative to the repository root. */
const DEPLOYMENT_MAP = 'infra/bootstrap/deployments.auto.tfvars.json';
/** A tenant zone and the allowance it gives, as a deployment that commits one would read. */
const ZONE = 'zone.example';
const ZONED: SmokeHostAllowance = { tenantZone: ZONE, publicOriginHost: 'staging.openvaa.org', centralLabel: 'admin' };
const UNZONED: SmokeHostAllowance = { ...ZONED, tenantZone: null };

/** Writes `files` into a new temporary repository root and returns it. */
function writeRepoTree(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deployed-target-'));
  hostTrees.push(dir);
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content);
  }
  return dir;
}

/** A repository root whose `zoned` deployment commits `ZONE` and the staging Supabase tfvars. */
function zonedRepo(extra: Record<string, string> = {}): string {
  return writeRepoTree({
    [DEPLOYMENT_MAP]: JSON.stringify({ deployments: { zoned: { domain: 'staging.openvaa.org', tenant_zone: ZONE } } }),
    'infra/envs/zoned/supabase/terraform.tfvars': fs.readFileSync(path.join(REPO_ROOT, STAGING_TFVARS), 'utf8'),
    ...extra
  });
}

describe('readSmokeHosts', () => {
  it.each([
    ['unset', {}],
    ['empty', { SMOKE_HOSTS: '' }],
    ['blank', { SMOKE_HOSTS: '  ' }]
  ])('reads no host when SMOKE_HOSTS is %s', (_label, env) => {
    expect(readSmokeHosts(env, ZONED)).toEqual([]);
  });

  it('reads a tenant host and the central host of the zone', () => {
    expect(readSmokeHosts({ SMOKE_HOSTS: 't1.zone.example,admin.zone.example' }, ZONED)).toEqual([
      { host: 't1.zone.example', kind: 'tenant' },
      { host: 'admin.zone.example', kind: 'central' }
    ]);
  });

  it('reads the host of public_origin as public, with and without a zone', () => {
    expect(readSmokeHosts({ SMOKE_HOSTS: 'staging.openvaa.org' }, ZONED)).toEqual([
      { host: 'staging.openvaa.org', kind: 'public' }
    ]);
    expect(readSmokeHosts({ SMOKE_HOSTS: 'staging.openvaa.org' }, UNZONED)).toEqual([
      { host: 'staging.openvaa.org', kind: 'public' }
    ]);
  });

  it('reads the central label the allowance names', () => {
    expect(
      readSmokeHosts({ SMOKE_HOSTS: 'central.zone.example,admin.zone.example' }, { ...ZONED, centralLabel: 'central' })
    ).toEqual([
      { host: 'central.zone.example', kind: 'central' },
      { host: 'admin.zone.example', kind: 'tenant' }
    ]);
  });

  it('normalises upper case, a trailing dot and the space around an entry', () => {
    expect(readSmokeHosts({ SMOKE_HOSTS: ' T1.Zone.Example. , STAGING.OPENVAA.ORG.' }, ZONED)).toEqual([
      { host: 't1.zone.example', kind: 'tenant' },
      { host: 'staging.openvaa.org', kind: 'public' }
    ]);
  });

  it.each([
    'https://t1.zone.example',
    't1.zone.example:443',
    't1.zone.example/x',
    'user@t1.zone.example',
    't1..zone.example',
    '-t1.zone.example',
    't_1.zone.example'
  ])('refuses %j as not a bare host, naming it', (entry) => {
    expect(() => readSmokeHosts({ SMOKE_HOSTS: `t2.zone.example,${entry}` }, ZONED)).toThrow(
      `SMOKE INPUT INVALID: SMOKE_HOSTS entry ${JSON.stringify(entry)} is not a bare host`
    );
  });

  it.each(['a.b.zone.example', 'evil.example', 'zone.example', 'xzone.example', 'staging.openvaa.org.evil.example'])(
    'refuses %j outside the zone and public_origin, naming it',
    (host) => {
      expect(() => readSmokeHosts({ SMOKE_HOSTS: host }, ZONED)).toThrow(
        `SMOKE TARGET REFUSED: SMOKE_HOSTS names ${host}, which is neither a one-label subdomain of the committed tenant_zone zone.example nor staging.openvaa.org, the host of public_origin`
      );
    }
  );

  it('refuses every tenant host when no zone is committed, naming it', () => {
    expect(() => readSmokeHosts({ SMOKE_HOSTS: 'staging.openvaa.org,t1.zone.example' }, UNZONED)).toThrow(
      'SMOKE TARGET REFUSED: SMOKE_HOSTS names t1.zone.example, which is not staging.openvaa.org, the host of public_origin, and no tenant_zone is committed'
    );
    expect(() => readSmokeHosts({ SMOKE_HOSTS: 'admin.zone.example' }, UNZONED)).toThrow(
      'SMOKE_HOSTS names admin.zone.example'
    );
  });

  it('refuses a duplicate, after normalising, naming it', () => {
    expect(() => readSmokeHosts({ SMOKE_HOSTS: 't1.zone.example,T1.zone.example.' }, ZONED)).toThrow(
      'SMOKE INPUT INVALID: SMOKE_HOSTS names t1.zone.example more than once'
    );
  });

  it('refuses an empty entry', () => {
    expect(() => readSmokeHosts({ SMOKE_HOSTS: 't1.zone.example,,t2.zone.example' }, ZONED)).toThrow(
      'SMOKE INPUT INVALID: SMOKE_HOSTS holds an empty entry'
    );
  });
});

describe('readCommittedTenantZone', () => {
  const map = (entry: Record<string, unknown>): string => JSON.stringify({ deployments: { zoned: entry } });

  it('reads the zone of the deployment entry', () => {
    expect(readCommittedTenantZone(map({ domain: 'd.example', tenant_zone: ZONE }), DEPLOYMENT_MAP, 'zoned')).toBe(
      ZONE
    );
  });

  it('reads no zone for an entry without one, with a null one, and for a deployment the map lacks', () => {
    expect(readCommittedTenantZone(map({ domain: 'd.example' }), DEPLOYMENT_MAP, 'zoned')).toBeNull();
    expect(
      readCommittedTenantZone(map({ domain: 'd.example', tenant_zone: null }), DEPLOYMENT_MAP, 'zoned')
    ).toBeNull();
    expect(
      readCommittedTenantZone(map({ domain: 'd.example', tenant_zone: ZONE }), DEPLOYMENT_MAP, 'other')
    ).toBeNull();
  });

  it('reads no zone for the committed staging entry', () => {
    const text = fs.readFileSync(path.join(REPO_ROOT, DEPLOYMENT_MAP), 'utf8');
    expect(readCommittedTenantZone(text, DEPLOYMENT_MAP, 'staging')).toBeNull();
  });

  it.each([['Zone.Example'], ['example'], ['zone..example'], [7], ['https://zone.example']])(
    'refuses a zone %j that is not a lower-case name of two labels or more, naming the file',
    (zone) => {
      expect(() => readCommittedTenantZone(map({ tenant_zone: zone }), DEPLOYMENT_MAP, 'zoned')).toThrow(
        `tenant_zone of zoned in ${DEPLOYMENT_MAP} is not a lower-case DNS name`
      );
    }
  );

  it('refuses a map that is not JSON, naming the file', () => {
    expect(() => readCommittedTenantZone('{', DEPLOYMENT_MAP, 'zoned')).toThrow(
      `${DEPLOYMENT_MAP} is not a deployment map`
    );
    expect(() => readCommittedTenantZone('[]', DEPLOYMENT_MAP, 'zoned')).toThrow(
      `${DEPLOYMENT_MAP} is not a deployment map`
    );
  });
});

describe('readCentralHostLabel', () => {
  it('reads the default label when no AWS tfvars, or no assignment, is committed', () => {
    expect(DEFAULT_CENTRAL_HOST_LABEL).toBe('admin');
    expect(readCentralHostLabel(null, 'a.tfvars')).toBe('admin');
    expect(readCentralHostLabel('domain = "d.example"\n', 'a.tfvars')).toBe('admin');
  });

  it('reads an assigned label', () => {
    expect(readCentralHostLabel('central_host_label = "central"\n', 'a.tfvars')).toBe('central');
  });

  it.each(['Central', 'a.b', '-a', ''])('refuses %j, naming the file', (label) => {
    expect(() => readCentralHostLabel(`central_host_label = "${label}"\n`, 'a.tfvars')).toThrow(
      'central_host_label in a.tfvars is not one lower-case DNS label'
    );
  });
});

describe('readSmokeHostAllowance', () => {
  it('reads the committed staging deployment: no zone, its public_origin host, the default label', () => {
    expect(readSmokeHostAllowance(REPO_ROOT, 'staging')).toEqual(UNZONED);
  });

  it("reads a deployment's committed zone and its AWS root's label", () => {
    expect(readSmokeHostAllowance(zonedRepo(), 'zoned')).toEqual(ZONED);
    const labelled = zonedRepo({ 'infra/envs/zoned/aws/terraform.tfvars': 'central_host_label = "central"\n' });
    expect(readSmokeHostAllowance(labelled, 'zoned')).toEqual({ ...ZONED, centralLabel: 'central' });
  });

  it('names the missing Supabase tfvars of an unknown deployment', () => {
    expect(() => readSmokeHostAllowance(REPO_ROOT, 'nosuchkey')).toThrow(
      'infra/envs/nosuchkey/supabase/terraform.tfvars'
    );
  });

  it('names a missing deployment map', () => {
    const root = writeRepoTree({
      'infra/envs/zoned/supabase/terraform.tfvars': fs.readFileSync(path.join(REPO_ROOT, STAGING_TFVARS), 'utf8')
    });
    expect(() => readSmokeHostAllowance(root, 'zoned')).toThrow(`the deployment map ${DEPLOYMENT_MAP} cannot be read`);
  });
});

describe('smokeHostsFor', () => {
  it('reads no file when SMOKE_HOSTS is unset or blank', () => {
    const missingRoot = path.join(os.tmpdir(), 'deployed-target-no-such-root');
    expect(smokeHostsFor({}, missingRoot, 'staging')).toEqual([]);
    expect(smokeHostsFor({ SMOKE_HOSTS: ' ' }, missingRoot, 'staging')).toEqual([]);
  });

  it("admits hosts against the deployment's committed files", () => {
    expect(smokeHostsFor({ SMOKE_HOSTS: 't1.zone.example,admin.zone.example' }, zonedRepo(), 'zoned')).toEqual([
      { host: 't1.zone.example', kind: 'tenant' },
      { host: 'admin.zone.example', kind: 'central' }
    ]);
    expect(smokeHostsFor({ SMOKE_HOSTS: 'staging.openvaa.org' }, REPO_ROOT, 'staging')).toEqual([
      { host: 'staging.openvaa.org', kind: 'public' }
    ]);
  });

  it('refuses a tenant host of the committed staging deployment, which commits no zone', () => {
    expect(() => smokeHostsFor({ SMOKE_HOSTS: 't1.staging.openvaa.org' }, REPO_ROOT, 'staging')).toThrow(
      'SMOKE TARGET REFUSED: SMOKE_HOSTS names t1.staging.openvaa.org'
    );
  });
});

/** A project id a tenant host resolves to, other than the dedicated one. */
const TENANT_PROJECT = '11111111-2222-4333-8444-555555555555';
const OTHER_PROJECT = '99999999-8888-4777-8666-555555555555';
const TENANT: SmokeHost = { host: 't1.zone.example', kind: 'tenant' };
const CENTRAL: SmokeHost = { host: 'admin.zone.example', kind: 'central' };
const PUBLIC: SmokeHost = { host: 'staging.openvaa.org', kind: 'public' };
/** Where every project_for_host question must go: the committed tfvars' ref. */
const RPC_URL = `${DEDICATED_URL}/rest/v1/rpc/project_for_host`;

/** What a fake route answers: a status, a body and, for a redirect, the URL that answered; or `'refuse'` for a refused connection. */
type FakeAnswer = { status: number; body: string; url?: string } | 'refuse';

/** One request a fake fetch received. */
type FakeRequest = { url: string; method: string; headers: Record<string, string>; body: string | null };

/** A fetch that answers from `routes` by URL, records every request, and refuses any URL it does not know. */
function fakeFetch(routes: Record<string, FakeAnswer | ((request: FakeRequest) => FakeAnswer)>): {
  fetchImpl: typeof fetch;
  requests: Array<FakeRequest>;
} {
  const requests: Array<FakeRequest> = [];
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const request: FakeRequest = {
      url,
      method: init?.method ?? 'GET',
      headers: Object.fromEntries(new Headers(init?.headers).entries()),
      body: typeof init?.body === 'string' ? init.body : null
    };
    requests.push(request);
    const route = routes[url];
    const answer = typeof route === 'function' ? route(request) : (route ?? 'refuse');
    if (answer === 'refuse') {
      throw new TypeError('fetch failed', {
        cause: Object.assign(new Error('connect refused'), { code: 'ECONNREFUSED' })
      });
    }
    const response = new Response(answer.body, { status: answer.status });
    Object.defineProperty(response, 'url', { value: answer.url ?? url });
    return response;
  }) as typeof fetch;
  return { fetchImpl, requests };
}

/** The routes of a healthy tenant host whose page and project_for_host both name `TENANT_PROJECT`. */
function tenantRoutes(
  host = TENANT.host,
  {
    build = SHA,
    pageProject = TENANT_PROJECT,
    rpc = { status: 200, body: JSON.stringify(TENANT_PROJECT) } as FakeAnswer,
    pageSupabaseUrl = DEDICATED_URL
  }: { build?: string; pageProject?: string | null; rpc?: FakeAnswer; pageSupabaseUrl?: string } = {}
): Record<string, FakeAnswer> {
  return {
    [`https://${host}/api/health`]: { status: 200, body: JSON.stringify({ status: 'ok', build }) },
    [`https://${host}/`]: { status: 200, body: servedPage({ projectId: pageProject, supabaseUrl: pageSupabaseUrl }) },
    [RPC_URL]: rpc
  };
}

/** The routes of a healthy central host: its build, and a 404 on `/`. */
function centralRoutes(
  host = CENTRAL.host,
  page: FakeAnswer = { status: 404, body: 'Not found' }
): Record<string, FakeAnswer> {
  return {
    [`https://${host}/api/health`]: { status: 200, body: JSON.stringify({ status: 'ok', build: SHA }) },
    [`https://${host}/`]: page
  };
}

const HOST_ENV: GateEnv = { SMOKE_EXPECTED_SHA: SHA };

describe('runHostGates', () => {
  it('passes every check of a tenant host, one line each', async () => {
    const { fetchImpl } = fakeFetch(tenantRoutes());
    const result = await runHostGates({ env: HOST_ENV, hosts: [TENANT], repoRoot: REPO_ROOT, fetchImpl });
    expect(result.lines).toEqual([
      'host=t1.zone.example origin PASS',
      'host=t1.zone.example sha PASS',
      'host=t1.zone.example project PASS'
    ]);
    expect(result.failed).toBe(0);
  });

  it('asks project_for_host at the committed ref, with the publishable key the page publishes and nothing else', async () => {
    const { fetchImpl, requests } = fakeFetch(tenantRoutes());
    await runHostGates({ env: HOST_ENV, hosts: [TENANT], repoRoot: REPO_ROOT, fetchImpl });
    const rpc = requests.filter((request) => request.url === RPC_URL);
    expect(rpc).toHaveLength(1);
    expect(rpc[0].method).toBe('POST');
    expect(JSON.parse(rpc[0].body ?? '')).toEqual({ p_host: 't1.zone.example' });
    expect(rpc[0].headers.apikey).toBe('not-a-key');
    expect(rpc[0].headers.authorization).toBeUndefined();
    for (const request of requests.filter((request) => request.url !== RPC_URL)) {
      expect(request.headers).toEqual({});
    }
  });

  it('never asks a Supabase URL the page names', async () => {
    const elsewhere = 'https://abcdefghijklmnopqrst.supabase.co';
    const { fetchImpl, requests } = fakeFetch(tenantRoutes(TENANT.host, { pageSupabaseUrl: elsewhere }));
    const result = await runHostGates({ env: HOST_ENV, hosts: [TENANT], repoRoot: REPO_ROOT, fetchImpl });
    expect(requests.map((request) => request.url)).not.toContainEqual(expect.stringContaining(elsewhere));
    expect(requests.map((request) => request.url)).toContain(RPC_URL);
    expect(result.failed).toBe(0);
  });

  it('fails only sha when the host serves another build', async () => {
    const { fetchImpl } = fakeFetch(tenantRoutes(TENANT.host, { build: OTHER_SHA }));
    const result = await runHostGates({ env: HOST_ENV, hosts: [TENANT], repoRoot: REPO_ROOT, fetchImpl });
    expect(result.lines).toEqual([
      'host=t1.zone.example origin PASS',
      `host=t1.zone.example sha FAIL: observed ${OTHER_SHA}, expected ${SHA}`,
      'host=t1.zone.example project PASS'
    ]);
    expect(result.failed).toBe(1);
  });

  it('fails sha when SMOKE_EXPECTED_SHA is not a commit id', async () => {
    const { fetchImpl } = fakeFetch(tenantRoutes());
    const result = await runHostGates({ env: {}, hosts: [TENANT], repoRoot: REPO_ROOT, fetchImpl });
    expect(result.lines[1]).toMatch(/^host=t1\.zone\.example sha FAIL: /);
  });

  it('fails only project when the page names another project than project_for_host answers', async () => {
    const { fetchImpl } = fakeFetch(tenantRoutes(TENANT.host, { pageProject: OTHER_PROJECT }));
    const result = await runHostGates({ env: HOST_ENV, hosts: [TENANT], repoRoot: REPO_ROOT, fetchImpl });
    expect(result.lines[2]).toBe(
      `host=t1.zone.example project FAIL: observed ${OTHER_PROJECT}, expected ${TENANT_PROJECT} (project_for_host(t1.zone.example) at ${DEDICATED_URL})`
    );
    expect(result.failed).toBe(1);
  });

  it('fails project when project_for_host answers no project', async () => {
    const { fetchImpl } = fakeFetch(tenantRoutes(TENANT.host, { rpc: { status: 200, body: 'null' } }));
    const result = await runHostGates({ env: HOST_ENV, hosts: [TENANT], repoRoot: REPO_ROOT, fetchImpl });
    expect(result.lines[2]).toBe(
      `host=t1.zone.example project FAIL: observed ${TENANT_PROJECT}, expected a project, but project_for_host(t1.zone.example) at ${DEDICATED_URL} answers no project`
    );
  });

  it('fails project when project_for_host is refused, naming the status', async () => {
    const { fetchImpl } = fakeFetch(tenantRoutes(TENANT.host, { rpc: { status: 401, body: '{}' } }));
    const result = await runHostGates({ env: HOST_ENV, hosts: [TENANT], repoRoot: REPO_ROOT, fetchImpl });
    expect(result.lines[2]).toMatch(
      /^host=t1\.zone\.example project FAIL: observed \(project_for_host answered status 401\)/
    );
  });

  it('fails project without asking project_for_host when the page carries no project id', async () => {
    const { fetchImpl, requests } = fakeFetch(tenantRoutes(TENANT.host, { pageProject: null }));
    const result = await runHostGates({ env: HOST_ENV, hosts: [TENANT], repoRoot: REPO_ROOT, fetchImpl });
    expect(result.lines[2]).toMatch(/^host=t1\.zone\.example project FAIL: observed \(attribute absent\)/);
    expect(requests.map((request) => request.url)).not.toContain(RPC_URL);
  });

  it('fails project without asking project_for_host when the page publishes no usable key', async () => {
    const routes = tenantRoutes();
    routes[`https://${TENANT.host}/`] = {
      status: 200,
      body: servedPage({ projectId: TENANT_PROJECT }).replace('"not-a-key"', '"a key\\nwith a line break"')
    };
    const { fetchImpl, requests } = fakeFetch(routes);
    const result = await runHostGates({ env: HOST_ENV, hosts: [TENANT], repoRoot: REPO_ROOT, fetchImpl });
    expect(result.lines[2]).toMatch(
      /^host=t1\.zone\.example project FAIL: observed \(the page publishes no usable PUBLIC_SUPABASE_PUBLISHABLE_KEY\)/
    );
    expect(requests.map((request) => request.url)).not.toContain(RPC_URL);
  });

  it('fails origin and project when the page is answered from another origin', async () => {
    const routes = tenantRoutes();
    routes[`https://${TENANT.host}/`] = {
      status: 200,
      body: servedPage({ projectId: TENANT_PROJECT }),
      url: 'https://t2.zone.example/'
    };
    const { fetchImpl } = fakeFetch(routes);
    const result = await runHostGates({ env: HOST_ENV, hosts: [TENANT], repoRoot: REPO_ROOT, fetchImpl });
    expect(result.lines).toEqual([
      expect.stringMatching(
        /^host=t1\.zone\.example origin FAIL: observed https:\/\/t1\.zone\.example; \/ answered from https:\/\/t2\.zone\.example,/
      ),
      'host=t1.zone.example sha PASS',
      expect.stringMatching(
        /^host=t1\.zone\.example project FAIL: observed \(request to \/ failed: answered from another origin/
      )
    ]);
  });

  it('fails every check that needed a host whose connection is refused', async () => {
    const { fetchImpl } = fakeFetch({});
    const result = await runHostGates({ env: HOST_ENV, hosts: [TENANT, CENTRAL], repoRoot: REPO_ROOT, fetchImpl });
    expect(result.lines.map((line) => line.split(':')[0])).toEqual([
      'host=t1.zone.example origin FAIL',
      'host=t1.zone.example sha FAIL',
      'host=t1.zone.example project FAIL',
      'host=admin.zone.example origin FAIL',
      'host=admin.zone.example sha FAIL',
      'host=admin.zone.example voter-404 FAIL'
    ]);
    expect(result.lines[0]).toContain('ECONNREFUSED');
    expect(result.failed).toBe(6);
  });

  it('passes the central host on its build and a 404 on /, asking no project', async () => {
    const { fetchImpl, requests } = fakeFetch(centralRoutes());
    const result = await runHostGates({ env: HOST_ENV, hosts: [CENTRAL], repoRoot: REPO_ROOT, fetchImpl });
    expect(result.lines).toEqual([
      'host=admin.zone.example origin PASS',
      'host=admin.zone.example sha PASS',
      'host=admin.zone.example voter-404 PASS'
    ]);
    expect(requests.map((request) => request.url)).not.toContain(RPC_URL);
  });

  it('fails voter-404 when the central host answers 200 on /', async () => {
    const { fetchImpl } = fakeFetch(centralRoutes(CENTRAL.host, { status: 200, body: servedPage() }));
    const result = await runHostGates({ env: HOST_ENV, hosts: [CENTRAL], repoRoot: REPO_ROOT, fetchImpl });
    expect(result.lines[2]).toBe(
      'host=admin.zone.example voter-404 FAIL: observed status 200, expected status 404, the central host serves no voter route'
    );
    expect(result.failed).toBe(1);
  });

  it('checks the public_origin host against the committed project, asking no project_for_host', async () => {
    const { fetchImpl, requests } = fakeFetch(tenantRoutes(PUBLIC.host, { pageProject: DEDICATED.publicProjectId }));
    const result = await runHostGates({ env: HOST_ENV, hosts: [PUBLIC], repoRoot: REPO_ROOT, fetchImpl });
    expect(result.lines).toEqual([
      'host=staging.openvaa.org origin PASS',
      'host=staging.openvaa.org sha PASS',
      'host=staging.openvaa.org project PASS'
    ]);
    expect(requests.map((request) => request.url)).not.toContain(RPC_URL);
  });

  it('checks every host, in the order listed', async () => {
    const { fetchImpl } = fakeFetch({
      ...tenantRoutes(),
      ...tenantRoutes('t2.zone.example', { pageProject: OTHER_PROJECT }),
      ...centralRoutes()
    });
    const result = await runHostGates({
      env: HOST_ENV,
      hosts: [TENANT, { host: 't2.zone.example', kind: 'tenant' }, CENTRAL],
      repoRoot: REPO_ROOT,
      fetchImpl
    });
    expect(result.lines.map((line) => line.split(' ').slice(0, 3).join(' '))).toEqual([
      'host=t1.zone.example origin PASS',
      'host=t1.zone.example sha PASS',
      'host=t1.zone.example project PASS',
      'host=t2.zone.example origin PASS',
      'host=t2.zone.example sha PASS',
      'host=t2.zone.example project FAIL:',
      'host=admin.zone.example origin PASS',
      'host=admin.zone.example sha PASS',
      'host=admin.zone.example voter-404 PASS'
    ]);
    expect(result.failed).toBe(1);
  });
});

describe('hostGateFailureMessage', () => {
  it('heads the message with the failure count and indents each FAIL line, naming the host', async () => {
    const { fetchImpl } = fakeFetch({ ...tenantRoutes(TENANT.host, { build: OTHER_SHA }), ...centralRoutes() });
    const result = await runHostGates({ env: HOST_ENV, hosts: [TENANT, CENTRAL], repoRoot: REPO_ROOT, fetchImpl });
    expect(hostGateFailureMessage(result).split('\n')).toEqual([
      'DEPLOYED SMOKE GATE FAILED — 1 of 6 host checks failed',
      `  host=t1.zone.example sha FAIL: observed ${OTHER_SHA}, expected ${SHA}`,
      'See tests/README.md § Deployed smoke run.'
    ]);
  });
});

describe('the deployed global setup', () => {
  const BASE = 'http://127.0.0.1:3186';
  const config = (baseURL: string): FullConfig => ({ projects: [{ use: { baseURL } }] }) as unknown as FullConfig;

  /** Runs global setup against `routes` with `env` over a clean environment, answering what it printed and what it requested. */
  async function runSetup(
    env: Record<string, string>,
    routes: Record<string, FakeAnswer>,
    baseURL = BASE
  ): Promise<{ logs: Array<string>; requests: Array<FakeRequest>; error: unknown }> {
    for (const name of [
      'SUPABASE_SERVICE_ROLE_KEY',
      'SUPABASE_SECRET_KEY',
      'SUPABASE_ACCESS_TOKEN',
      'SUPABASE_DB_PASSWORD',
      'TF_VAR_database_password',
      'PGPASSWORD',
      'SMOKE_DEPLOYMENT',
      'SMOKE_HOSTS'
    ]) {
      vi.stubEnv(name, '');
    }
    vi.stubEnv('SMOKE_EXPECTED_SHA', SHA);
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
    const { fetchImpl, requests } = fakeFetch(routes);
    vi.stubGlobal('fetch', fetchImpl);
    const logs: Array<string> = [];
    const log = vi.spyOn(console, 'log').mockImplementation((line: string) => void logs.push(line));
    let error: unknown = null;
    try {
      await deployedGlobalSetup(config(baseURL));
    } catch (thrown) {
      error = thrown;
    } finally {
      log.mockRestore();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
    return { logs, requests, error };
  }

  const baseRoutes: Record<string, FakeAnswer> = {
    [`${BASE}/api/health`]: { status: 200, body: JSON.stringify({ status: 'ok', build: SHA }) },
    [`${BASE}/`]: { status: 200, body: servedPage() }
  };
  const okLine = `DEPLOYED SMOKE GATE OK build=${SHA} ref=${DEDICATED.projectRef} project=${DEDICATED.publicProjectId}`;
  const baseLines = [`DEPLOYED SMOKE GATE ${BASE}`, ...GATE_CHECK_ORDER.map((name) => `PASS ${name}`)];

  it("prints today's lines and requests only the base URL when no host is listed", async () => {
    const { logs, requests, error } = await runSetup({}, baseRoutes);
    expect(error).toBeNull();
    expect(logs).toEqual([...baseLines, okLine]);
    expect(requests.map((request) => request.url).sort()).toEqual([`${BASE}/`, `${BASE}/api/health`]);
  });

  it('runs the base gate first, then one line per host check', async () => {
    const { logs, requests, error } = await runSetup(
      { SMOKE_HOSTS: 'staging.openvaa.org' },
      { ...baseRoutes, ...tenantRoutes(PUBLIC.host, { pageProject: DEDICATED.publicProjectId }) }
    );
    expect(error).toBeNull();
    expect(logs).toEqual([
      ...baseLines,
      'host=staging.openvaa.org origin PASS',
      'host=staging.openvaa.org sha PASS',
      'host=staging.openvaa.org project PASS',
      okLine
    ]);
    expect(
      requests
        .slice(0, 2)
        .map((request) => request.url)
        .sort()
    ).toEqual([`${BASE}/`, `${BASE}/api/health`]);
  });

  it('throws naming the host whose check failed', async () => {
    const { error } = await runSetup(
      { SMOKE_HOSTS: 'staging.openvaa.org' },
      { ...baseRoutes, ...tenantRoutes(PUBLIC.host, { build: OTHER_SHA, pageProject: DEDICATED.publicProjectId }) }
    );
    expect(String(error)).toContain('DEPLOYED SMOKE GATE FAILED — 1 of 3 host checks failed');
    expect(String(error)).toContain(`host=staging.openvaa.org sha FAIL: observed ${OTHER_SHA}`);
  });

  it('checks no host when the base gate fails', async () => {
    const { requests, error } = await runSetup(
      { SMOKE_HOSTS: 'staging.openvaa.org', SMOKE_EXPECTED_SHA: OTHER_SHA },
      { ...baseRoutes, ...tenantRoutes(PUBLIC.host, { pageProject: DEDICATED.publicProjectId }) }
    );
    expect(String(error)).toContain('DEPLOYED SMOKE GATE FAILED — 1 of 5 checks failed');
    expect(requests.map((request) => request.url).sort()).toEqual([`${BASE}/`, `${BASE}/api/health`]);
  });

  it('refuses a host the committed files do not name before any request', async () => {
    const { requests, error } = await runSetup({ SMOKE_HOSTS: 't1.staging.openvaa.org' }, baseRoutes);
    expect(String(error)).toContain('SMOKE TARGET REFUSED: SMOKE_HOSTS names t1.staging.openvaa.org');
    expect(requests).toEqual([]);
  });
});

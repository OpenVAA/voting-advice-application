import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  hostGateFailureMessage,
  readCommittedTenantZone,
  readSmokeHostAllowance,
  readSmokeHosts,
  runHostGates,
  smokeHostsFor
} from './deployedHosts';
import { GATE_CHECK_ORDER } from './deployedTarget';
import {
  DEDICATED,
  DEDICATED_URL,
  OTHER_SHA,
  REPO_ROOT,
  servedPage,
  SHA,
  STAGING_TFVARS
} from './deployedTargetFixtures';
import deployedGlobalSetup from '../../deployed-global-setup';
import type { FullConfig } from '@playwright/test';
import type { SmokeHost, SmokeHostAllowance } from './deployedHosts';
import type { GateEnv } from './deployedTarget';

/**
 * Unit tests for the per-host gate and for the global setup that runs it after the base gate.
 *
 * Every request goes to a fake fetch, so no test reaches the network.
 */

/** The committed deployment map, relative to the repository root. */
const DEPLOYMENT_MAP = 'infra/bootstrap/deployments.auto.tfvars.json';
/** A tenant zone and the allowance it gives, as a deployment that commits one would read. */
const ZONE = 'zone.example';
const ZONED: SmokeHostAllowance = { tenantZone: ZONE, publicOriginHost: 'staging.openvaa.org', centralLabel: 'admin' };
const UNZONED: SmokeHostAllowance = { ...ZONED, tenantZone: null };

/** The temporary repository roots a test wrote, removed after it. */
const hostTrees: Array<string> = [];

afterEach(() => {
  for (const dir of hostTrees.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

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
function zonedRepo(): string {
  return writeRepoTree({
    [DEPLOYMENT_MAP]: JSON.stringify({ deployments: { zoned: { domain: 'staging.openvaa.org', tenant_zone: ZONE } } }),
    'infra/envs/zoned/supabase/terraform.tfvars': fs.readFileSync(path.join(REPO_ROOT, STAGING_TFVARS), 'utf8')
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

describe('readSmokeHostAllowance', () => {
  it('reads the committed staging deployment: its public_origin host, the default label', () => {
    expect(readSmokeHostAllowance(REPO_ROOT, 'staging')).toMatchObject({
      publicOriginHost: 'staging.openvaa.org',
      centralLabel: 'admin'
    });
  });

  it("reads a deployment's committed zone", () => {
    expect(readSmokeHostAllowance(zonedRepo(), 'zoned')).toEqual(ZONED);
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

  it('refuses a tenant host of the committed staging deployment', () => {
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
      'host=t1.zone.example project-id PASS'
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
      'host=t1.zone.example project-id PASS'
    ]);
    expect(result.failed).toBe(1);
  });

  it('fails sha when SMOKE_EXPECTED_SHA is not a commit id', async () => {
    const { fetchImpl } = fakeFetch(tenantRoutes());
    const result = await runHostGates({ env: {}, hosts: [TENANT], repoRoot: REPO_ROOT, fetchImpl });
    expect(result.lines[1]).toMatch(/^host=t1\.zone\.example sha FAIL: /);
  });

  it('fails only project-id when the page names another project than project_for_host answers', async () => {
    const { fetchImpl } = fakeFetch(tenantRoutes(TENANT.host, { pageProject: OTHER_PROJECT }));
    const result = await runHostGates({ env: HOST_ENV, hosts: [TENANT], repoRoot: REPO_ROOT, fetchImpl });
    expect(result.lines[2]).toBe(
      `host=t1.zone.example project-id FAIL: observed ${OTHER_PROJECT}, expected ${TENANT_PROJECT} (project_for_host(t1.zone.example) at ${DEDICATED_URL})`
    );
    expect(result.failed).toBe(1);
  });

  it('fails project-id when project_for_host answers no project', async () => {
    const { fetchImpl } = fakeFetch(tenantRoutes(TENANT.host, { rpc: { status: 200, body: 'null' } }));
    const result = await runHostGates({ env: HOST_ENV, hosts: [TENANT], repoRoot: REPO_ROOT, fetchImpl });
    expect(result.lines[2]).toBe(
      `host=t1.zone.example project-id FAIL: observed ${TENANT_PROJECT}, expected a project, but project_for_host(t1.zone.example) at ${DEDICATED_URL} answers no project`
    );
  });

  it('fails project-id when project_for_host is refused, naming the status', async () => {
    const { fetchImpl } = fakeFetch(tenantRoutes(TENANT.host, { rpc: { status: 401, body: '{}' } }));
    const result = await runHostGates({ env: HOST_ENV, hosts: [TENANT], repoRoot: REPO_ROOT, fetchImpl });
    expect(result.lines[2]).toMatch(
      /^host=t1\.zone\.example project-id FAIL: observed \(project_for_host answered status 401\)/
    );
  });

  it('fails project-id without asking project_for_host when the page carries no project id', async () => {
    const { fetchImpl, requests } = fakeFetch(tenantRoutes(TENANT.host, { pageProject: null }));
    const result = await runHostGates({ env: HOST_ENV, hosts: [TENANT], repoRoot: REPO_ROOT, fetchImpl });
    expect(result.lines[2]).toMatch(/^host=t1\.zone\.example project-id FAIL: observed \(attribute absent\)/);
    expect(requests.map((request) => request.url)).not.toContain(RPC_URL);
  });

  it('fails project-id without asking project_for_host when the page publishes no usable key', async () => {
    const routes = tenantRoutes();
    routes[`https://${TENANT.host}/`] = {
      status: 200,
      body: servedPage({ projectId: TENANT_PROJECT }).replace('"not-a-key"', '"a key\\nwith a line break"')
    };
    const { fetchImpl, requests } = fakeFetch(routes);
    const result = await runHostGates({ env: HOST_ENV, hosts: [TENANT], repoRoot: REPO_ROOT, fetchImpl });
    expect(result.lines[2]).toMatch(
      /^host=t1\.zone\.example project-id FAIL: observed \(the page publishes no usable PUBLIC_SUPABASE_PUBLISHABLE_KEY\)/
    );
    expect(requests.map((request) => request.url)).not.toContain(RPC_URL);
  });

  it('fails origin and project-id when the page is answered from another origin', async () => {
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
        /^host=t1\.zone\.example project-id FAIL: observed \(request to \/ failed: answered from another origin/
      )
    ]);
  });

  it('fails every check that needed a host whose connection is refused', async () => {
    const { fetchImpl } = fakeFetch({});
    const result = await runHostGates({ env: HOST_ENV, hosts: [TENANT, CENTRAL], repoRoot: REPO_ROOT, fetchImpl });
    expect(result.lines.map((line) => line.split(':')[0])).toEqual([
      'host=t1.zone.example origin FAIL',
      'host=t1.zone.example sha FAIL',
      'host=t1.zone.example project-id FAIL',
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
      'host=staging.openvaa.org project-id PASS'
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
      'host=t1.zone.example project-id PASS',
      'host=t2.zone.example origin PASS',
      'host=t2.zone.example sha PASS',
      'host=t2.zone.example project-id FAIL:',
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
      'host=staging.openvaa.org project-id PASS',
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

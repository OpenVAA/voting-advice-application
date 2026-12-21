import { createServer } from 'http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FAILURE_HEADLINE } from '../support/preflight';
import { assertServedProject, assertServedProjectByHost, SERVED_PROJECT_PLACEHOLDER } from '../support/servedProject';
import type { Server } from 'http';
import type { AddressInfo } from 'net';
import type { HtmlAnswer } from '../support/servedProject';

const SUITE = '00000000-0000-0000-0000-0000000000e2';
const OTHER = '00000000-0000-0000-0000-000000000001';

const RUN_SUITE_REMEDY =
  '    - run the suite through `tests/scripts/e2e-run.sh`, which spawns a dev server on the project the suite seeds; or';
const OWN_SERVER_REMEDY =
  '    - if you are driving your own server, start it with PUBLIC_PROJECT_ID set to the expected project above';

/** A served document publishing `projectId` on its body, or no attribute when `projectId` is `null`. */
function documentServing(projectId: string | null): string {
  const attribute = projectId === null ? '' : ` data-project-id="${projectId}"`;
  return `<!doctype html><html lang="en"><head><title>Election Compass</title></head><body${attribute}>ok</body></html>`;
}

/** What the checks print, kept off the test output. */
const logged: Array<string> = [];
vi.spyOn(console, 'log').mockImplementation((line: unknown) => {
  logged.push(String(line));
});

let server: Server | null = null;

afterEach(async () => {
  logged.length = 0;
  const current = server;
  server = null;
  if (current) await new Promise<void>((resolve) => current.close(() => resolve()));
});

describe('assertServedProject', () => {
  function startStub(html: string): Promise<string> {
    return new Promise((resolve) => {
      server = createServer((_req, res) => {
        res.writeHead(200, { 'content-type': 'text/html' });
        res.end(html);
      });
      server.listen(0, () => {
        const { port } = server?.address() as AddressInfo;
        resolve(`http://localhost:${port}`);
      });
    });
  }

  async function failureOf(html: string): Promise<{ message: string; baseURL: string }> {
    const baseURL = await startStub(html);
    const error = await assertServedProject({ baseURL, expectedProjectId: SUITE }).then(
      () => null,
      (e: unknown) => e
    );
    expect(error).toBeInstanceOf(Error);
    return { message: (error as Error).message, baseURL };
  }

  it('passes and prints the success line when the suite project is served', async () => {
    const baseURL = await startStub(documentServing(SUITE));
    await assertServedProject({ baseURL, expectedProjectId: SUITE });
    expect(logged).toEqual([`E2E SERVED PROJECT OK ${SUITE}`]);
  });

  it('fails naming both ids and the remedies when another project is served', async () => {
    const { message, baseURL } = await failureOf(documentServing(OTHER));
    const port = new URL(baseURL).port;
    expect(message.startsWith(FAILURE_HEADLINE)).toBe(true);
    expect(message).toContain(`the server on port ${port} serves a different project than this suite seeds.`);
    expect(message).toContain('the served application queries a different project than this suite seeds');
    expect(message).toContain(`  observed project:  ${OTHER}`);
    expect(message).toContain(`  expected project:  ${SUITE}`);
    expect(message).toContain(`  expected port:     ${port} (${baseURL})`);
    expect(message).toContain(RUN_SUITE_REMEDY);
    expect(message).toContain(OWN_SERVER_REMEDY);
  });

  it('fails when the document carries no project attribute', async () => {
    const { message } = await failureOf(documentServing(null));
    expect(message.startsWith(FAILURE_HEADLINE)).toBe(true);
    expect(message).toContain('the served document carries no data-project-id attribute');
    expect(message).toContain('  observed project:  (attribute absent)');
    expect(message).toContain(`  expected project:  ${SUITE}`);
    expect(message).toContain(RUN_SUITE_REMEDY);
    expect(message).toContain(OWN_SERVER_REMEDY);
  });

  it('fails when the document still carries the placeholder', async () => {
    const { message } = await failureOf(documentServing(SERVED_PROJECT_PLACEHOLDER));
    expect(message.startsWith(FAILURE_HEADLINE)).toBe(true);
    expect(message).toContain(`still carries the literal ${SERVED_PROJECT_PLACEHOLDER} placeholder`);
    expect(message).toContain(`  observed project:  ${SERVED_PROJECT_PLACEHOLDER}`);
    expect(message).toContain(`  expected project:  ${SUITE}`);
    expect(message).toContain(RUN_SUITE_REMEDY);
    expect(message).toContain(OWN_SERVER_REMEDY);
  });
});

describe('assertServedProjectByHost', () => {
  const BASE_URL = 'http://e2e.localhost:5173';
  const CENTRAL = 'http://admin.localhost:5173';
  const LABEL = 'preflight-0a1b2c3d';
  const FRESH_URL = `http://${LABEL}.localhost:5173/`;
  const CENTRAL_URL = `${CENTRAL}/`;

  /** The answers a host-mode server mapped to the suite project gives, each overridable. */
  type World = {
    database: string | null;
    tenant: HtmlAnswer;
    fresh: HtmlAnswer;
    central: HtmlAnswer;
  };

  const healthy: World = {
    database: SUITE,
    tenant: { status: 200, html: documentServing(SUITE) },
    fresh: { status: 404, html: '' },
    central: { status: 404, html: '' }
  };

  /** A read of the server, or the served-checkout check, in the order the check made it. */
  type Call = { url: string; redirect: 'follow' | 'manual' } | 'servedCheckout';

  async function check(overrides: Partial<World> = {}): Promise<{ error: Error | null; calls: Array<Call> }> {
    const world = { ...healthy, ...overrides };
    const calls: Array<Call> = [];
    const error = await assertServedProjectByHost({
      baseURL: BASE_URL,
      centralOrigin: CENTRAL,
      expectedProjectId: SUITE,
      getHtml: async (url, redirect) => {
        calls.push({ url, redirect });
        if (url === `${BASE_URL}/` || url === BASE_URL) return world.tenant;
        if (url === FRESH_URL) return world.fresh;
        if (url === CENTRAL_URL) return world.central;
        throw new Error(`unexpected url ${url}`);
      },
      projectForHost: async (host) => (host === 'e2e.localhost' ? world.database : null),
      freshLabel: () => LABEL,
      servedCheckout: async () => {
        calls.push('servedCheckout');
      }
    }).then(
      () => null,
      (e: unknown) => e as Error
    );
    return { error, calls };
  }

  async function failureOf(overrides: Partial<World>): Promise<string> {
    const { error } = await check(overrides);
    expect(error).toBeInstanceOf(Error);
    const message = (error as Error).message;
    expect(message.startsWith(FAILURE_HEADLINE)).toBe(true);
    expect(message).not.toMatch(/PUBLIC_PROJECT_ID/);
    return message;
  }

  it('passes and prints the success line naming the host when every check holds', async () => {
    const { error } = await check();
    expect(error).toBeNull();
    expect(logged).toEqual([`E2E SERVED PROJECT OK ${SUITE} (host e2e.localhost)`]);
  });

  it('asks the tenant host following redirects and both hosts no project holds without', async () => {
    const { calls } = await check();
    expect(calls).toEqual([
      'servedCheckout',
      { url: BASE_URL, redirect: 'follow' },
      { url: FRESH_URL, redirect: 'manual' },
      { url: CENTRAL_URL, redirect: 'manual' }
    ]);
  });

  it('uses the fresh label verbatim on the base URL port', async () => {
    const calls: Array<string> = [];
    await assertServedProjectByHost({
      baseURL: 'http://e2e.localhost:5273',
      centralOrigin: 'http://admin.localhost:5273',
      expectedProjectId: SUITE,
      getHtml: async (url) => {
        calls.push(url);
        return url.startsWith('http://e2e.') ? healthy.tenant : { status: 404, html: '' };
      },
      projectForHost: async () => SUITE,
      freshLabel: () => 'preflight-ffffffff',
      servedCheckout: async () => {}
    });
    expect(calls).toContain('http://preflight-ffffffff.localhost:5273/');
  });

  it('fails at the database mapping when the host is mapped to another project', async () => {
    const message = await failureOf({ database: OTHER });
    expect(message).toContain('  check:             database-mapping');
    expect(message).toContain('  host:              e2e.localhost');
    expect(message).toContain(`  observed project:  ${OTHER}`);
    expect(message).toContain(`  expected project:  ${SUITE}`);
    expect(message).toContain(`  database answer:   ${OTHER}`);
    expect(message).toContain('test_project_subdomain_set');
  });

  it('fails at the database mapping when the host is mapped to no project', async () => {
    const message = await failureOf({ database: null });
    expect(message).toContain('  check:             database-mapping');
    expect(message).toContain('no project');
    expect(message).toContain(`  expected project:  ${SUITE}`);
    expect(message).toContain('  database answer:   (no project)');
  });

  it('fails at the served project when the tenant host serves another project', async () => {
    const message = await failureOf({ tenant: { status: 200, html: documentServing(OTHER) } });
    expect(message).toContain('  check:             served-project');
    expect(message).toContain(`  observed project:  ${OTHER}`);
    expect(message).toContain(`  expected project:  ${SUITE}`);
    expect(message).toContain(`  database answer:   ${SUITE}`);
  });

  it('fails at the served project when the tenant host answers 404', async () => {
    const message = await failureOf({ tenant: { status: 404, html: '' } });
    expect(message).toContain('  check:             served-project');
    expect(message).toContain('404');
    expect(message).toContain(`  expected project:  ${SUITE}`);
  });

  it('fails at the served project when the tenant host serves the placeholder', async () => {
    const message = await failureOf({ tenant: { status: 200, html: documentServing(SERVED_PROJECT_PLACEHOLDER) } });
    expect(message).toContain('  check:             served-project');
    expect(message).toContain(`  observed project:  ${SERVED_PROJECT_PLACEHOLDER}`);
  });

  it('fails at the served project when the tenant host serves no attribute', async () => {
    const message = await failureOf({ tenant: { status: 200, html: documentServing(null) } });
    expect(message).toContain('  check:             served-project');
    expect(message).toContain('  observed project:  (attribute absent)');
  });

  it('fails at resolution by host when a host no project holds serves the project (a single-mode server)', async () => {
    const message = await failureOf({ fresh: { status: 200, html: documentServing(SUITE) } });
    expect(message).toContain('  check:             resolution-by-host');
    expect(message).toContain(`  host:              ${LABEL}.localhost`);
    expect(message).toContain(`  observed project:  ${SUITE}`);
    expect(message).toContain(SUITE);
    expect(message).toContain('PROJECT_RESOLUTION=host');
  });

  it('fails at resolution by host when the central host serves a page', async () => {
    const message = await failureOf({ central: { status: 200, html: documentServing(OTHER) } });
    expect(message).toContain('  check:             resolution-by-host');
    expect(message).toContain('  host:              admin.localhost');
    expect(message).toContain(`  observed project:  ${OTHER}`);
    expect(message).toContain(SUITE);
    expect(message).toContain('DEPLOYMENT_HOSTS');
  });

  it('reads the database mapping before the served checkout, so an unmapped tenant host is not reported as a foreign server', async () => {
    const { error, calls } = await check({ database: null });
    expect(error?.message).toContain('  check:             database-mapping');
    expect(calls).toEqual([]);
  });

  it('stops at the served checkout when it fails, before any read of the served project', async () => {
    const checkoutFailure = new Error(
      `${FAILURE_HEADLINE} — the server on port 5173 is not this checkout's dev server.`
    );
    const calls: Array<string> = [];
    const error = await assertServedProjectByHost({
      baseURL: BASE_URL,
      centralOrigin: CENTRAL,
      expectedProjectId: SUITE,
      getHtml: async (url) => {
        calls.push(url);
        return healthy.tenant;
      },
      projectForHost: async () => SUITE,
      freshLabel: () => LABEL,
      servedCheckout: async () => {
        throw checkoutFailure;
      }
    }).then(
      () => null,
      (e: unknown) => e
    );
    expect(error).toBe(checkoutFailure);
    expect(calls).toEqual([]);
  });

  it('stops at the first failing check', async () => {
    const { calls } = await check({ fresh: { status: 200, html: documentServing(SUITE) } });
    expect(calls).toEqual([
      'servedCheckout',
      { url: BASE_URL, redirect: 'follow' },
      { url: FRESH_URL, redirect: 'manual' }
    ]);
  });
});

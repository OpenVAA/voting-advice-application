/**
 * Unit tests for the host-mode run's Node-side resolution of `<label>.localhost`: which hosts it takes, that the dispatcher it installs hands every other request to the dispatcher it replaced unchanged, and that once installed Node's own `fetch` reaches a server on loopback through `http://e2e.localhost:<port>/`, also when `NODE_USE_ENV_PROXY=1` has put the env-proxy agent in the global dispatcher's slot.
 *
 * Run: yarn test:unit:tests localhostResolution
 */
import { execFile } from 'node:child_process';
import http from 'node:http';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { installLocalhostResolution, isLabelledLocalhost, localhostDispatcher } from '../support/localhostResolution';
import type { AddressInfo } from 'node:net';
import type { NodeDispatcher } from '../support/localhostResolution';

/** A dispatcher that records the options of each request it is handed and answers none of them. */
function recordingDispatcher(): NodeDispatcher & { seen: Array<{ origin: string; headers: unknown }> } {
  const seen = new Array<{ origin: string; headers: unknown }>();
  return {
    seen,
    dispatch(options) {
      seen.push({ origin: String(options.origin), headers: options.headers });
      return true;
    },
    close: async () => undefined,
    destroy: async () => undefined
  };
}

describe('isLabelledLocalhost', () => {
  it('takes a label or labels under localhost, with or without the trailing dot, in any case', () => {
    expect(isLabelledLocalhost('e2e.localhost')).toBe(true);
    expect(isLabelledLocalhost('admin.localhost')).toBe(true);
    expect(isLabelledLocalhost('A.B.localhost.')).toBe(true);
    expect(isLabelledLocalhost('E2E.LOCALHOST')).toBe(true);
  });

  it('leaves localhost itself and every other host to the system', () => {
    expect(isLabelledLocalhost('localhost')).toBe(false);
    expect(isLabelledLocalhost('localhost.')).toBe(false);
    expect(isLabelledLocalhost('example.org')).toBe(false);
    expect(isLabelledLocalhost('127.0.0.1')).toBe(false);
    expect(isLabelledLocalhost('notlocalhost')).toBe(false);
    expect(isLabelledLocalhost('e2e.localhost.example.org')).toBe(false);
    expect(isLabelledLocalhost('.localhost')).toBe(false);
  });
});

describe('localhostDispatcher', () => {
  it('sends a request to a labelled localhost host to localhost on the same port, naming the original host in its Host header', () => {
    const replaced = recordingDispatcher();
    localhostDispatcher(replaced).dispatch(
      { origin: 'http://e2e.localhost:5173', path: '/', method: 'GET', headers: { accept: '*/*' } },
      {}
    );
    expect(replaced.seen).toEqual([
      { origin: 'http://localhost:5173', headers: { accept: '*/*', host: 'e2e.localhost:5173' } }
    ]);
  });

  it('keeps the Host header when the request carries its headers as a flat list', () => {
    const replaced = recordingDispatcher();
    localhostDispatcher(replaced).dispatch(
      { origin: 'http://admin.localhost:5173', path: '/', method: 'GET', headers: ['accept', '*/*'] },
      {}
    );
    expect(replaced.seen).toEqual([
      { origin: 'http://localhost:5173', headers: ['accept', '*/*', 'host', 'admin.localhost:5173'] }
    ]);
  });

  it('hands a request to any other host to the dispatcher it replaced, unchanged', () => {
    const replaced = recordingDispatcher();
    const dispatcher = localhostDispatcher(replaced);
    const headers = { accept: '*/*' };
    dispatcher.dispatch({ origin: 'https://example.org', path: '/', method: 'GET', headers }, {});
    dispatcher.dispatch({ origin: 'http://127.0.0.1:54321', path: '/', method: 'GET', headers }, {});
    dispatcher.dispatch({ origin: new URL('http://localhost:5173'), path: '/', method: 'GET', headers }, {});
    expect(replaced.seen).toEqual([
      { origin: 'https://example.org', headers },
      { origin: 'http://127.0.0.1:54321', headers },
      { origin: 'http://localhost:5173/', headers }
    ]);
  });
});

describe('installLocalhostResolution', () => {
  it("hands Node's env-proxy agent a labelled host as localhost", async () => {
    // Node installs the agent at its start, and only when a proxy is set, so the request is made in a process of its own. The proxy records the host the agent asks it for and refuses the request.
    const asked = new Array<string>();
    const proxy = http.createServer((request, response) => {
      asked.push(new URL(String(request.url)).host);
      response.writeHead(502).end();
    });
    proxy.on('connect', (request, socket) => {
      asked.push(String(request.url));
      socket.end('HTTP/1.1 502 Bad Gateway\r\n\r\n');
    });
    await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve));
    try {
      const { port } = proxy.address() as AddressInfo;
      const script = `
        import { installLocalhostResolution } from ${JSON.stringify(new URL('../support/localhostResolution.ts', import.meta.url).href)};
        installLocalhostResolution();
        await fetch('http://e2e.localhost:5999/').catch(() => undefined);
        process.exit(0);
      `;
      await promisify(execFile)(process.execPath, ['--input-type=module', '--eval', script], {
        env: { PATH: process.env.PATH, NODE_USE_ENV_PROXY: '1', HTTP_PROXY: `http://127.0.0.1:${port}` }
      });
      expect(asked).toEqual(['localhost:5999']);
    } finally {
      await new Promise<void>((resolve) => proxy.close(() => resolve()));
    }
  });

  it("lets Node's fetch reach a loopback server through http://e2e.localhost:<port>/, and is idempotent", async () => {
    const server = http.createServer((request, response) => response.end(`host=${request.headers.host}`));
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const { port } = server.address() as AddressInfo;
      installLocalhostResolution();
      installLocalhostResolution();
      const response = await fetch(`http://e2e.localhost:${port}/`);
      expect(response.status).toBe(200);
      expect(await response.text()).toBe(`host=e2e.localhost:${port}`);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

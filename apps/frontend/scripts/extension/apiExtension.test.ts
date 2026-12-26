// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { renderEndpointsModule, scanApiExtension } from './apiExtension';

let overlayDir: string;
let apiDir: string;

beforeEach(() => {
  overlayDir = fs.mkdtempSync(path.join(os.tmpdir(), 'api-extension-'));
  apiDir = path.join(overlayDir, 'api');
});

afterEach(() => {
  fs.rmSync(overlayDir, { recursive: true, force: true });
});

function write(rel: string, content = ''): string {
  const file = path.join(apiDir, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

describe('scanApiExtension', () => {
  test('an overlay without api/ is an empty scan', () => {
    expect(scanApiExtension({ overlayDir })).toEqual({ dir: null, endpoints: [] });
  });

  test('answers the endpoints by name, and lib/ as none', () => {
    const second = write('second/server.ts');
    const first = write('first/server.ts');
    write('first/tools/list.ts');
    write('lib/answers.ts');
    expect(scanApiExtension({ overlayDir })).toEqual({
      dir: apiDir,
      endpoints: [
        { name: 'first', module: first },
        { name: 'second', module: second }
      ]
    });
  });

  test.each([
    ['a file beside the endpoints', 'README.md', /may hold only/],
    ['an endpoint without server.ts', 'first/other.ts', /has no server\.ts/],
    ['a name that is no URL segment', 'First/server.ts', /must match/],
    ['a reserved name', 'build/server.ts', /reserved/],
    ['a component', 'first/Page.svelte', /holds only \.ts or \.json/]
  ])('refuses %s', (_, rel, rule) => {
    write(rel);
    expect(() => scanApiExtension({ overlayDir })).toThrow(rule);
    expect(() => scanApiExtension({ overlayDir })).toThrow(path.join(apiDir, rel.split('/')[0]));
  });

  test('refuses a symbolic link', () => {
    write('first/server.ts');
    fs.symlinkSync(path.join(apiDir, 'first'), path.join(apiDir, 'second'));
    expect(() => scanApiExtension({ overlayDir })).toThrow(/symbolic link/);
  });
});

describe('renderEndpointsModule', () => {
  /** Evaluates the module rendered for one endpoint whose `server.ts` is `source`. */
  async function evaluate(source: string): Promise<{ endpoints: Record<string, Record<string, () => string>> }> {
    const module = path.join(overlayDir, 'endpoint.mjs');
    fs.writeFileSync(module, source);
    const rendered = path.join(overlayDir, 'registry.mjs');
    fs.writeFileSync(rendered, renderEndpointsModule({ dir: apiDir, endpoints: [{ name: 'mcp', module }] }));
    return import(/* @vite-ignore */ pathToFileURL(rendered).href);
  }

  test('maps each endpoint to its functions, with no inherited key', async () => {
    const { endpoints } = await evaluate("export const GET = () => 'got';");
    expect(endpoints.mcp.GET()).toBe('got');
    expect(Object.getPrototypeOf(endpoints)).toBeNull();
    expect(Object.getPrototypeOf(endpoints.mcp)).toBeNull();
  });

  test.each([
    ['another name', "export const GET = () => 'got'; export const load = () => 1;", /exports 'load'/],
    ['a value that is no function', "export const GET = 'got';", /exports 'GET'/],
    ['nothing', 'export {};', /must export functions/]
  ])('refuses a module that exports %s', async (_, source, rule) => {
    await expect(evaluate(source)).rejects.toThrow(rule);
  });
});

/**
 * The project a function serves without an origin, over the environment's three modes and a stub client.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { hostlessProject } from './servedProjectEnv.ts';
import type { SupabaseClient } from './clients.ts';

const PROJECT = 'abcdef00-0000-0000-0000-000000000001';
const HOST_MODE = { PROJECT_RESOLUTION: 'host', ADMIN_ORIGIN: 'https://admin.example.org' };

/** Give the function these environment variables and no others. */
function environment(variables: Record<string, string>): void {
  vi.stubGlobal('Deno', { env: { get: (name: string) => variables[name] } });
}

/** A client whose one row read is recorded and answers with the given result. */
function stubClient(result: { data: unknown; error: unknown }) {
  const reads: Array<Array<string>> = [];
  const client = {
    from: (table: string) => ({
      select: (columns: string) => ({
        eq: (column: string, value: string) => ({
          async maybeSingle() {
            reads.push([table, columns, column, value]);
            return result;
          }
        })
      })
    })
  } as unknown as Pick<SupabaseClient, 'from'>;
  return { client, reads };
}

afterEach(() => vi.unstubAllGlobals());

describe('hostlessProject', () => {
  it.each([['active'], ['suspended']])('answers a project of the status %s with no origin', async (status) => {
    environment(HOST_MODE);
    const { client, reads } = stubClient({ data: { status }, error: null });
    await expect(hostlessProject(` ${PROJECT.toUpperCase()} `, client)).resolves.toEqual({
      projectId: PROJECT,
      origin: null
    });
    expect(reads).toEqual([['projects', 'status', 'id', PROJECT]]);
  });

  it.each([
    ['an archived project', { status: 'archived' }],
    ['an unknown project', null]
  ])('answers null for %s', async (_label, data) => {
    environment(HOST_MODE);
    await expect(hostlessProject(PROJECT, stubClient({ data, error: null }).client)).resolves.toBeNull();
  });

  it.each([['not-a-uuid'], [undefined], [7]])('answers null for %j without a read', async (projectId) => {
    environment(HOST_MODE);
    const { client, reads } = stubClient({ data: { status: 'active' }, error: null });
    await expect(hostlessProject(projectId, client)).resolves.toBeNull();
    expect(reads).toEqual([]);
  });

  it.each([
    ['single mode', { PUBLIC_PROJECT_ID: PROJECT }],
    ['an unusable mode', { PROJECT_RESOLUTION: 'host' }]
  ])('answers null in %s without a read', async (_label, variables) => {
    environment(variables);
    const { client, reads } = stubClient({ data: { status: 'active' }, error: null });
    await expect(hostlessProject(PROJECT, client)).resolves.toBeNull();
    expect(reads).toEqual([]);
  });

  it('throws the client error', async () => {
    environment(HOST_MODE);
    const error = new Error('denied');
    await expect(hostlessProject(PROJECT, stubClient({ data: null, error }).client)).rejects.toBe(error);
  });
});

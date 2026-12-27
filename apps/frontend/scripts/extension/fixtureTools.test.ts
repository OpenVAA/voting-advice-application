// @vitest-environment node
import { json } from '@sveltejs/kit';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { GET, POST } from '../../../../tests/downstream-fixture/instance/api/tools/server';
import type { RequestEvent } from '@sveltejs/kit';

/**
 * The downstream fixture's server of tools, called as a connected program calls it. It is the one upstream use of the packages only an endpoint may import, so it shows whether a new version of them still serves a downstream.
 */

const { readBearerCaller, readSettings } = vi.hoisted(() => ({ readBearerCaller: vi.fn(), readSettings: vi.fn() }));

vi.mock('$extension-server', () => ({
  readBearerCaller,
  readSettings,
  unauthorized: () => json({ error: 'unauthorized' }, { status: 401 })
}));

const PROJECT_ID = '00000000-0000-4000-8000-000000000001';
const OTHER_PROJECT_ID = '00000000-0000-4000-8000-000000000002';

/** Post a body to the endpoint. */
function post(body: unknown): Promise<Response> {
  const request = new Request('http://localhost/api/ext/tools', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify(body)
  });
  return POST({ request, fetch } as unknown as RequestEvent);
}

/** Post one JSON-RPC call and read its result, from a JSON body or an event stream. */
async function call(method: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  const response = await post({ jsonrpc: '2.0', id: 1, method, params });
  expect(response.status).toBe(200);
  const text = await response.text();
  const data = /^data: (.+)$/m.exec(text)?.[1] ?? text;
  return JSON.parse(data).result;
}

beforeEach(() => {
  readBearerCaller.mockReset().mockResolvedValue({
    listProjects: async () => ({ type: 'success', projects: [{ project_id: PROJECT_ID }] }),
    createWriter: (projectId: string) => ({ projectId })
  });
  readSettings.mockReset().mockResolvedValue({ type: 'read', values: { minimumAnswers: 5 } });
});

describe("the downstream fixture's server of tools", () => {
  test('a request without an accepted token is answered 401', async () => {
    readBearerCaller.mockResolvedValue(undefined);
    expect((await post({ jsonrpc: '2.0', id: 1, method: 'tools/list' })).status).toBe(401);
    expect(GET({} as RequestEvent).status).toBe(401);
  });

  test('it lists its one tool as read-only, with the input it takes', async () => {
    expect(await call('tools/list')).toMatchObject({
      tools: [
        {
          name: 'read_settings',
          annotations: { readOnlyHint: true },
          inputSchema: { type: 'object', required: ['project_id', 'group'] }
        }
      ]
    });
  });

  test('the tool reads a group of settings of a project the caller reaches', async () => {
    const result = await call('tools/call', {
      name: 'read_settings',
      arguments: { project_id: PROJECT_ID, group: 'matching' }
    });
    expect(result).toMatchObject({ content: [{ type: 'text', text: '{"minimumAnswers":5}' }] });
    expect(readSettings).toHaveBeenCalledExactlyOnceWith({ projectId: PROJECT_ID }, 'matching');
  });

  test.each([
    ['a project the caller does not reach', { project_id: OTHER_PROJECT_ID, group: 'matching' }],
    ['an input its schema refuses', { project_id: 'not a uuid', group: 'matching' }]
  ])('the tool reads nothing for %s', async (_, input) => {
    expect(await call('tools/call', { name: 'read_settings', arguments: input })).toMatchObject({ isError: true });
    expect(readSettings).not.toHaveBeenCalled();
  });

  test('several calls in one request are refused', async () => {
    const list = { jsonrpc: '2.0', id: 1, method: 'tools/list' };
    expect((await post([list, { ...list, id: 2 }])).status).toBe(400);
  });
});

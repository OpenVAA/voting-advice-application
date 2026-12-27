import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { readBearerCaller, readSettings, unauthorized } from '$extension-server';
import type { CallToolResult } from '@modelcontextprotocol/server';
import type { RequestEvent } from '@sveltejs/kit';
import type { BearerCaller } from '$extension-server';

/** `GET /api/ext/tools`: tells a program where to learn how to sign in. */
export function GET(event: RequestEvent): Response {
  return unauthorized(event);
}

/**
 * `POST /api/ext/tools`: a server of tools for connected programs (Model Context Protocol), with one tool that only reads.
 */
export async function POST(event: RequestEvent): Promise<Response> {
  const { request, fetch } = event;
  const caller = await readBearerCaller({ request, fetch });
  if (!caller) return unauthorized(event);
  const parsedBody: unknown = await request.json().catch(() => undefined);
  // A program's calls are counted by request, so one request may hold one call only.
  if (typeof parsedBody !== 'object' || parsedBody === null || Array.isArray(parsedBody))
    return json({ error: 'bad_request' }, { status: 400 });
  return createMcpHandler(() => toolsFor(caller)).fetch(request, { parsedBody });
}

/** The server of one request's tools, which act as its caller. */
function toolsFor(caller: BearerCaller): McpServer {
  const server = new McpServer({ name: 'downstream-fixture', version: '1.0.0' });
  server.registerTool(
    'read_settings',
    {
      description: "Read one group of a project's settings.",
      inputSchema: z.object({ project_id: z.uuid(), group: z.string() }),
      annotations: { readOnlyHint: true }
    },
    async ({ project_id: projectId, group }) => {
      const reached = await caller.listProjects();
      if (reached.type !== 'success') return refusal('The projects could not be read.');
      if (!reached.projects.some(({ project_id: id }) => id === projectId)) return refusal('There is no such project.');
      const outcome = await readSettings(caller.createWriter(projectId), group);
      if (outcome.type !== 'read') return refusal('The settings could not be read.');
      return { content: [{ type: 'text', text: JSON.stringify(outcome.values) }] };
    }
  );
  return server;
}

/** The answer of a tool that could not do what it was asked. */
function refusal(text: string): CallToolResult {
  return { isError: true, content: [{ type: 'text', text }] };
}

import { json } from '@sveltejs/kit';
import { previewProjectImport, readBearerCaller, readProjectLocales } from '$extension-server';
import { unauthorized } from '../lib/answers';
import type { RequestEvent } from '@sveltejs/kit';

/**
 * `GET /api/ext/preview/metadata`: what a program reads to find the service that issues its tokens.
 */
export function GET({ params, url }: RequestEvent): Response {
  if (params.extRest !== 'metadata') return json({ error: 'not_found' }, { status: 404 });
  return json({
    resource: `${url.origin}/api/ext/preview`,
    authorization_servers: ['https://auth.example.com'],
    bearer_methods_supported: ['header']
  });
}

/**
 * `POST /api/ext/preview/<project id>` with a project file's JSON: says what an import of it would do, as the user the bearer token stands for, and writes nothing.
 */
export async function POST({ request, params, url, fetch }: RequestEvent): Promise<Response> {
  const caller = await readBearerCaller({ request, fetch });
  if (!caller) return unauthorized(url.origin);
  const outcome = await caller.listProjects();
  const project = outcome.type === 'success' && outcome.projects.find(({ project_id: id }) => id === params.extRest);
  if (!project) return json({ error: 'not_found' }, { status: 404 });
  const locales = await readProjectLocales(project.project_id);
  if (!locales) return json({ error: 'unavailable' }, { status: 503 });
  const document: unknown = await request.json().catch(() => undefined);
  return json(await previewProjectImport(caller.createWriter(project.project_id), document, { locales }));
}

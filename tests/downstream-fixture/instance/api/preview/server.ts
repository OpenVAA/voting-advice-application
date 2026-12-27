import { json } from '@sveltejs/kit';
import { previewProjectImport, readBearerCaller, readProjectLocales, unauthorized } from '$extension-server';
import { notFound } from '../lib/answers';
import type { RequestEvent } from '@sveltejs/kit';

/** `GET /api/ext/preview`: tells a program where to learn how to sign in. */
export function GET(event: RequestEvent): Response {
  return unauthorized(event);
}

/**
 * `POST /api/ext/preview/<project id>` with a project file's JSON: says what an import of it would do, as the user the bearer token stands for, and writes nothing.
 */
export async function POST(event: RequestEvent): Promise<Response> {
  const { request, params, fetch } = event;
  const caller = await readBearerCaller({ request, fetch });
  if (!caller) return unauthorized(event);
  const outcome = await caller.listProjects();
  const project = outcome.type === 'success' && outcome.projects.find(({ project_id: id }) => id === params.extRest);
  if (!project) return notFound();
  const locales = await readProjectLocales(project.project_id);
  if (!locales) return json({ error: 'unavailable' }, { status: 503 });
  const document: unknown = await request.json().catch(() => undefined);
  return json(await previewProjectImport(caller.createWriter(project.project_id), document, { locales }));
}

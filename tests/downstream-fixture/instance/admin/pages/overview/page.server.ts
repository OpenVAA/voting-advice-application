import { createAdminWriter, listCallerProjects } from '$extension-server';
// reason: an overlay module has no #lib alias; the shared directory admin/lib/ is reached by a relative path, which the rule mistakes for the frontend's src/lib/.
// eslint-disable-next-line no-restricted-imports
import { readQueueSummary } from '../../lib/queue.server';
import type { RequestEvent } from '@sveltejs/kit';
// reason: an overlay module has no #lib alias; the shared directory admin/lib/ is reached by a relative path, which the rule mistakes for the frontend's src/lib/.
// eslint-disable-next-line no-restricted-imports
import type { QueueSummary } from '../../lib/queue.server';

/** One project of the caller's, as the overview lists it. */
export interface ProjectRow {
  id: string;
  name: string;
  status: string;
}

/** What the overview's load answers. */
export interface OverviewData {
  projects: { type: 'ok'; rows: Array<ProjectRow> } | { type: 'failure' };
  queue: QueueSummary;
}

/**
 * Reads the caller's projects, and the first page of the pending tasks across them through the request's admin writer.
 * @param event - The request.
 * @returns The projects and the queue summary, each `failure` when it could not be read.
 */
export async function load(event: RequestEvent): Promise<OverviewData> {
  const writer = createAdminWriter({ fetch: event.fetch, locals: event.locals });
  const [projects, queue] = await Promise.all([listCallerProjects({ locals: event.locals }), readQueueSummary(writer)]);
  return {
    projects:
      projects.type === 'success'
        ? {
            type: 'ok',
            rows: projects.projects.map(({ project_id, name, status }) => ({ id: project_id, name, status }))
          }
        : { type: 'failure' },
    queue
  };
}

export const actions = {
  /** Answers that the server was reached; the dispatcher has already admitted the caller. */
  ping: async () => ({ pong: true })
};

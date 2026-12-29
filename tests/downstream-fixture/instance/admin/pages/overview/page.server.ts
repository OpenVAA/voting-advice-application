import { createAdminWriter, listCallerProjects } from '$extension-server';
import { readQueueSummary } from '../../lib/queue.server';
import type { RequestEvent } from '@sveltejs/kit';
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
 * @param event - The request, for its `fetch` and `locals`.
 * @returns The projects and the queue summary, each `failure` when it could not be read.
 */
export async function load({ fetch, locals }: RequestEvent): Promise<OverviewData> {
  const writer = createAdminWriter({ fetch, locals });
  const [projects, queue] = await Promise.all([listCallerProjects({ fetch, locals }), readQueueSummary(writer)]);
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

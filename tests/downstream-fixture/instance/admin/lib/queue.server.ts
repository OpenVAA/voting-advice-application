import type { AdminWriter } from '$extension-server';

/** A string only this server module holds: the fixture's build check finds it in the server output and nowhere in the client output. */
export const FIXTURE_SERVER_MARKER = 'fixture-server-only-6f1c2a';

/** How many rows of the combined queue's first page the overview shows. */
const FIRST_ROWS = 5;

/** One row of the combined pending-tasks queue, as the overview shows it. */
export interface QueueRow {
  /** Unique among the rows: the project and the task. */
  key: string;
  projectId: string;
  projectName: string;
  kind: string;
}

/** The first page of the combined queue, summarised, or a failure. */
export type QueueSummary =
  { type: 'ok'; total: number; rows: Array<QueueRow>; source: typeof FIXTURE_SERVER_MARKER } | { type: 'failure' };

/**
 * Reads the first page of the pending tasks of every project the caller reaches and summarises it: the number of tasks and the first rows, each naming its project.
 * @param writer - The request's admin writer.
 * @returns The summary, or a failure when the queue could not be read.
 */
export async function readQueueSummary(writer: AdminWriter): Promise<QueueSummary> {
  const outcome = await writer.listPendingTasksAcross({ page: 1 });
  if (outcome.type !== 'success') return { type: 'failure' };
  const names = new Map(outcome.page.projects.map(({ id, name }) => [id, name]));
  return {
    type: 'ok',
    total: outcome.page.total,
    rows: outcome.page.rows.slice(0, FIRST_ROWS).map(({ project_id, task }) => ({
      key: `${project_id}:${task.id}`,
      projectId: project_id,
      projectName: names.get(project_id) ?? project_id,
      kind: task.kind
    })),
    source: FIXTURE_SERVER_MARKER
  };
}

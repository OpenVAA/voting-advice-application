import type { AdminWriter } from '#lib/api/adminWriter.ts';

/** What an Admin App Command works with. */
export type AdminCommandContext = {
  /** The admin's own writer on the request's project: every call through it is made as the admin, so the database decides it. */
  writer: AdminWriter;
  /** The request's `fetch` and `locals`, for the reads that are not the writer's. */
  fetch: Fetch;
  locals: Pick<App.Locals, 'supabase' | 'projectId'> & Partial<Pick<App.Locals, 'safeGetSession'>>;
  /** The origin the admin is on. */
  origin: string;
};

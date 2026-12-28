import type { AdminWriter } from '#lib/api/adminWriter.ts';
import type { JobRequest } from '#lib/server/admin/jobs/jobSource.ts';

/** What an Admin App Command works with. It reads and writes through its `writer` and is given no database client. Besides the `origin`, the only thing it has of the request is `jobRequest`, what a long-running job is started with. */
export type AdminCommandContext = {
  /** The admin's own writer on the request's project: every call through it is made as the admin, so the database decides it. */
  writer: AdminWriter;
  /** The locales the writer's project offers, its default first. */
  locales: ReadonlyArray<string>;
  /** What a job that outlives the request is started with. A caller with a bearer token has none, and starts no job. */
  jobRequest: JobRequest | undefined;
  /** The origin the admin is on. */
  origin: string;
};

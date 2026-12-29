import { createSupabaseJobClient } from '#lib/api/dataProvider.ts';
import { assertValidJobId } from './assertValidJobId';
import type { AdapterSource } from '#lib/api/dataProvider.ts';

/** What a job is given of the request that started it. */
export type JobRequest = { fetch: Fetch; locals: Pick<App.Locals, 'projectId' | 'safeGetSession'> };

/**
 * Build the source an admin job reads and writes through for its whole run: the project of the request that started it, and a client of the job's own over the initiating admin's verified session.
 *
 * A feature calls this as its first statement, ahead of its writer, its live job and its recorder, so an invalid start builds none of them.
 * @param args.jobId - The id of the job's `admin_jobs` row.
 * @param args.source - The initiating request's `fetch` and `event.locals`, read once here for the project and the session.
 * @returns The job's own source, which does not depend on the request outliving the call.
 * @throws If the job id is missing or blank, the request names no project, or no verified session is found.
 */
export async function createJobSource({
  jobId,
  source
}: {
  jobId: string;
  source: JobRequest;
}): Promise<AdapterSource> {
  // THE IDENTIFIER GUARD, AND IT IS FIRST — ahead of the credential work below and of everything the feature builds from the source, so an invalid start does no credential work and makes no outbound call.
  assertValidJobId(jobId);

  // The job acts for the project of the request that started it, and a request that names none starts no job.
  const { projectId } = source.locals;
  if (projectId === undefined) throw new Error('Cannot start an admin job: No project for this request.');

  // THIS JOB'S OWN CREDENTIAL, RESOLVED ONCE AND FIXED FOR THE WHOLE RUN — after the guard above and ahead of everything else, so an invalid start still does no credential work. `locals.safeGetSession` is this application's ONE verification path: it calls `getSession()` and then the `getUser()` round-trip that checks the token against Supabase Auth, and hands back nothing when that fails. Reading a jar or a header here instead would be a second verification path and a second thing to get wrong. Nothing in the run resolves it again: resolving mid-run would put the job back on the request's clock.
  const { session } = await source.locals.safeGetSession();

  // The job's own source, and it names a CLIENT rather than the request's `locals`. `createSupabaseJobClient` raises if the lookup above found no session, so a job that nobody authorised does not proceed anonymously. The transport is the plain global `fetch` rather than `source.fetch`: the request's `fetch` is scoped to a response this job outlives, and nothing the job does may depend on that response still being there.
  return {
    fetch: globalThis.fetch,
    client: createSupabaseJobClient({ accessToken: session?.access_token }),
    projectId
  };
}

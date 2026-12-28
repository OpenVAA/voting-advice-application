import { SupabaseAccountAdminWriter } from './adapters/supabase/adminWriter/supabaseAccountAdminWriter';
import { SupabaseAdminWriter } from './adapters/supabase/adminWriter/supabaseAdminWriter';
import { SupabasePreviewingAdminWriter } from './adapters/supabase/adminWriter/supabasePreviewingAdminWriter';
import { resolveAdapterConfig } from './dataProvider';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseDatabase } from './adapters/supabase/supabaseAdapter.type';
import type { AccountAdminWriter, UserProjectsOutcome } from './base/adminWriter/accounts.type';
import type { AdminWriter, PreviewingAdminWriter } from './base/adminWriter/adminWriter.type';
import type { AdapterSource } from './dataProvider';

export type * from './base/adminWriter/accounts.type';
export type * from './base/adminWriter/adminWriter.type';
export type * from './base/adminWriter/branding.type';
export type * from './base/adminWriter/collections.type';
export type * from './base/adminWriter/contestants.type';
export type * from './base/adminWriter/imports.type';
export type * from './base/adminWriter/jobs.type';
export type * from './base/adminWriter/mailings.type';
export type * from './base/adminWriter/nominations.type';
export type * from './base/adminWriter/officialList.type';
export type * from './base/adminWriter/outcomes.type';
export * from './base/adminWriter/pageSizes';
export type * from './base/adminWriter/previews.type';
export type * from './base/adminWriter/programs.type';
export type * from './base/adminWriter/project.type';
export type * from './base/adminWriter/questions.type';
export * from './base/adminWriter/rowDeletion';
export type * from './base/adminWriter/settings.type';
export type { SubdomainAvailability } from '@openvaa/app-shared';

/**
 * Obtain an `AdminWriter` for ONE request, or for ONE job.
 *
 * Every call returns a FRESH instance. A shared admin writer would be the worst-consequence instance of the shared-state defect: the two long-running admin features run for MINUTES, so a second admin starting a job would rebind the first job's writer mid-run and the first job's remaining writes would execute under the second admin's configuration. The rebind window would not be the gap between two statements — it would be the whole job — so each job gets its own writer.
 *
 * Like its sibling selectors, this module reads a client and is on `ADAPTER_BOUNDARY_ALLOWLIST`.
 * @param source - Where this request's or job's client comes from.
 * @returns An admin writer nothing else holds a reference to.
 */
export function createAdminWriter(source: AdapterSource): AdminWriter {
  return new SupabaseAdminWriter(resolveAdapterConfig(source));
}

/**
 * Obtain an admin writer that previews what a connected program may change, and changes nothing.
 * @param source - The program's own client, and the project.
 * @returns A writer nothing else holds a reference to.
 */
export function createPreviewingAdminWriter(source: AdapterSource): PreviewingAdminWriter {
  return new SupabasePreviewingAdminWriter(resolveAdapterConfig(source));
}

/**
 * Obtain the writer of the operations on accounts, and on the programs a user allows, for one request. It has no project, so it works also on a request that names none.
 * @param source - The request's `fetch` and `locals`, whose client is the request's own.
 * @returns A writer nothing else holds a reference to.
 */
export function createAccountAdminWriter({
  fetch,
  locals
}: {
  fetch: Fetch;
  locals: { supabase: SupabaseClient<SupabaseDatabase> };
}): AccountAdminWriter {
  return new SupabaseAccountAdminWriter(resolveAdapterConfig({ fetch, client: locals.supabase, projectId: null }));
}

/**
 * Every project the signed-in caller's grants reach, in every account and whatever its status, each with the widest grant that reaches it and the permissions the caller holds there. It needs no project, so it works before one is chosen.
 * @param source - The request's `fetch` and `locals`, whose client is the request's own.
 * @returns `success` with the projects, or a failure.
 */
export async function listCallerProjects(source: {
  fetch: Fetch;
  locals: { supabase: SupabaseClient<SupabaseDatabase> };
}): Promise<UserProjectsOutcome> {
  return createAccountAdminWriter(source).listCallerProjects();
}

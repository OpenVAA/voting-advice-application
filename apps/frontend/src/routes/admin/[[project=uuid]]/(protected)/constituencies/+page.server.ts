import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { loadConstituencyTree } from '#lib/server/admin/constituencyTree.ts';
import type { PageServerLoadEvent } from './$types';

/** The constituencies of the project, by constituency group. */
export async function load({ fetch, locals, parent }: PageServerLoadEvent) {
  return loadConstituencyTree(createAdminWriter({ fetch, locals }), await parent());
}

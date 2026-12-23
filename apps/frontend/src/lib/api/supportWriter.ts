import { SupabaseSupportWriter } from './adapters/supabase/supportWriter/supabaseSupportWriter';
import { resolveAdapterConfig } from './dataProvider';
import type { AdapterSource } from './dataProvider';

export type { FileTicketInput, FileTicketOutcome } from './adapters/supabase/supportWriter/supabaseSupportWriter';

/**
 * Obtain a `SupportWriter` for ONE request.
 *
 * Every call returns a FRESH instance, by the shape of its siblings: the support form files in the project of the page it is on, so each filing names its source and gets a writer bound to that project, never one another page or request rebound.
 * @param source - Where this request's client comes from.
 * @returns A support writer nothing else holds a reference to.
 */
export function createSupportWriter(source: AdapterSource): SupabaseSupportWriter {
  return new SupabaseSupportWriter(resolveAdapterConfig(source));
}

import { SupabaseSupportWriter } from './adapters/supabase/supportWriter/supabaseSupportWriter';
import { resolveAdapterConfig } from './dataProvider';
import type { SupportWriter } from './base/supportWriter.type';
import type { AdapterSource } from './dataProvider';

/**
 * Obtain a `SupportWriter` for ONE request.
 *
 * Every call returns a FRESH instance, bound to the project its source names. The app context's `fileSupportTicket` builds one for each filing.
 * @param source - Where this request's client comes from.
 * @returns A support writer nothing else holds a reference to.
 */
export function createSupportWriter(source: AdapterSource): SupportWriter {
  return new SupabaseSupportWriter(resolveAdapterConfig(source));
}

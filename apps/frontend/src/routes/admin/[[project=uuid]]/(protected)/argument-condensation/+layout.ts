/**
 * # An Admin App feature subtree's question data, loaded in PARALLEL with the root
 *
 * ## ⚠ ONE FILE, TWO HOMES
 *
 * This is one copy of a BYTE-IDENTICAL PAIR under `routes/admin/[[project=uuid]]/(protected)/`, one per feature subtree. It names neither feature on purpose — the directory it sits in already does — so a plain `diff` between the two copies is empty and an edit to one is mechanically an edit to both, so the two cannot drift apart.
 *
 * ## ⚠ The client comes from THIS route's own `data`, and must not go back to `await parent()`
 *
 * `parent()` does not resolve until the ROOT load has finished, and the root load makes four Supabase round-trips, so a client taken from `await parent()` would SERIALISE the read below behind them.
 *
 * The shape is the one `routes/(voters)/(located)/+layout.ts` carries: this subtree's own `+layout.server.ts` returns the filtered cookie array, a universal load has its OWN `data` SYNCHRONOUSLY with no `parent()` involved, and the client is rebuilt from that. Taking the array from the ancestor instead would look correct while reintroducing the serialisation, so the absence of `parent()` here is load-bearing rather than incidental.
 *
 * The parent protected load takes its client from `await parent()`: it awaits `parent()` unconditionally for other data anyway, so the client adds no wait to it.
 */

import { createDataProvider, createSupabaseUniversalClient } from '#lib/api/dataProvider.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { projectOfLoad } from '#lib/utils/loadProject.ts';

export async function load({ data, fetch }) {
  const lang = getLocale();

  // Rebuilt per pass from THIS route's own server-load data — see the docstring's second section for why it is not taken from the ancestor.
  const supabaseClient = createSupabaseUniversalClient({ fetch, cookies: data.supabaseCookies });
  const dataProvider = createDataProvider({ fetch, client: supabaseClient, projectId: projectOfLoad(data.projectId) });

  return {
    // ⚠ RETURNED UNAWAITED ON PURPOSE, exactly as it was before this route was de-serialised and exactly as the voter-side analog keeps its own reads. It streams, and SvelteKit resolves it after this load returns; that is safe under per-request instancing because the promise captures THIS request's own adapter, which nothing else can rebind. Awaiting it would convert streaming into blocking on the very path this file exists to unblock — do not "fix" it.
    questionData: dataProvider
      .getQuestionData({
        locale: lang
      })
      .catch((e) => e)
  };
}

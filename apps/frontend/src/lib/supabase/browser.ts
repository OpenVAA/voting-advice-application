import { createBrowserClient } from '@supabase/ssr';
import { PREVIEW_COOKIE, previewHeaders } from '#lib/preview/preview.ts';
import { constants } from '#lib/utils/constants.ts';
import { resolvePublishableKey } from './publishableKey';
import type { SupabaseDatabase } from '#lib/api/adapters/supabase/supabaseAdapter.type.ts';

let browserClient: ReturnType<typeof createBrowserClient<SupabaseDatabase>> | null = null;

/**
 * Get or create the browser-side Supabase client. Safe to call repeatedly.
 *
 * `@supabase/ssr`'s `createBrowserClient` already keeps one module-level client in a browser and returns it on every later call, discarding the options later callers pass. This memo gives that singleton one named entry point with one argument list. Never hand this factory, or `createBrowserClient` directly, a per-load or per-request value such as a SvelteKit load `fetch`: only the first caller's copy survives, and it outlives the load it belonged to.
 */
export function createSupabaseBrowserClient() {
  if (browserClient) return browserClient;
  browserClient = createBrowserClient<SupabaseDatabase>(constants.PUBLIC_SUPABASE_URL, resolvePublishableKey(), {
    global: { headers: previewHeaders(previewCookie()) }
  });
  return browserClient;
}

/** The secret of the preview link the visitor opened, as the document's cookies hold it when the client is made. A link is opened by a navigation that loads the document anew, so the one client of a document is made after it. */
function previewCookie(): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const prefix = `${PREVIEW_COOKIE}=`;
  return document.cookie
    .split('; ')
    .find((cookie) => cookie.startsWith(prefix))
    ?.slice(prefix.length);
}

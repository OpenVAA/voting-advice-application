import { createBrowserClient } from '@supabase/ssr';
import { cookieValues } from '#lib/auth/logoutDeadline.ts';
import { COOKIE } from '#lib/cookies/index.ts';
import { previewHeaders } from '#lib/preview/preview.ts';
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
  // The secret is read once, when the client is made: a preview link is opened by a navigation that loads the document anew, so a document's one client is made after it.
  browserClient = createBrowserClient<SupabaseDatabase>(constants.PUBLIC_SUPABASE_URL, resolvePublishableKey(), {
    global: {
      headers: previewHeaders(
        typeof document === 'undefined' ? undefined : cookieValues(document.cookie, COOKIE.preview)[0]
      )
    }
  });
  return browserClient;
}

import { UniversalAdapter } from '#lib/api/base/universalAdapter.ts';
import { safeRouteId } from '#lib/clientErrors/scrub.ts';
import { browser } from '$app/env';
import { page } from '$app/state';
import { supabaseAdapterMixin } from '../supabaseAdapter';
import { userAgent } from '../utils/userAgent';
import type { DataApiActionResult } from '#lib/api/base/actionResult.type.ts';
import type { FeedbackData, FeedbackWriter } from '#lib/api/base/feedbackWriter.type.ts';
import type { SupabaseAdapterConfig } from '../supabaseAdapter.type';

/**
 * Supabase implementation of the FeedbackWriter.
 *
 * Inserts into `public.feedback`. The table requires `project_id`, and it comes from the adapter's configured project id, resolved once at construction. The `anon_insert_feedback` RLS policy + rate-limit trigger gate the insert.
 */
export class SupabaseFeedbackWriter extends supabaseAdapterMixin(UniversalAdapter) implements FeedbackWriter {
  /**
   * @param config - This request's own client, its `fetch` and the locales it extracts JSONB in.
   *
   * Declared explicitly rather than inherited: the mixin's construct signature erases its parameter types, so without this signature an adapter built from any argument at all would typecheck.
   */
  constructor(config: SupabaseAdapterConfig) {
    super(config);
  }

  /**
   * Insert one feedback item. A missing `date` is set to now, and in the browser a missing `userAgent` is read from the browser, cut to the length the database stores, and a missing `routeId` is the page's route id (`page.route.id`) when it is a page route, never the page's address, which can carry a token.
   * @param data - The feedback to store.
   * @returns A `Promise` resolving to a success.
   * @throws When the insert fails.
   */
  async postFeedback(data: FeedbackData): Promise<DataApiActionResult> {
    data.date ??= new Date().toJSON();
    if (browser) {
      data.routeId ??= safeRouteId(page.route.id) ?? undefined;
      data.userAgent ??= userAgent() ?? undefined;
    }
    const { error } = await this.scopedFrom('feedback').insert({
      rating: data.rating ?? null,
      description: data.description ?? null,
      date: data.date,
      // The column is named `url` because its older rows hold page addresses.
      url: data.routeId ?? null,
      user_agent: data.userAgent ?? null
    });
    if (error) throw new Error(`postFeedback: ${error.message}`);

    return { type: 'success' as const };
  }
}

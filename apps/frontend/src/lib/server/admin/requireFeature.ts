import { FEATURE_KEYWORDS, isFeatureAllowed, log } from '@openvaa/app-shared';
import { error } from '@sveltejs/kit';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { t } from '#lib/i18n/index.ts';
import type { PlanFeature } from '@openvaa/app-shared';

/** Whether the request's project may use a feature: `unknown` when the project's list cannot be read. */
export type FeatureVerdict = 'enabled' | 'disabled' | 'unknown';

/**
 * Whether the request's project may use a feature.
 *
 * One of `FEATURE_KEYWORDS`, which are switched on for a project one by one, is looked up in the project's enabled features, or in the deployment's default when it has none; the database leaves out of both what the plan does. Any other feature is looked up in what the plan allows. Both are read with the caller's own session. It decides which pages are offered; the database refuses to start a job of a feature the project does not have.
 * @param source.fetch - The request-scoped `fetch`.
 * @param source.locals - The request's `event.locals`, carrying its client.
 * @param feature - The feature.
 * @returns `enabled` or `disabled`, or `unknown` when the list was refused or could not be read. A read that throws is logged with its message.
 */
export async function featureEnabled(
  { fetch, locals }: { fetch: Fetch; locals: App.Locals },
  feature: PlanFeature
): Promise<FeatureVerdict> {
  try {
    const writer = createAdminWriter({ fetch, locals });
    const outcome = FEATURE_KEYWORDS.some((switched) => switched === feature)
      ? await writer.getEnabledFeatures()
      : await writer.getAllowedFeatures();
    if (outcome.type !== 'success') return 'unknown';
    return isFeatureAllowed(outcome.features, feature) ? 'enabled' : 'disabled';
  } catch (e) {
    // The message alone: the read carries no address, and the thrown value is not logged whole.
    log.error('featureEnabled: the feature list could not be read', {
      reason: e instanceof Error ? e.message : String(e)
    });
    return 'unknown';
  }
}

/**
 * The page-load gate of a feature: a page of a feature the project does not have enabled answers 404.
 *
 * It awaits the parent first: SvelteKit runs a page's server load in parallel with its layouts' loads unless it awaits the parent, and awaiting it puts the `(protected)` layout's admin gate before the feature read. A caller that layout does not admit is answered with nothing read. A list that cannot be read leaves the page to that gate, and the database still refuses to start a job of a feature the project does not have.
 * @param event - The load event's `fetch`, `locals` and `parent`.
 * @param feature - The feature.
 * @returns Whether the layout admitted the caller; when `false`, the load returns no data of its own.
 * @throws A 404 error when the feature is not enabled for the project.
 */
export async function requireFeaturePage(
  { fetch, locals, parent }: { fetch: Fetch; locals: App.Locals; parent: () => Promise<{ admitted: boolean }> },
  feature: PlanFeature
): Promise<boolean> {
  const { admitted } = await parent();
  if (!admitted) return false;
  if ((await featureEnabled({ fetch, locals }, feature)) === 'disabled') error(404, t('error.404'));
  return true;
}

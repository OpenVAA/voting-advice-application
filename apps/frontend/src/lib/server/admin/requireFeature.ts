import { FEATURE_KEYWORDS, isFeatureAllowed, log } from '@openvaa/app-shared';
import { error, fail } from '@sveltejs/kit';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { t } from '#lib/i18n/index.ts';
import { requireAdminAction } from './requireAdminAction';
import type { PlanFeature } from '@openvaa/app-shared';
import type { ActionFailure } from '@sveltejs/kit';

/** Whether the request's project may use a feature: `unknown` when the project's list cannot be read. */
export type FeatureVerdict = 'enabled' | 'disabled' | 'unknown';

/** The refusal body the admin form actions speak. */
type FeatureActionFailure = { type: 'error'; error: string };

/**
 * Whether the request's project may use a feature.
 *
 * One of `FEATURE_KEYWORDS`, which are switched on for a project one by one, is looked up in the project's enabled features, or in the deployment's default when it has none; the database leaves out of both what the plan does. Any other feature is looked up in what the plan allows. Both are read with the caller's own session. The check runs on the server because the browser is not trusted to withhold a request for a feature it was not offered.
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
 * The form-action gate of a feature alone. It follows the admin gate: an action calls {@link requireAdminFeatureAction}, which runs both in that order.
 *
 * An `unknown` verdict refuses the action: the work it guards spends the deployment's model key, so a list that cannot be read closes it. {@link requireFeaturePage} treats `unknown` otherwise and leaves the page to the admin layout's gate.
 * @param source - The action's request-scoped `fetch` and `event.locals`.
 * @param feature - The feature.
 * @returns A 403 failure when the feature is not enabled, a 503 failure when the list cannot be read, or `undefined` when the action may proceed.
 */
export async function requireFeatureAction(
  source: { fetch: Fetch; locals: App.Locals },
  feature: PlanFeature
): Promise<ActionFailure<FeatureActionFailure> | undefined> {
  switch (await featureEnabled(source, feature)) {
    case 'enabled':
      return undefined;
    case 'disabled':
      return fail(403, { type: 'error', error: 'Feature not enabled' });
    case 'unknown':
      return fail(503, { type: 'error', error: 'Feature check failed' });
  }
}

/**
 * The whole gate of an Admin App form action that belongs to a feature: the admin gate, then the feature gate. A caller the admin gate refuses is answered with no feature read.
 *
 * Call this FIRST in the action, before the form body is read and before any writer or job is built. Order is the property, not presence: a gate placed after the writer call would let exactly the same work happen and would only change what is reported afterwards.
 * @param source - The action's request-scoped `fetch` and `event.locals`.
 * @param feature - The feature.
 * @returns The refusal of {@link requireAdminAction} or else of {@link requireFeatureAction}, or `undefined` when the action may proceed.
 */
export async function requireAdminFeatureAction(
  source: { fetch: Fetch; locals: App.Locals },
  feature: PlanFeature
): Promise<ActionFailure<FeatureActionFailure> | undefined> {
  return (await requireAdminAction(source)) ?? (await requireFeatureAction(source, feature));
}

/**
 * The page-load gate of a feature: a page of a feature the project does not have enabled answers 404.
 *
 * It awaits the parent first: SvelteKit runs a page's server load in parallel with its layouts' loads unless it awaits the parent, and awaiting it puts the `(protected)` layout's admin gate before the feature read. A caller that layout does not admit is answered with nothing read. A list that cannot be read leaves the page to that gate; the page's action still refuses.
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

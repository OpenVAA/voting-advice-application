import { TEST_CONDITION_PARAM } from '@openvaa/app-shared';
import { ID_PATTERN } from '#lib/analytics/constants.ts';

/**
 * The URL search parameter that carries a research tracking id, as in `?trackingId=<token>`.
 */
export const TRACKING_ID_PARAM = 'trackingId';

/**
 * The research parameters of an address, for a load to pass to `buildRoute` when it redirects. They are not persistent search params, because links inside the app do not carry them, so a redirect drops them unless they are passed explicitly, and the app reads them only from the address the navigation ends at.
 * @param searchParams - The search parameters of the address.
 * @returns The test condition and the tracking id, each only when it is 1 to 64 letters, digits, underscores or hyphens. Whether the condition is one the deployment defines is not checked.
 */
export function researchParamsOf(searchParams: URLSearchParams): { testCondition?: string; trackingId?: string } {
  const testCondition = searchParams.get(TEST_CONDITION_PARAM);
  const trackingId = searchParams.get(TRACKING_ID_PARAM);
  return {
    ...(testCondition && ID_PATTERN.test(testCondition) ? { [TEST_CONDITION_PARAM]: testCondition } : {}),
    ...(trackingId && ID_PATTERN.test(trackingId) ? { [TRACKING_ID_PARAM]: trackingId } : {})
  };
}

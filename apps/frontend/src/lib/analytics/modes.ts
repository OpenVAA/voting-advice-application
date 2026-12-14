import type { ConsentMode, VisitIdMode } from '@openvaa/app-shared';

export type { ConsentMode, VisitIdMode } from '@openvaa/app-shared';
export { CONSENT_MODES, VISIT_ID_MODES } from '@openvaa/app-shared';

/** The apps an event can belong to. */
export const ANALYTICS_APPS = ['voter', 'contestant', 'admin'] as const;

/** One of {@link ANALYTICS_APPS}. */
export type AnalyticsApp = (typeof ANALYTICS_APPS)[number];

/** What the server tells the browser about analytics. The provider itself is never part of it. */
export type AnalyticsProjection = {
  /** Whether a provider is configured, i.e. whether anything the browser sends is kept. */
  active: boolean;
  /** The consent mode of the deployment. */
  consentMode: ConsentMode;
  /** The visit-id mode of the deployment. */
  visitIdMode: VisitIdMode;
};

/** The projection of a deployment with no provider: nothing is kept, and the modes hold their defaults. */
export const INACTIVE_PROJECTION: AnalyticsProjection = { active: false, consentMode: 'gated', visitIdMode: 'memory' };

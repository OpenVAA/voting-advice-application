import type { ConsentMode, VisitIdMode } from '@openvaa/app-shared';

export type { ConsentMode, VisitIdMode } from '@openvaa/app-shared';
export { CONSENT_MODES, VISIT_ID_MODES } from '@openvaa/app-shared';

/** The apps an event can belong to. */
export const ANALYTICS_APPS = ['voter', 'contestant', 'admin'] as const;

/** One of {@link ANALYTICS_APPS}. */
export type AnalyticsApp = (typeof ANALYTICS_APPS)[number];

/**
 * Whose use an event records: `public`, a voter's or a contestant's own; `preview`, that of an app the public cannot open, by a holder of an Admin App grant or a visitor with a preview link; `admin`, that of the Admin App.
 */
export const ANALYTICS_USAGES = ['public', 'preview', 'admin'] as const;

/** One of {@link ANALYTICS_USAGES}. */
export type AnalyticsUsage = (typeof ANALYTICS_USAGES)[number];

/** The analytics state the browser acts on: as the server sends it, the deployment's values; in the send policy, those values with the project's stored settings applied by `effectiveProjection`. The provider itself is never part of it. */
export type AnalyticsProjection = {
  /** Whether analytics is on. `false` when no provider is configured, on the deployment's own hosts in `host` mode, and, once the project's settings are applied, when the project has switched analytics off. */
  active: boolean;
  /** The consent mode: the deployment's, or the project's own once its settings are applied. */
  consentMode: ConsentMode;
  /** The visit-id mode: the deployment's, or the project's own once its settings are applied. */
  visitIdMode: VisitIdMode;
  /** Whether the deployment declares that everyone who arrives with a research tracking id has already consented to the collection (`ANALYTICS_RESEARCH_PRIOR_CONSENT`). */
  researchPriorConsent: boolean;
};

/** The projection where nothing is sent: no provider, a host of the deployment itself, or a page whose data holds no projection. The modes hold their defaults. */
export const INACTIVE_PROJECTION: AnalyticsProjection = {
  active: false,
  consentMode: 'gated',
  visitIdMode: 'memory',
  researchPriorConsent: false
};

import type { StoredSettings } from '@openvaa/app-shared';
import type { AnalyticsProjection, ConsentMode, VisitIdMode } from './modes';

/** The analytics settings a project stores; every member optional. */
export type ProjectAnalyticsSettings = NonNullable<StoredSettings['analytics']>;

/**
 * The analytics projection that applies to a project. The deployment's environment decides whether a provider is present and supplies the default modes; the project's stored values replace the modes and can only switch analytics off, never on where the deployment has no provider. A project that stores none of them gets the deployment's projection unchanged.
 * @param deployment - The deployment's projection.
 * @param project - The project's stored analytics settings, if any.
 */
export function effectiveProjection(
  deployment: AnalyticsProjection,
  project: ProjectAnalyticsSettings | undefined
): AnalyticsProjection {
  return {
    active: deployment.active && project?.enabled !== false,
    ...effectiveModes(deployment, project),
    ...(deployment.researchPriorConsent ? { researchPriorConsent: true as const } : {})
  };
}

/**
 * The consent and visit-id modes that apply to a project: each mode the project stores, else the deployment's.
 * @param deployment - The deployment's modes, from its environment.
 * @param project - The project's stored analytics settings, if any.
 */
export function effectiveModes(
  deployment: { consentMode: ConsentMode; visitIdMode: VisitIdMode },
  project: ProjectAnalyticsSettings | undefined
): { consentMode: ConsentMode; visitIdMode: VisitIdMode } {
  return {
    consentMode: project?.consentMode ?? deployment.consentMode,
    visitIdMode: project?.visitIdMode ?? deployment.visitIdMode
  };
}

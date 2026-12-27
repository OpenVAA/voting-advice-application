import type { PlanFeature } from '@openvaa/app-shared';

export type PlanNoticeProps = {
  /**
   * The features that what is set up here belongs to.
   */
  features: ReadonlyArray<PlanFeature>;
};

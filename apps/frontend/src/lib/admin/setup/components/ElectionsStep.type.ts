import type { SetupStepProps } from './SetupStepProps.type';

export type ElectionsStepProps = SetupStepProps & {
  /**
   * Gives the number of a new election, a different one on every call.
   */
  nextNumber: () => number;
};

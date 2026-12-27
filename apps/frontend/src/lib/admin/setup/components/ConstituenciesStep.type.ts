import type { SetupStepProps } from './SetupStepProps.type';

export type ConstituenciesStepProps = SetupStepProps & {
  /**
   * The name of an election as it is shown, by its index.
   */
  electionName: (index: number) => string;
};

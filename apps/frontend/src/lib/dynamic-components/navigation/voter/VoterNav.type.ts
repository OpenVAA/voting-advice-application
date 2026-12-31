import type { NavigationProps } from '../Navigation.type';

export type VoterNavProps = NavigationProps & {
  /**
   * Called when the voter chooses to clear their answers, for the page to clear them or to ask first.
   */
  onClearAnswers: () => void;
};

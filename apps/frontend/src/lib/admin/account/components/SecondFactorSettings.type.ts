import type { SecondFactorState } from '#lib/api/base/dataWriter.type.ts';

export type SecondFactorSettingsProps = {
  /**
   * The state of the account's second factor, read again after each change.
   */
  state: Pick<SecondFactorState, 'enrolled' | 'required'> | null | undefined;
  /**
   * The id of the section's heading, which an address can name.
   */
  headingId: string;
};

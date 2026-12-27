import type { LocalizedFieldLocale } from '#lib/admin/components/localizedField/index.ts';
import type { RegistrationValue } from '#lib/admin/settings/settingsForm.ts';
import type { SetupAnswers } from '../projectSetup';

/** A name as the wizard shows it. */
export type ShownName = {
  /**
   * The name's text; empty when it has none.
   */
  text: string;
  /**
   * The language the text is in; none for a text in the UI's language that stands in for a missing name.
   */
  lang?: string;
};

export type SetupSummaryProps = {
  /**
   * The answers.
   */
  answers: SetupAnswers;
  /**
   * Who uses the Contestant App by the answers, and how they register.
   */
  registration: RegistrationValue;
  /**
   * The project's languages by the answers, the default first.
   */
  locales: ReadonlyArray<LocalizedFieldLocale>;
  /**
   * The name of an election, by its index.
   */
  electionName: (index: number) => ShownName;
  /**
   * The name of a constituency group, by its external id.
   */
  groupName: (id: string) => ShownName;
  /**
   * Whether the answers replace those of an earlier setup.
   */
  again: boolean;
  /**
   * Whether voters can open the application.
   */
  openForVoters: boolean;
};

import type { LocaleRouting } from '#lib/i18n/routing.ts';
import type { SetupAnswers, SetupOptions, SetupStep } from '../projectSetup';

export type SetupStepFormProps = {
  /**
   * The step the form asks and saves.
   */
  step: SetupStep;
  /**
   * Bindable: the answers as they are on the page, whose members of this step the form changes in place.
   */
  answers: SetupAnswers;
  /**
   * The answers as they are stored, sent for the other steps.
   */
  stored: SetupAnswers;
  /**
   * Whether the step has been saved before.
   */
  saved: boolean;
  /**
   * What the answers are read against.
   */
  options: SetupOptions;
  /**
   * Gives the number of a new election, a different one on every call.
   */
  nextNumber: () => number;
  /**
   * Called once the step is saved, with the answers sent and the languages the project is then served in.
   */
  onSaved: (answers: SetupAnswers, routing: LocaleRouting) => void | Promise<void>;
};

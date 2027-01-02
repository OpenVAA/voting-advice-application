import type { RegistrationStepData } from '#lib/server/admin/projectSetup.ts';
import type { RegistrationAnswer, RegistrationOffer } from '../registration';

export type RegistrationStepProps = {
  /**
   * The step as it is stored and what it is chosen from.
   */
  data: RegistrationStepData;
  /**
   * The ways of registering this deployment has.
   */
  modes: RegistrationOffer['modes'];
  /**
   * The answer as it is on the page.
   */
  answer: RegistrationAnswer;
  /**
   * Called with every new answer.
   */
  onChange: (answer: RegistrationAnswer) => void;
  /**
   * The address of the settings where the Contestant App is opened, for a user who can open them.
   */
  settingsHref?: string;
  /**
   * Called once the answer is saved.
   */
  onSaved: () => void | Promise<void>;
};

import type { LocalizedFieldLocale } from '#lib/admin/components/localizedField/index.ts';
import type { SetupAnswers } from '../projectSetup';

/** What a step of the wizard is given. */
export type SetupStepProps = {
  /**
   * Bindable: the answers, whose members the step changes in place.
   */
  answers: SetupAnswers;
  /**
   * The project's languages by the answers, the default first.
   */
  locales: ReadonlyArray<LocalizedFieldLocale>;
  /**
   * The error of a field, named by `setupField`, in words.
   */
  errorOn: (field: string) => string | undefined;
};

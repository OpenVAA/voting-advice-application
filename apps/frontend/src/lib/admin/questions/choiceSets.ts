import { tIn } from '#lib/i18n/index.ts';
import type { TranslationKey } from '#types/index.ts';

/**
 * Ready-made sets of choices, whose words come in every language of the project.
 */

const LABELS = 'adminApp.questions.editor.choices.sets.labels';

/** The sets, by the last part of the key of their name, `adminApp.questions.editor.choices.sets.<name>`. */
const CHOICE_SETS = {
  agree5: ['stronglyDisagree', 'disagree', 'neutral', 'agree', 'stronglyAgree'],
  agree4: ['stronglyDisagree', 'disagree', 'agree', 'stronglyAgree'],
  yesNo: ['yes', 'no']
} as const;

/** The name of a set. */
export type ChoiceSetName = keyof typeof CHOICE_SETS;

/** The names of the sets, in the order they are offered. */
export const CHOICE_SET_NAMES = Object.keys(CHOICE_SETS) as Array<ChoiceSetName>;

/**
 * The labels of a set's choices, each by language.
 * @param name - The set.
 * @param locales - The project's languages.
 */
export function choiceSetLabels(name: ChoiceSetName, locales: ReadonlyArray<string>): Array<Record<string, string>> {
  return CHOICE_SETS[name].map((word) =>
    Object.fromEntries(locales.map((locale) => [locale, tIn(`${LABELS}.${word}` as TranslationKey, {}, locale)]))
  );
}

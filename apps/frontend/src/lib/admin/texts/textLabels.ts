import type { TranslationKey } from '#types/index.ts';
import type { TextState } from './textQuery';
import type { TextApp, TextProblemCode } from './textRules';

/** The name of each app that a text can belong to. */
export const TEXT_APP_LABELS: Readonly<Record<TextApp, TranslationKey>> = {
  voter: 'adminApp.texts.apps.voter',
  contestant: 'adminApp.texts.apps.contestant',
  admin: 'adminApp.texts.apps.admin',
  mail: 'adminApp.texts.apps.mail',
  extension: 'adminApp.texts.apps.extension'
};

/** The name of each state that the texts can be filtered by. */
export const TEXT_STATE_LABELS: Readonly<Record<TextState, TranslationKey>> = {
  changed: 'adminApp.texts.states.changed',
  broken: 'adminApp.texts.states.broken',
  unused: 'adminApp.texts.states.unused'
};

/** The sentence that says each problem of a text, which takes the problem's params. */
export const TEXT_PROBLEM_LABELS: Readonly<Record<TextProblemCode, TranslationKey>> = {
  syntax: 'adminApp.texts.problems.syntax',
  missingOther: 'adminApp.texts.problems.missingOther',
  missingParameters: 'adminApp.texts.problems.missingParameters',
  unknownParameters: 'adminApp.texts.problems.unknownParameters',
  misusedParameters: 'adminApp.texts.problems.misusedParameters',
  quoted: 'adminApp.texts.problems.quoted',
  unknownTags: 'adminApp.texts.problems.unknownTags',
  unbalancedTags: 'adminApp.texts.problems.unbalancedTags',
  tooLong: 'adminApp.texts.problems.tooLong',
  lineBreak: 'adminApp.texts.problems.lineBreak'
};

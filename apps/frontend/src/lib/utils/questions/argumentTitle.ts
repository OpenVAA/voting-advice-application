import { ARGUMENT_TYPE } from '@openvaa/app-shared';
import type { ArgumentType } from '@openvaa/app-shared';
import type { TranslationKey } from '#types/index.ts';

/** The title of a group of arguments by what it argues. The title of arguments for a choice takes the choice's label as `option`. */
export const ARGUMENT_TITLE_KEYS: Readonly<Record<ArgumentType, TranslationKey>> = {
  [ARGUMENT_TYPE.BooleanCons]: 'questions.arguments.con',
  [ARGUMENT_TYPE.BooleanPros]: 'questions.arguments.pro',
  [ARGUMENT_TYPE.CategoricalPros]: 'questions.arguments.proCategory',
  [ARGUMENT_TYPE.LikertCons]: 'questions.arguments.con',
  [ARGUMENT_TYPE.LikertPros]: 'questions.arguments.pro'
};

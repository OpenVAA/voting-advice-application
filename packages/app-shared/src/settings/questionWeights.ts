import { z } from 'zod';
import { LocalizedStringSchema } from '../data/schemas/localizedString.schema';
import type { LocalizedString } from '../data/localized.type';
import type { Expect, MutuallyAssignable } from './schemaParity.type';

/**
 * The weight a question has when the voter has not given it one. Every list of weight options holds exactly one option with this weight, which is the option selected by default. A question with this weight is never stored as weighted.
 */
export const DEFAULT_QUESTION_WEIGHT = 1;

/**
 * One option the voter can pick to say how much a question matters to them.
 */
export type QuestionWeightOption = {
  /**
   * The weight the question gets in matching, a positive finite number.
   */
  weight: number;
  /**
   * The option's label. When absent, the label is the weight formatted for the locale followed by `×`, e.g. `0,5×` in Finnish.
   */
  label?: LocalizedString;
};

/**
 * The preset lists of weight options:
 * - `half-normal-double`: half (0.5), normal (1) and double (2) weight
 * - `normal-double`: normal (1) and double (2) weight
 */
export const QUESTION_WEIGHT_PRESETS = {
  'half-normal-double': [{ weight: 0.5 }, { weight: 1 }, { weight: 2 }],
  'normal-double': [{ weight: 1 }, { weight: 2 }]
} as const satisfies Record<string, ReadonlyArray<QuestionWeightOption>>;

/**
 * The names of the preset lists of weight options, see {@link QUESTION_WEIGHT_PRESETS}.
 */
export const QUESTION_WEIGHT_PRESET_NAMES = ['half-normal-double', 'normal-double'] as const satisfies ReadonlyArray<
  keyof typeof QUESTION_WEIGHT_PRESETS
>;

/**
 * The name of a preset list of weight options, see {@link QUESTION_WEIGHT_PRESETS}.
 */
export type QuestionWeightPresetName = (typeof QUESTION_WEIGHT_PRESET_NAMES)[number];

/**
 * The question weights setting: `'none'` offers the voter no weights, a preset name offers that preset's options, and a list offers its own options. A list holds at least two options with distinct positive weights, exactly one of which has the weight {@link DEFAULT_QUESTION_WEIGHT}.
 */
export type QuestionWeightsSetting = 'none' | QuestionWeightPresetName | Array<QuestionWeightOption>;

/**
 * The schema of {@link QuestionWeightsSetting}, strict at every level.
 */
export const QuestionWeightsSettingSchema = z.union([
  z.literal('none'),
  z.enum(QUESTION_WEIGHT_PRESET_NAMES),
  z
    .array(
      z.strictObject({
        weight: z.number().positive(),
        label: LocalizedStringSchema.optional()
      })
    )
    .min(2, { message: 'A list of question weight options must hold at least two options' })
    .refine((options) => options.filter((o) => o.weight === DEFAULT_QUESTION_WEIGHT).length === 1, {
      message: `A list of question weight options must hold exactly one option with weight ${DEFAULT_QUESTION_WEIGHT}`
    })
    .refine((options) => new Set(options.map((o) => o.weight)).size === options.length, {
      message: 'The weights of question weight options must be distinct'
    })
]);

/**
 * A compile-time check that {@link QuestionWeightsSettingSchema} describes exactly {@link QuestionWeightsSetting}.
 */
export type QuestionWeightsSettingSchemaParity = Expect<
  MutuallyAssignable<z.infer<typeof QuestionWeightsSettingSchema>, QuestionWeightsSetting>
>;

/**
 * The weight options a setting offers the voter.
 * @param setting - The question weights setting
 * @returns No options for `'none'`, the preset's options for a preset name, and a list as given
 */
export function getQuestionWeightOptions(setting: QuestionWeightsSetting): ReadonlyArray<QuestionWeightOption> {
  if (setting === 'none') return [];
  if (typeof setting === 'string') return QUESTION_WEIGHT_PRESETS[setting];
  return setting;
}

/**
 * Whether answering a single-choice or boolean question moves to the next question.
 * @param autoAdvance - The `questions.autoAdvance` setting
 * @param questionWeights - The `matching.questionWeights` setting
 * @returns The explicit `autoAdvance` when set; otherwise `true` when the weights offer no options and `false` when they do
 */
export function resolveAutoAdvance({
  autoAdvance,
  questionWeights
}: {
  autoAdvance?: boolean;
  questionWeights: QuestionWeightsSetting;
}): boolean {
  return autoAdvance ?? getQuestionWeightOptions(questionWeights).length === 0;
}

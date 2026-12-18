import { isMultipleChoiceCategoricalQuestion } from '@openvaa/data';
import { EnumeratedFilter } from './enumeratedFilter';
import { isMissing } from '../../missingValue';
import { FILTER_TYPE } from '../base';
import type { Entity, MaybeWrappedEntity } from '@openvaa/core';
import type { AnyChoice } from '@openvaa/data';
import type { MaybeMissing } from '../../missingValue';
import type { ChoiceQuestion, FilterOptions } from '../base';

/**
 * A filter for single or multiple choice questions
 */
export class ChoiceQuestionFilter<TEntity extends MaybeWrappedEntity = MaybeWrappedEntity> extends EnumeratedFilter<
  TEntity,
  AnyChoice['id'],
  AnyChoice
> {
  readonly filterType = FILTER_TYPE.ChoiceQuestionFilter;

  declare readonly options: FilterOptions<TEntity> & {
    question: ChoiceQuestion;
    /** The type is always the type of the AnyChoice id */
    type: 'string';
    multipleValues?: boolean;
  };

  /**
   * Create a filter for single or multiple choice questions
   * @param question - The single or multiple choice question
   * @param locale - The locale is used for value sorting
   * @param name -  Optional name for use when displaying the filter
   */
  constructor(
    {
      question,
      name,
      entityGetter
    }: { question: ChoiceQuestion; name?: string; entityGetter?: (target: TEntity) => Entity },
    public locale: string
  ) {
    super({
      question,
      name,
      entityGetter,
      type: 'string',
      multipleValues: isMultipleChoiceCategoricalQuestion(question)
    });
  }

  /**
   * Compare to values for sorting. Note that missing values are always sorted to the end, and so is an id the question does not list.
   */
  compareValues(a: AnyChoice['id'], b: AnyChoice['id']): number {
    const labelA = this.options.question.getChoice(a)?.label;
    const labelB = this.options.question.getChoice(b)?.label;
    if (labelA == null) return labelB == null ? 0 : 1;
    if (labelB == null) return -1;
    return labelA.localeCompare(labelB, this.locale);
  }

  /**
   * Process a value and its count for display. An id the question does not list has no `object`, like a missing value.
   */
  processValueForDisplay(
    value: MaybeMissing<AnyChoice['id']>,
    count: number
  ): {
    value: MaybeMissing<AnyChoice['id']>;
    count: number;
    object?: AnyChoice;
  } {
    return {
      value,
      count,
      object: isMissing(value) ? undefined : this.options.question.getChoice(value)
    };
  }
}

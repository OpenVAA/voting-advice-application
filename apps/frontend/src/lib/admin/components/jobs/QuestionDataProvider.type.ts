import type { Snippet } from 'svelte';
import type { DPDataType } from '#lib/api/base/dataTypes.ts';

export type QuestionDataProviderProps = {
  /**
   * The promise of the question data a layout load returns.
   */
  questionData: Promise<DPDataType['questions'] | Error>;
  /**
   * The content rendered once the data is provided.
   */
  children: Snippet;
};

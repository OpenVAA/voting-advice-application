import type { AnyQuestionVariant } from '@openvaa/data';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { EntityDetailsProps } from './EntityDetails.type';

export type EntityInfoProps = SvelteHTMLElements['div'] & {
  /**
   * A possibly wrapped entity, e.g. a candidate or a party, or its `Match`.
   */
  entity: EntityDetailsProps['entity'];
  /**
   * An array of `info` questions.
   */
  questions: Array<AnyQuestionVariant>;
};

import type { SvelteHTMLElements } from 'svelte/elements';
import type { EffectiveStatus } from '../listModel.ts';
import type { ReadinessReason } from '../readiness.ts';

export type QuestionStatusProps = SvelteHTMLElements['div'] & {
  /**
   * Whether voters see the question.
   */
  status: EffectiveStatus;
  /**
   * What the question lacks before it may be published. Shown only while the question itself is a draft.
   */
  reasons: ReadonlyArray<ReadinessReason>;
  /**
   * The id of the readiness line, which the question's publish action names as its reason.
   */
  id: string;
};

import type { Id } from '@openvaa/core';
import type { HTMLAttributes } from 'svelte/elements';

/**
 * The props of `ResultsPreview`: the attributes of its root `<div>`, the current question and what a chip does.
 */
export type ResultsPreviewProps = HTMLAttributes<HTMLDivElement> & {
  /**
   * The id of the question on the page. When it changes, the preview decides again whether to open by itself.
   */
  questionId: Id;
  /**
   * Called with the match whose chip the voter activated, to show the entity's details.
   */
  onOpenEntity: (entity: MaybeWrappedEntityVariant) => void;
};

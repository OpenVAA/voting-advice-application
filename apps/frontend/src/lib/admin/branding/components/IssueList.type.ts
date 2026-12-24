import type { CustomizationValidationIssue } from '@openvaa/app-shared';
import type { SvelteHTMLElements } from 'svelte/elements';

export type IssueListProps = SvelteHTMLElements['ul'] & {
  /**
   * The issues to list, in their order.
   */
  issues: ReadonlyArray<CustomizationValidationIssue>;
};

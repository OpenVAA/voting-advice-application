import type { Snippet } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { ErrorSummaryItem } from '../errorSummary';
import type { FormStatus } from '../formActions';

/**
 * What an editor's own check of a save answers: `invalid` when it found errors, which the caller then gives as `errors`; `ask` when it has opened a question that must be answered first; undefined to send the save.
 */
export type EditorSubmitCheck = (options: {
  /** Whether the save follows an answered question, and so must not be asked about again. */
  confirmed: boolean;
}) => 'invalid' | 'ask' | undefined;

export type EditorFormProps = Omit<SvelteHTMLElements['form'], 'children' | 'onsubmit' | 'method' | 'novalidate'> & {
  /**
   * The start of the `data-testid`s of the form's parts.
   */
  testIdPrefix: string;
  /**
   * The text of the save button.
   */
  submitLabel: string;
  /**
   * Where Cancel goes, without asking about unsaved changes.
   */
  cancelHref: string;
  /**
   * The version of the row a save replaces, posted as `expectedVersion`. Leave it out for a new row.
   */
  version?: string;
  /**
   * Whether the last save was refused over a newer version of the row. `version` is then the newer one. @default false
   */
  conflict?: boolean;
  /**
   * Whether the form posts only what was edited, so that a save over a newer version keeps the other changes in it. The conflict message then says so. @default false
   */
  editsOnly?: boolean;
  /**
   * Called once the page's data has been read again from the conflict's Reload.
   */
  onReload?: () => void;
  /**
   * Whether the form is mounted with the values of a refused save, which may be sent again unchanged. @default false
   */
  resubmittable?: boolean;
  /**
   * Whether the form is mounted after a save, and so puts focus on the save button. @default false
   */
  saved?: boolean;
  /**
   * The errors of the last refused save, in the order of the fields.
   */
  errors?: ReadonlyArray<ErrorSummaryItem>;
  /**
   * Why the last save was refused, when it was not over the fields.
   */
  refusal?: string;
  /**
   * What the refusal offers to do.
   */
  refusalAction?: Snippet;
  /**
   * What the page's action last answered. A dismissed refusal is shown again when it changes.
   */
  reply?: unknown;
  /**
   * The page's outcome, shown above the save button.
   */
  status?: FormStatus;
  /**
   * The editor's own check of a save, before it is sent.
   */
  check?: EditorSubmitCheck;
  /**
   * The `<form>`, bindable, for reading its fields.
   */
  element?: HTMLFormElement;
  /**
   * The fields.
   */
  children: Snippet;
};

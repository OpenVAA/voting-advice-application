import type { Snippet } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { CommandFormResult } from '#lib/commands/index.ts';
import type { ErrorSummaryItem } from '../errorSummary';
import type { FormStatus } from '../formActions';

/**
 * What an editor's own check of a save answers: `invalid` when it found errors, which the caller then gives as `errors`; `ask` when it has opened a question that must be answered first; undefined to send the save.
 */
export type EditorSubmitCheck = (options: {
  /** Whether the save follows an answered question, and so must not be asked about again. */
  confirmed: boolean;
}) => 'invalid' | 'ask' | undefined;

/** Saves an editor's form: reads its fields into a payload and calls a Command. */
export type EditorSave = (
  fields: FormData,
  options: {
    /** Whether the save follows an answered question. */
    confirmed: boolean;
    /** The version of the row the save replaces, empty for a new one. */
    version: string;
  }
) => Promise<CommandFormResult>;

export type EditorFormProps = Omit<
  SvelteHTMLElements['form'],
  'children' | 'onsubmit' | 'action' | 'method' | 'novalidate'
> & {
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
   * Save what the form holds, by calling a Command.
   */
  save: EditorSave;
  /**
   * The version of the row a save replaces. Leave it out for a new row.
   */
  version?: string;
  /**
   * Whether the last save was refused over a newer version of the row. `version` is then the newer one. @default false
   */
  conflict?: boolean;
  /**
   * Whether the form sends only what was edited, so that a save over a newer version keeps the other changes in it. The conflict message then says so. @default false
   */
  editsOnly?: boolean;
  /**
   * What the editor holds outside the form's fields, JSON-serializable. A change of it is an unsaved change, as a change of a field is.
   */
  edits?: unknown;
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
   * What the last save answered. A dismissed refusal is shown again when it changes.
   */
  reply?: unknown;
  /**
   * The page's outcome, shown beside the save button.
   */
  status?: FormStatus;
  /**
   * What else to know before saving, shown below the state.
   */
  note?: Snippet;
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

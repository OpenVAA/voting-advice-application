import type { SvelteHTMLElements } from 'svelte/elements';
import type { TransferDescription } from '../importDescription.type';
import type { ImportPlan } from '../importPlan.type';
import type { ImportParsedFile } from '../importSession.svelte';

/** The facts of a parsed file its file line states. */
export type ImportPreviewFile = Pick<ImportParsedFile, 'fileName' | 'fileFormat' | 'version' | 'separator' | 'rows'>;

export type ImportPreviewProps = SvelteHTMLElements['div'] & {
  /**
   * The plan to show.
   */
  plan: ImportPlan;
  /**
   * The parsed file, whose name, format and size the file line states.
   */
  read: ImportPreviewFile;
  /**
   * Whether the confirmation is ticked. @default false
   */
  confirmed?: boolean;
  /**
   * Called with the confirmation's new state when the admin ticks or unticks it.
   */
  onConfirm?: (checked: boolean) => void;
  /**
   * Whether the links the file leaves out are removed. @default false
   */
  removeLinks?: boolean;
  /**
   * Called with the choice's new state when the admin chooses to remove or to keep the links the file leaves out.
   */
  onRemoveLinks?: (checked: boolean) => void;
  /**
   * Whether the file is compared with the stored rows only once its errors are fixed. @default false
   */
  serverCheckPending?: boolean;
  /**
   * The display names of the rows the plan's rows refer to, by external id, for an updated row's meta line.
   */
  referenceNames?: Readonly<Record<string, string>>;
  /**
   * The import.
   */
  description: TransferDescription;
};

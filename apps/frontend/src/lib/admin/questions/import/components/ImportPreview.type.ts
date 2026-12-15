import type { SvelteHTMLElements } from 'svelte/elements';
import type { ImportPlan } from '../importPlan.type';
import type { ImportParsedFile } from '../importSession.svelte';

/** The facts of a parsed file its file line states. */
export type ImportPreviewFile = Pick<ImportParsedFile, 'fileName' | 'format' | 'version' | 'separator' | 'rows'>;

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
   * The project's default locale, a row title's first fallback after the UI locale.
   */
  defaultLocale: string;
  /**
   * Whether the acknowledgement of the answered questions' changes is ticked. @default false
   */
  acknowledged?: boolean;
  /**
   * Called with the acknowledgement's new state when the admin ticks or unticks it.
   */
  onAcknowledge?: (checked: boolean) => void;
  /**
   * Whether the file is compared with the stored questions only once its errors are fixed. @default false
   */
  serverCheckPending?: boolean;
  /**
   * The display name of each category by its external id, for an updated question's meta line.
   */
  categoryNames?: Readonly<Record<string, string>>;
  /**
   * The prefix of the ids of the region's heading, the sections' headings and the acknowledgement. @default a generated id
   */
  idPrefix?: string;
};

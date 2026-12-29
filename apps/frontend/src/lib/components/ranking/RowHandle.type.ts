import type { Attachment } from 'svelte/attachments';

export type RowHandleProps = {
  /**
   * The row's zero-based index.
   */
  index: number;
  /**
   * The number of rows.
   */
  count: number;
  /**
   * The id a drag of the row reports.
   */
  itemId: string;
  /**
   * The gap a drop would land in, 0 being before the first row. @default undefined
   */
  gap?: number;
  /**
   * The attachment that starts a drag. @default undefined
   */
  handle?: Attachment<HTMLElement>;
  /**
   * Whether the rows touch each other, so that the cue lies on the line between them. @default false
   */
  joined?: boolean;
};

import type { PendingTaskKind } from '@openvaa/app-shared';
import type { TranslationKey } from '#types/index.ts';

/**
 * The columns of the pending-tasks queue.
 *
 * - `kind`: the task's kind, always first.
 * - `subject`: what the task is about: a requested name, a party, a contestant or a current name.
 * - `election`: the election the task belongs to.
 * - `details`: the rest a decision needs: a group's nominations, a provisional party's, a nomination's constituency, a requested name.
 * - `requested`: since when the task has waited.
 */
export type QueueColumnId = 'kind' | 'subject' | 'election' | 'details' | 'requested';

/** One column of the queue, by id and header. */
export interface QueueColumn {
  id: QueueColumnId;
  /** The column header. */
  label: TranslationKey;
}

/**
 * The columns of one view of the queue.
 * @param kind - The kind the queue is filtered to, or `undefined` for every kind.
 * @returns The columns, the kind column first.
 */
export function queueColumns(kind: PendingTaskKind | undefined): ReadonlyArray<QueueColumn> {
  return kind ? QUEUE_COLUMNS[kind] : ALL_KINDS_COLUMNS;
}

const KIND: QueueColumn = { id: 'kind', label: 'adminApp.pendingTasks.columns.kind' };
const ELECTION: QueueColumn = { id: 'election', label: 'adminApp.pendingTasks.columns.election' };
const REQUESTED: QueueColumn = { id: 'requested', label: 'adminApp.pendingTasks.columns.requested' };

/** The columns of a group of requested parents, of either kind. */
const GROUP_COLUMNS: ReadonlyArray<QueueColumn> = [
  KIND,
  { id: 'subject', label: 'adminApp.pendingTasks.columns.requestedName' },
  ELECTION,
  { id: 'details', label: 'adminApp.pendingTasks.columns.nominations' },
  REQUESTED
];

/** The columns shown for every kind at once. */
const ALL_KINDS_COLUMNS: ReadonlyArray<QueueColumn> = [
  KIND,
  { id: 'subject', label: 'adminApp.pendingTasks.columns.subject' },
  ELECTION,
  { id: 'details', label: 'adminApp.pendingTasks.columns.details' },
  REQUESTED
];

/** The columns of the queue filtered to each kind. A name change belongs to no election, so it has no election column. */
export const QUEUE_COLUMNS: Record<PendingTaskKind, ReadonlyArray<QueueColumn>> = {
  'requested-party': GROUP_COLUMNS,
  'requested-alliance': GROUP_COLUMNS,
  provisional: [
    KIND,
    { id: 'subject', label: 'adminApp.pendingTasks.columns.party' },
    ELECTION,
    { id: 'details', label: 'adminApp.pendingTasks.columns.nominations' },
    REQUESTED
  ],
  unconfirmed: [
    KIND,
    { id: 'subject', label: 'adminApp.pendingTasks.columns.contestant' },
    ELECTION,
    { id: 'details', label: 'adminApp.pendingTasks.columns.nomination' },
    REQUESTED
  ],
  'name-change': [
    KIND,
    { id: 'subject', label: 'adminApp.pendingTasks.columns.currentName' },
    { id: 'details', label: 'adminApp.pendingTasks.columns.newName' },
    REQUESTED
  ]
};

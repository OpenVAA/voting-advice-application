import { MAX_ACTION_MEMBERS } from '@openvaa/app-shared';
import type { NominationAction, PendingTask } from '@openvaa/app-shared';

/** The two bulk actions of the queue. */
export type BulkIntent = 'accept' | 'reject';

/**
 * Why a selected row gets no action:
 *
 * - `needs-choice`: a requested parent whose name matches more than one party, which only a single-row link can resolve.
 * - `parent-required`: a reject or delete the election's nomination shape forbids, which only a link or a merge can resolve.
 * - `not-applicable`: the bulk action means nothing for the kind, as rejecting an unconfirmed nomination, which already stands unconfirmed.
 */
export type BulkSkipReason = 'needs-choice' | 'parent-required' | 'not-applicable';

/** How many rows of each effect a plan acts on. */
export type BulkCounts = {
  link: number;
  create: number;
  confirm: number;
  approve: number;
  reject: number;
  delete: number;
};

/** The actions a bulk accept or reject sends for the selected rows, the row each action is for, the rows it skips and why, and its counts by row. */
export type BulkPlan = {
  actions: Array<NominationAction>;
  /** The id of the row of each action, by the action's index. */
  rowIdOfAction: Array<string>;
  skipped: Array<{ rowId: string; why: BulkSkipReason }>;
  counts: BulkCounts;
};

/**
 * Plan a bulk accept or reject of the selected queue rows: exactly the actions the database will take, in the rows' order. Each row gets one action, except a group with more members than one action takes, which gets consecutive actions of at most {@link MAX_ACTION_MEMBERS} members each, all mapped to its row and counted once. Each of them lands or is refused on its own; a later accept of the same group finds the party an earlier one created by its name and links to it.
 *
 * Accept links a requested parent to the project's one party or alliance of that name, or creates it; the database decides which at the time of the call, and the counts follow the effect the queue foresaw. A name that matches more than one is skipped, for a single-row choice. A provisional party and an unconfirmed nomination are confirmed, and a name change approved with the versions both of the request and of the entity.
 *
 * Reject leaves a requested parent's nominations standing alone, deletes a provisional party and rejects a name change, each with the one optional reason. Where the election requires a parent, neither a group nor a provisional party is rejected: the database would refuse it, and only a link or a merge can resolve the row. An unconfirmed nomination already stands unconfirmed, so a reject does not apply to it.
 *
 * A group's members are sent with their versions exactly as the queue read them, so a nomination written since is refused as changed.
 * @param rows - The selected rows.
 * @param intent - Accept or reject.
 * @param reason - The reason a reject gives every row; trimmed, and not sent when blank. An accept sends none.
 * @returns The plan.
 */
export function planBulk(rows: ReadonlyArray<PendingTask>, intent: BulkIntent, reason?: string): BulkPlan {
  const plan: BulkPlan = {
    actions: [],
    rowIdOfAction: [],
    skipped: [],
    counts: { link: 0, create: 0, confirm: 0, approve: 0, reject: 0, delete: 0 }
  };
  const trimmed = reason?.trim();
  const reasonField = trimmed ? { reason: trimmed } : {};

  for (const row of rows) {
    const step = intent === 'accept' ? acceptStep(row) : rejectStep(row, reasonField);
    if ('why' in step) {
      plan.skipped.push({ rowId: row.id, why: step.why });
    } else {
      for (const action of step.actions) {
        plan.actions.push(action);
        plan.rowIdOfAction.push(row.id);
      }
      plan.counts[step.counted] += 1;
    }
  }
  return plan;
}

/** One row's actions and the count it adds to, or why it has none. */
type Step = { actions: Array<NominationAction>; counted: keyof BulkCounts } | { why: BulkSkipReason };

function acceptStep(row: PendingTask): Step {
  switch (row.kind) {
    case 'requested-party':
    case 'requested-alliance':
      if (row.accept_effect.type === 'ambiguous') return { why: 'needs-choice' };
      return {
        actions: memberChunksOf(row).map((members) => ({ action: 'accept', members })),
        counted: row.accept_effect.type
      };
    case 'provisional':
    case 'unconfirmed':
      return { actions: [{ action: 'confirm', id: row.nomination_id, version: row.version }], counted: 'confirm' };
    case 'name-change':
      return {
        actions: [
          {
            action: 'approve-name',
            request_id: row.request_id,
            request_version: row.request_version,
            entity_version: row.entity_version
          }
        ],
        counted: 'approve'
      };
  }
}

function rejectStep(row: PendingTask, reasonField: { reason?: string }): Step {
  switch (row.kind) {
    case 'requested-party':
    case 'requested-alliance':
      if (row.parent_required) return { why: 'parent-required' };
      return {
        actions: memberChunksOf(row).map((members) => ({ action: 'reject', members, ...reasonField })),
        counted: 'reject'
      };
    case 'provisional':
      if (row.parent_required) return { why: 'parent-required' };
      return {
        actions: [{ action: 'delete', id: row.nomination_id, version: row.version, ...reasonField }],
        counted: 'delete'
      };
    case 'unconfirmed':
      return { why: 'not-applicable' };
    case 'name-change':
      return {
        actions: [
          {
            action: 'reject-name',
            request_id: row.request_id,
            request_version: row.request_version,
            ...reasonField
          }
        ],
        counted: 'reject'
      };
  }
}

/** A group's nominations as actions name them, each with the version the queue read, in consecutive chunks of at most {@link MAX_ACTION_MEMBERS}. */
function memberChunksOf(row: Extract<PendingTask, { kind: 'requested-party' | 'requested-alliance' }>) {
  const members = row.members.map(({ nomination_id, version }) => ({ id: nomination_id, version }));
  const chunks: Array<typeof members> = [];
  for (let start = 0; start < members.length; start += MAX_ACTION_MEMBERS)
    chunks.push(members.slice(start, start + MAX_ACTION_MEMBERS));
  return chunks;
}

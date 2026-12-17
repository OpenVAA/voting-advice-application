import { log } from '@openvaa/app-shared';
import { prepareDataWriter } from '#lib/contexts/utils/prepareDataWriter.ts';
import type { EntityNotice, EntityNotices, ServedEntityType } from '@openvaa/app-shared';
import type { Id } from '@openvaa/core';
import type { DataWriter } from '#lib/api/base/dataWriter.type.ts';

/**
 * The entity whose notices are read: its type, its id, and whether an administrator acting as it reads them.
 */
export type NoticesTarget = { type: ServedEntityType; id: Id; asAdmin: boolean };

/**
 * The two writer calls the notices use.
 */
export type NoticesWriter = Pick<DataWriter, 'getNotices' | 'dismissNotice'>;

/**
 * An entity's pending name request and its decided notices, with the calls that read them again and dismiss one. Every member is reactive: read it off the object inside a tracking scope.
 */
export type EntityNoticesState = {
  /** What the last read that landed answered, or `undefined` before one has and after a refused read. */
  readonly current: EntityNotices | undefined;
  /** Which call failed last, `load` or `dismiss`, or `undefined` once a later call succeeded. A failure keeps `current` as it was. */
  readonly failed: 'load' | 'dismiss' | undefined;
  /** The id of the notice being dismissed, or `undefined`. */
  readonly dismissing: Id | undefined;
  /** Read the notices again. Never rejects. */
  load: () => Promise<void>;
  /**
   * Dismiss one notice, then read the notices again. An administrator acting as the entity dismisses nothing. Never rejects.
   * @returns `true` when the notice was dismissed.
   */
  dismiss: (id: Id) => Promise<boolean>;
};

/** The label the helper's logged failures start with. */
const LOG_LABEL = '[Contestant entity notices]';

/**
 * Hold an entity's pending name request and decided notices, read through the editor's read or, while an administrator acts as the entity, the administrator's.
 *
 * ```ts
 * const notices = createEntityNotices(() => {
 *   const entity = contestantCtx.selectedEntity;
 *   return entity && { type: entity.type, id: entity.id, asAdmin: !!contestantCtx.actAs };
 * });
 * $effect(() => {
 *   notices.load();
 * });
 * ```
 * @param getTarget - Answers the entity read now, or `undefined` while there is none. Called at every read and dismissal.
 * @param options.writer - Builds the writer each call uses. @default `prepareDataWriter`
 * @returns The notices' state and its calls.
 */
export function createEntityNotices(
  getTarget: () => NoticesTarget | undefined,
  { writer = prepareDataWriter }: { writer?: () => NoticesWriter } = {}
): EntityNoticesState {
  let current = $state<EntityNotices | undefined>();
  let failed = $state<'load' | 'dismiss' | undefined>();
  let dismissing = $state<Id | undefined>();
  /** The number of the latest read, so that an earlier read landing late does not overwrite it. */
  let latestRead = 0;

  async function load(): Promise<void> {
    const target = getTarget();
    const read = ++latestRead;
    if (!target) {
      current = undefined;
      return;
    }
    try {
      const answer = await writer().getNotices({
        type: target.type,
        id: target.id,
        ...(target.asAdmin && { asAdmin: true })
      });
      if (read !== latestRead) return;
      current = answer;
      if (failed === 'load') failed = undefined;
    } catch (e) {
      if (read !== latestRead) return;
      log.warn(`${LOG_LABEL} The notices could not be read: ${e instanceof Error ? e.message : String(e)}`);
      failed = 'load';
    }
  }

  async function dismiss(id: Id): Promise<boolean> {
    const target = getTarget();
    if (!target || target.asAdmin || dismissing) return false;
    dismissing = id;
    try {
      const result = await writer()
        .dismissNotice(id)
        .catch((e: unknown) => {
          log.warn(`${LOG_LABEL} The notice could not be dismissed: ${e instanceof Error ? e.message : String(e)}`);
          return { type: 'failure' } as const;
        });
      if (result.type !== 'ok') {
        failed = 'dismiss';
        return false;
      }
      failed = undefined;
      if (current) current = { ...current, notices: current.notices.filter((notice) => notice.id !== id) };
      await load();
      return true;
    } finally {
      dismissing = undefined;
    }
  }

  return {
    get current() {
      return current;
    },
    get failed() {
      return failed;
    },
    get dismissing() {
      return dismissing;
    },
    load,
    dismiss
  };
}

/**
 * The newest decided parent notice of one nomination.
 * @param notices - The entity's notices, or `undefined`.
 * @param nominationId - The nomination.
 * @returns The notice, or `undefined` when the nomination has none.
 */
export function parentNoticeOf(
  notices: EntityNotices | undefined,
  nominationId: Id
): Extract<EntityNotice, { kind: 'parent' }> | undefined {
  let newest: Extract<EntityNotice, { kind: 'parent' }> | undefined;
  for (const notice of notices?.notices ?? []) {
    if (notice.kind !== 'parent' || notice.nomination_id !== nominationId) continue;
    if (!newest || notice.decided_at > newest.decided_at) newest = notice;
  }
  return newest;
}

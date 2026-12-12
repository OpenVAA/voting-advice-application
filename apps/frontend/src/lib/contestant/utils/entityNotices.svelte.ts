import { log } from '@openvaa/app-shared';
import type { EntityNotices } from '@openvaa/app-shared';
import type { Id } from '@openvaa/core';
import type { ContestantContext } from '#lib/contexts/contestant/contestantContext.type.ts';

/**
 * What the notices use of the context: its two calls, each on the entity the route names, the tracking service and whether an administrator acts as the entity.
 */
export type NoticesSource = Pick<ContestantContext, 'getNotices' | 'dismissNotice' | 'track' | 'actAs'>;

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
   * Dismiss one notice, then read the notices again. An administrator acting as the entity dismisses nothing, and the refusal counts as a failed dismissal. A dismissal that lands sends `notice_dismissed` with the notice's `kind`, unless an administrator acts as the entity. Never rejects.
   * @returns `true` when the notice was dismissed.
   */
  dismiss: (id: Id) => Promise<boolean>;
};

/** The label the helper's logged failures start with. */
const LOG_LABEL = '[Contestant entity notices]';

/**
 * Hold the pending name request and decided notices of the entity the route names, read by the entity's editor or by an administrator acting as the entity.
 *
 * ```ts
 * const notices = createEntityNotices(contestantCtx);
 * $effect(() => {
 *   notices.load();
 * });
 * ```
 * @param source - The context, whose `getNotices` reads the selected entity when it is called, so an effect that calls `load` reads again when the entity changes, whose `dismissNotice` refuses while an administrator acts as the entity, and whose `track` sends `notice_dismissed`.
 * @returns The notices' state and its calls.
 */
export function createEntityNotices(source: NoticesSource): EntityNoticesState {
  let current = $state<EntityNotices | undefined>();
  let failed = $state<'load' | 'dismiss' | undefined>();
  let dismissing = $state<Id | undefined>();
  /** The number of the latest read, so that an earlier read landing late does not overwrite it. */
  let latestRead = 0;

  async function load(): Promise<void> {
    const read = ++latestRead;
    try {
      const answer = await source.getNotices();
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
    if (dismissing) return false;
    dismissing = id;
    const kind = current?.notices.find((notice) => notice.id === id)?.kind;
    try {
      const result = await source.dismissNotice(id).catch((e: unknown) => {
        log.warn(`${LOG_LABEL} The notice could not be dismissed: ${e instanceof Error ? e.message : String(e)}`);
        return { type: 'failure' } as const;
      });
      if (result.type !== 'success') {
        failed = 'dismiss';
        return false;
      }
      failed = undefined;
      if (kind && !source.actAs) source.track('notice_dismissed', { kind });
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

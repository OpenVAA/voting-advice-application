/**
 * `createEntityNotices` against a stubbed writer: the editor's and the administrator's read, a failed read, a refused read, a dismissal that lands and one that does not; and `parentNoticeOf`.
 */

import { describe, expect, it, vi } from 'vitest';
import { createEntityNotices, parentNoticeOf } from './entityNotices.svelte';
import type { EntityNotice, EntityNotices } from '@openvaa/app-shared';
import type { DismissNoticeResult, GetNoticesOptions } from '#lib/api/base/dataWriter.type.ts';
import type { NoticesTarget } from './entityNotices.svelte';

const NAME_NOTICE: EntityNotice = {
  kind: 'name',
  id: 'n1',
  status: 'rejected',
  nomination_id: null,
  details: { first_name: 'Ada', last_name: 'Lovelace' },
  reason: 'Not a legal name',
  decided_at: '2026-12-01T10:00:00Z'
};

const NOTICES: EntityNotices = {
  pending: { id: 'p1', updated_at: '2026-12-02T10:00:00Z', requested: { first_name: 'Ada', last_name: 'King' } },
  notices: [NAME_NOTICE]
};

function writerOf({
  read = async () => structuredClone(NOTICES),
  dismiss = async () => ({ type: 'ok' })
}: {
  read?: (opts: GetNoticesOptions) => Promise<EntityNotices | undefined>;
  dismiss?: (id: string) => Promise<DismissNoticeResult>;
} = {}) {
  return { getNotices: vi.fn(read), dismissNotice: vi.fn(dismiss) };
}

const EDITOR: NoticesTarget = { type: 'candidate', id: 'e1', asAdmin: false };
const ADMIN: NoticesTarget = { type: 'candidate', id: 'e1', asAdmin: true };

describe('createEntityNotices', () => {
  it('reads as the entity’s editor', async () => {
    const writer = writerOf();
    const notices = createEntityNotices(() => EDITOR, { writer: () => writer });

    expect(notices.current).toBeUndefined();
    await notices.load();

    expect(writer.getNotices).toHaveBeenCalledWith({ type: 'candidate', id: 'e1' });
    expect(notices.current).toEqual(NOTICES);
    expect(notices.failed).toBeUndefined();
  });

  it('reads as an administrator while one acts as the entity', async () => {
    const writer = writerOf();
    const notices = createEntityNotices(() => ADMIN, { writer: () => writer });

    await notices.load();

    expect(writer.getNotices).toHaveBeenCalledWith({ type: 'candidate', id: 'e1', asAdmin: true });
    expect(notices.current).toEqual(NOTICES);
  });

  it('reads nothing while there is no entity', async () => {
    const writer = writerOf();
    const notices = createEntityNotices(() => undefined, { writer: () => writer });

    await notices.load();

    expect(writer.getNotices).not.toHaveBeenCalled();
    expect(notices.current).toBeUndefined();
  });

  it('keeps what it holds and says the read failed when the read throws', async () => {
    let fail = false;
    const writer = writerOf({
      read: async () => {
        if (fail) throw new Error('getNotices: boom');
        return structuredClone(NOTICES);
      }
    });
    const notices = createEntityNotices(() => EDITOR, { writer: () => writer });
    await notices.load();

    fail = true;
    await notices.load();

    expect(notices.current).toEqual(NOTICES);
    expect(notices.failed).toBe('load');
  });

  it('holds nothing for a refused read', async () => {
    const writer = writerOf({ read: async () => undefined });
    const notices = createEntityNotices(() => EDITOR, { writer: () => writer });

    await notices.load();

    expect(notices.current).toBeUndefined();
    expect(notices.failed).toBeUndefined();
  });

  it('applies only the latest of two overlapping reads', async () => {
    const resolvers: Array<(value: EntityNotices) => void> = [];
    const writer = writerOf({ read: () => new Promise((resolve) => resolvers.push(resolve)) });
    const notices = createEntityNotices(() => EDITOR, { writer: () => writer });

    const first = notices.load();
    const second = notices.load();
    resolvers[1]({ pending: null, notices: [] });
    resolvers[0](structuredClone(NOTICES));
    await Promise.all([first, second]);

    expect(notices.current).toEqual({ pending: null, notices: [] });
  });

  it('removes a dismissed notice once the writer answers ok, then reads again', async () => {
    const writer = writerOf();
    const notices = createEntityNotices(() => EDITOR, { writer: () => writer });
    await notices.load();
    writer.getNotices.mockImplementation(async () => ({ pending: NOTICES.pending, notices: [] }));

    const dismissed = notices.dismiss('n1');
    expect(notices.dismissing).toBe('n1');
    expect(await dismissed).toBe(true);

    expect(writer.dismissNotice).toHaveBeenCalledWith('n1');
    expect(writer.getNotices).toHaveBeenCalledTimes(2);
    expect(notices.current?.notices).toEqual([]);
    expect(notices.dismissing).toBeUndefined();
    expect(notices.failed).toBeUndefined();
  });

  it('keeps the notice and says the dismissal failed when the writer refuses it', async () => {
    const writer = writerOf({ dismiss: async () => ({ type: 'failure' }) });
    const notices = createEntityNotices(() => EDITOR, { writer: () => writer });
    await notices.load();

    expect(await notices.dismiss('n1')).toBe(false);

    expect(notices.current).toEqual(NOTICES);
    expect(notices.failed).toBe('dismiss');
    expect(writer.getNotices).toHaveBeenCalledTimes(1);
  });

  it('keeps the notice when the dismissal throws', async () => {
    const writer = writerOf({
      dismiss: async () => {
        throw new Error('network');
      }
    });
    const notices = createEntityNotices(() => EDITOR, { writer: () => writer });
    await notices.load();

    expect(await notices.dismiss('n1')).toBe(false);

    expect(notices.current).toEqual(NOTICES);
    expect(notices.failed).toBe('dismiss');
  });

  it('dismisses nothing while an administrator acts as the entity', async () => {
    const writer = writerOf();
    const notices = createEntityNotices(() => ADMIN, { writer: () => writer });
    await notices.load();

    expect(await notices.dismiss('n1')).toBe(false);

    expect(writer.dismissNotice).not.toHaveBeenCalled();
    expect(notices.current).toEqual(NOTICES);
  });
});

describe('parentNoticeOf', () => {
  function parentNotice(id: string, nominationId: string, decidedAt: string): EntityNotice {
    return {
      kind: 'parent',
      id,
      status: 'rejected',
      nomination_id: nominationId,
      details: { requested: 'Party', outcome: 'rejected' },
      reason: null,
      decided_at: decidedAt
    };
  }

  it('answers the newest parent notice of the nomination', () => {
    const older = parentNotice('a', 'nom1', '2026-12-01T10:00:00Z');
    const newer = parentNotice('b', 'nom1', '2026-12-03T10:00:00Z');
    const other = parentNotice('c', 'nom2', '2026-12-04T10:00:00Z');

    expect(parentNoticeOf({ pending: null, notices: [older, NAME_NOTICE, other, newer] }, 'nom1')).toBe(newer);
  });

  it('answers nothing for a nomination with no parent notice, and for no notices', () => {
    expect(parentNoticeOf({ pending: null, notices: [NAME_NOTICE] }, 'nom1')).toBeUndefined();
    expect(parentNoticeOf(undefined, 'nom1')).toBeUndefined();
  });
});

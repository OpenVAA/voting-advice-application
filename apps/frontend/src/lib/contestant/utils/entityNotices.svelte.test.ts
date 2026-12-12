/**
 * `createEntityNotices` against a stubbed context: a read, a read with no entity, a failed read, a refused read, overlapping reads, a dismissal that lands and ones that do not, and the `notice_dismissed` event a landed dismissal sends. Which entity is read, and the act-as refusal of a dismissal, are the context's and tested in `contestantContext.svelte.test.ts`.
 */

import { describe, expect, it, vi } from 'vitest';
import { createEntityNotices } from './entityNotices.svelte';
import type { EntityNotice, EntityNotices } from '@openvaa/app-shared';
import type { DismissNoticeResult } from '#lib/api/base/dataWriter.type.ts';
import type { ContestantContext } from '#lib/contexts/contestant/contestantContext.type.ts';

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

const PARENT_NOTICE: EntityNotice = {
  kind: 'parent',
  id: 'n2',
  status: 'approved',
  nomination_id: 'nom1',
  details: { requested: 'Example Party' },
  reason: null,
  decided_at: '2026-12-01T11:00:00Z'
};

function sourceOf({
  read = async () => structuredClone(NOTICES),
  dismiss = async () => ({ type: 'success' }),
  actAs
}: {
  read?: () => Promise<EntityNotices | undefined>;
  dismiss?: (id: string) => Promise<DismissNoticeResult>;
  actAs?: ContestantContext['actAs'];
} = {}) {
  return { getNotices: vi.fn(read), dismissNotice: vi.fn(dismiss), track: vi.fn(), actAs };
}

describe('createEntityNotices', () => {
  it('reads the notices through the context', async () => {
    const source = sourceOf();
    const notices = createEntityNotices(source);

    expect(notices.current).toBeUndefined();
    await notices.load();

    expect(source.getNotices).toHaveBeenCalledTimes(1);
    expect(notices.current).toEqual(NOTICES);
    expect(notices.failed).toBeUndefined();
  });

  it('holds nothing while the context reads no entity', async () => {
    const source = sourceOf();
    const notices = createEntityNotices(source);
    await notices.load();

    source.getNotices.mockImplementation(async () => undefined);
    await notices.load();

    expect(notices.current).toBeUndefined();
    expect(notices.failed).toBeUndefined();
  });

  it('keeps what it holds and says the read failed when the read throws', async () => {
    let fail = false;
    const source = sourceOf({
      read: async () => {
        if (fail) throw new Error('getNotices: boom');
        return structuredClone(NOTICES);
      }
    });
    const notices = createEntityNotices(source);
    await notices.load();

    fail = true;
    await notices.load();

    expect(notices.current).toEqual(NOTICES);
    expect(notices.failed).toBe('load');
  });

  it('holds nothing for a refused read', async () => {
    const source = sourceOf({ read: async () => undefined });
    const notices = createEntityNotices(source);

    await notices.load();

    expect(notices.current).toBeUndefined();
    expect(notices.failed).toBeUndefined();
  });

  it('applies only the latest of two overlapping reads', async () => {
    const resolvers: Array<(value: EntityNotices) => void> = [];
    const source = sourceOf({ read: () => new Promise((resolve) => resolvers.push(resolve)) });
    const notices = createEntityNotices(source);

    const first = notices.load();
    const second = notices.load();
    resolvers[1]({ pending: null, notices: [] });
    resolvers[0](structuredClone(NOTICES));
    await Promise.all([first, second]);

    expect(notices.current).toEqual({ pending: null, notices: [] });
  });

  it('removes a dismissed notice once the context answers ok, then reads again', async () => {
    const source = sourceOf();
    const notices = createEntityNotices(source);
    await notices.load();
    source.getNotices.mockImplementation(async () => ({ pending: NOTICES.pending, notices: [] }));

    const dismissed = notices.dismiss('n1');
    expect(notices.dismissing).toBe('n1');
    expect(await dismissed).toBe(true);

    expect(source.dismissNotice).toHaveBeenCalledWith('n1');
    expect(source.getNotices).toHaveBeenCalledTimes(2);
    expect(notices.current?.notices).toEqual([]);
    expect(notices.dismissing).toBeUndefined();
    expect(notices.failed).toBeUndefined();
  });

  it('keeps the notice and says the dismissal failed when the write is refused', async () => {
    const source = sourceOf({ dismiss: async () => ({ type: 'failure' }) });
    const notices = createEntityNotices(source);
    await notices.load();

    expect(await notices.dismiss('n1')).toBe(false);

    expect(notices.current).toEqual(NOTICES);
    expect(notices.failed).toBe('dismiss');
    expect(source.getNotices).toHaveBeenCalledTimes(1);
  });

  it('keeps the notice when the dismissal throws', async () => {
    const source = sourceOf({
      dismiss: async () => {
        throw new Error('network');
      }
    });
    const notices = createEntityNotices(source);
    await notices.load();

    expect(await notices.dismiss('n1')).toBe(false);

    expect(notices.current).toEqual(NOTICES);
    expect(notices.failed).toBe('dismiss');
  });

  it('says the dismissal failed when the context refuses it, as it does in act-as', async () => {
    const source = sourceOf({ dismiss: async () => ({ type: 'failure' }) });
    const notices = createEntityNotices(source);
    await notices.load();

    expect(await notices.dismiss('n1')).toBe(false);

    expect(source.dismissNotice).toHaveBeenCalledWith('n1');
    expect(notices.current).toEqual(NOTICES);
    expect(notices.failed).toBe('dismiss');
  });

  it('starts no second dismissal while one is pending', async () => {
    const settlers: Array<(value: DismissNoticeResult) => void> = [];
    const source = sourceOf({ dismiss: () => new Promise((resolve) => settlers.push(resolve)) });
    const notices = createEntityNotices(source);
    await notices.load();

    const first = notices.dismiss('n1');
    expect(await notices.dismiss('n1')).toBe(false);
    settlers[0]({ type: 'success' });
    await first;

    expect(source.dismissNotice).toHaveBeenCalledTimes(1);
  });

  describe('the notice_dismissed event', () => {
    it.each([
      ['name', NAME_NOTICE],
      ['parent', PARENT_NOTICE]
    ] as const)('is sent once with the kind %s when the dismissal lands', async (kind, notice) => {
      const source = sourceOf({ read: async () => ({ pending: null, notices: [structuredClone(notice)] }) });
      const notices = createEntityNotices(source);
      await notices.load();

      expect(await notices.dismiss(notice.id)).toBe(true);

      expect(source.track.mock.calls).toEqual([['notice_dismissed', { kind }]]);
    });

    it('is not sent when the dismissal is refused or throws', async () => {
      const source = sourceOf({ dismiss: async () => ({ type: 'failure' }) });
      const notices = createEntityNotices(source);
      await notices.load();
      await notices.dismiss('n1');
      source.dismissNotice.mockImplementation(async () => {
        throw new Error('network');
      });
      await notices.dismiss('n1');

      expect(source.track).not.toHaveBeenCalled();
    });

    it('is not sent while an administrator acts as the entity', async () => {
      const source = sourceOf({ actAs: {} as NonNullable<ContestantContext['actAs']> });
      const notices = createEntityNotices(source);
      await notices.load();

      expect(await notices.dismiss('n1')).toBe(true);

      expect(source.track).not.toHaveBeenCalled();
    });
  });
});

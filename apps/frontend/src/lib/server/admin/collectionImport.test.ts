import { ENTITY_FORMAT, STRUCTURE_FORMAT } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { planRefusal, rowVersionsSchema } from './collectionImport';
import type { ImportPlan, ImportRowVersion } from '#lib/admin/collections/import/importPlan.type.ts';

const VERSION = '2026-12-24T10:00:00+00:00';
const CANDIDATE: ImportRowVersion = { kind: 'candidate', external_id: 'x', updated_at: VERSION };
const NOMINATION: ImportRowVersion = { kind: 'nomination', id: 'x', updated_at: VERSION };

describe('rowVersionsSchema', () => {
  it('takes the versions of nominations only for a format whose entities carry them', () => {
    expect(rowVersionsSchema(ENTITY_FORMAT).safeParse([CANDIDATE, NOMINATION]).success).toBe(true);
    expect(rowVersionsSchema(STRUCTURE_FORMAT).safeParse([NOMINATION]).success).toBe(false);
  });

  it('refuses a nomination named by an external id', () => {
    const version = { kind: 'nomination', external_id: 'x', updated_at: VERSION };
    expect(rowVersionsSchema(ENTITY_FORMAT).safeParse([version]).success).toBe(false);
  });
});

describe('planRefusal', () => {
  const plan = {
    summary: { errors: 0 },
    commit: { items: {}, versions: [CANDIDATE, NOMINATION] },
    confirmSet: []
  } as unknown as ImportPlan;

  it('refuses a commit over a nomination that changed since the preview', () => {
    expect(planRefusal(plan, { versions: [CANDIDATE, NOMINATION], confirmed: [] })).toBeUndefined();
    const changed: ImportRowVersion = { ...NOMINATION, updated_at: '2026-12-24T11:00:00+00:00' };
    expect(planRefusal(plan, { versions: [CANDIDATE, changed], confirmed: [] })).toMatchObject({
      status: 409,
      data: { type: 'stale', count: 1 }
    });
  });
});

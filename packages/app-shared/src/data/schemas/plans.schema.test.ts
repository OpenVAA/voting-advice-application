import { describe, expect, it } from 'vitest';
import { PlansSchema, ProjectEntitlementsSchema } from './plans.schema';

const PLAN = { key: 'small', name: 'Small', limits: {}, features: null, is_default: false, projects: 0 };

describe('PlansSchema', () => {
  it('takes limits and features this version does not know', () => {
    const plan = { ...PLAN, limits: { later_limit: 3 }, features: ['later_feature'] };
    expect(PlansSchema.parse([plan])).toEqual([plan]);
  });

  it.each([{ limits: { contestants: '5' } }, { limits: null }, { features: 'llm' }, { name: null }])(
    'refuses %j',
    (change) => {
      expect(PlansSchema.safeParse([{ ...PLAN, ...change }]).success).toBe(false);
    }
  );
});

describe('ProjectEntitlementsSchema', () => {
  it('needs what each key gives beside the sums', () => {
    const entitlements = {
      plan: null,
      limits: [],
      features: { plan: null, extra: [] },
      extras: [{ key: 'staff', limits: { contestants: 5 }, features: ['branding'] }],
      voters_close_at: null,
      contestants_close_at: null,
      protected: false
    };
    expect(ProjectEntitlementsSchema.safeParse(entitlements).success).toBe(true);
    const { extras: _extras, ...withoutExtras } = entitlements;
    expect(ProjectEntitlementsSchema.safeParse(withoutExtras).success).toBe(false);
  });
});

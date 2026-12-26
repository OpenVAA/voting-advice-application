import { describe, expect, it } from 'vitest';
import { PlansSchema } from './plans.schema';
import { isFeatureAllowed } from '../../settings/plans';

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

describe('isFeatureAllowed', () => {
  it('allows every feature where none are named', () => {
    expect(isFeatureAllowed(null, 'llm')).toBe(true);
    expect(isFeatureAllowed(['branding'], 'llm')).toBe(false);
    expect(isFeatureAllowed(['llm'], 'llm')).toBe(true);
  });
});

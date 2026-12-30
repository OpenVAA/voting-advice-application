import { describe, expect, it } from 'vitest';
import { effectiveModes, effectiveProjection } from './effectiveProjection';
import type { ProjectAnalyticsSettings } from './effectiveProjection';
import type { AnalyticsProjection } from './modes';

const ACTIVE: AnalyticsProjection = {
  active: true,
  consentMode: 'gated',
  visitIdMode: 'memory',
  researchPriorConsent: false
};
const INACTIVE: AnalyticsProjection = {
  active: false,
  consentMode: 'gated',
  visitIdMode: 'memory',
  researchPriorConsent: false
};

describe('effectiveProjection', () => {
  describe.each([
    ['active', ACTIVE],
    ['inactive', INACTIVE]
  ])('a project that stores nothing, on an %s deployment', (_, deployment) => {
    it.each<[string, ProjectAnalyticsSettings | undefined]>([
      ['undefined', undefined],
      ['{}', {}],
      ['{ trackEvents: true }', { trackEvents: true }]
    ])('%s answers the deployment projection unchanged', (_label, project) => {
      expect(effectiveProjection(deployment, project)).toEqual(deployment);
    });
  });

  it('enabled false switches an active deployment off and keeps the modes', () => {
    expect(effectiveProjection(ACTIVE, { enabled: false })).toEqual({ ...ACTIVE, active: false });
  });

  it('enabled true cannot switch on a deployment with no provider', () => {
    expect(effectiveProjection(INACTIVE, { enabled: true }).active).toBe(false);
  });
});

/** Each row: the deployment, the project's stored settings, the expected modes. */
const MODE_CASES: Array<
  [
    string,
    AnalyticsProjection,
    ProjectAnalyticsSettings | undefined,
    Pick<AnalyticsProjection, 'consentMode' | 'visitIdMode'>
  ]
> = [
  ['nothing stored', ACTIVE, undefined, { consentMode: 'gated', visitIdMode: 'memory' }],
  ['empty', ACTIVE, {}, { consentMode: 'gated', visitIdMode: 'memory' }],
  ['enabled false', ACTIVE, { enabled: false }, { consentMode: 'gated', visitIdMode: 'memory' }],
  ['free on gated', ACTIVE, { consentMode: 'free' }, { consentMode: 'free', visitIdMode: 'memory' }],
  ['none on memory', ACTIVE, { visitIdMode: 'none' }, { consentMode: 'gated', visitIdMode: 'none' }],
  ['both at once', ACTIVE, { consentMode: 'free', visitIdMode: 'none' }, { consentMode: 'free', visitIdMode: 'none' }],
  [
    'gated on free',
    { active: true, consentMode: 'free', visitIdMode: 'none', researchPriorConsent: false },
    { consentMode: 'gated' },
    { consentMode: 'gated', visitIdMode: 'none' }
  ],
  [
    'memory on none',
    { active: true, consentMode: 'free', visitIdMode: 'none', researchPriorConsent: false },
    { visitIdMode: 'memory' },
    { consentMode: 'free', visitIdMode: 'memory' }
  ],
  [
    'both reversed on an inactive deployment',
    { active: false, consentMode: 'free', visitIdMode: 'none', researchPriorConsent: false },
    { consentMode: 'gated', visitIdMode: 'memory' },
    { consentMode: 'gated', visitIdMode: 'memory' }
  ]
];

describe('effectiveModes and effectiveProjection apply one rule to the modes', () => {
  it.each(MODE_CASES)('%s', (_label, deployment, project, expected) => {
    expect(effectiveModes(deployment, project)).toEqual(expected);
    const projection = effectiveProjection(deployment, project);
    expect({ consentMode: projection.consentMode, visitIdMode: projection.visitIdMode }).toEqual(expected);
  });
});

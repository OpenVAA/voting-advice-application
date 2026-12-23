import { describe, expect, it } from 'vitest';
import { radialGaugeSize } from './radialGaugeSize';

describe('radialGaugeSize', () => {
  it("fits the default gauge's score text, three characters", () => {
    expect(radialGaugeSize()).toBeCloseTo(2.1, 5);
  });

  it('grows with the longest score text, the maximum with its unit', () => {
    expect(radialGaugeSize({ max: 100, unit: '%' })).toBeCloseTo(2.8, 5);
  });

  it('keeps the three-character size when no score is shown', () => {
    expect(radialGaugeSize({ max: 1000, unit: ' pts', showScore: false })).toBeCloseTo(2.1, 5);
  });
});

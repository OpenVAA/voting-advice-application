import { describe, expect, it } from 'vitest';
import { researchParamsOf } from './researchParams';

describe('researchParamsOf', () => {
  it('returns the test condition and the tracking id, and no other parameter', () => {
    expect(researchParamsOf(new URLSearchParams('testCondition=B&trackingId=r_1&electionId=e1'))).toEqual({
      testCondition: 'B',
      trackingId: 'r_1'
    });
  });

  it('leaves out a parameter that is absent, empty or malformed', () => {
    expect(Object.keys(researchParamsOf(new URLSearchParams('testCondition=B')))).toEqual(['testCondition']);
    expect(Object.keys(researchParamsOf(new URLSearchParams('testCondition=&trackingId=a%20b')))).toEqual([]);
  });
});

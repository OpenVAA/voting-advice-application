import { isHttpError } from '@sveltejs/kit';
import { describe, expect, it } from 'vitest';
import { projectOfLoad } from './loadProject';

describe('projectOfLoad', () => {
  it('returns the project a load names', () => {
    expect(projectOfLoad('00000000-0000-0000-0000-000000000001')).toBe('00000000-0000-0000-0000-000000000001');
  });

  for (const absent of [null, undefined]) {
    it(`answers 404 for a ${absent} project`, () => {
      let thrown: unknown;
      try {
        projectOfLoad(absent);
      } catch (e) {
        thrown = e;
      }
      expect(isHttpError(thrown, 404)).toBe(true);
    });
  }
});

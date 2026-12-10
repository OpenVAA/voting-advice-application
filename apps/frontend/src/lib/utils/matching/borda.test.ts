import { describe, expect, test } from 'vitest';
import { borda } from './borda';

const choiceIds = ['A', 'B', 'C', 'D'];

describe('borda', () => {
  test('Should throw an error when the list of rankings is empty', () => {
    expect(() => borda({ choiceIds, rankings: [], maxLength: 4 })).toThrow(
      'Cannot calculate the Borda count of an empty list.'
    );
  });

  test('Should score unranked choices by the mean of the remaining positions and break ties by choice order', () => {
    const rankings = [['A', 'B', 'C', 'D'], ['B', 'A', 'C', 'D'], ['D']];
    expect(borda({ choiceIds, rankings, maxLength: 4 })).toEqual(['A', 'B', 'C', 'D']);
  });

  test('Should truncate the result to maxLength', () => {
    const rankings = [['A', 'B', 'C', 'D'], ['B', 'A', 'C', 'D'], ['D']];
    expect(borda({ choiceIds, rankings, maxLength: 2 })).toEqual(['A', 'B']);
  });

  test('Should count partial rankings of different lengths equally', () => {
    expect(borda({ choiceIds, rankings: [['C'], ['C', 'B']], maxLength: 4 })).toEqual(['C', 'B', 'A', 'D']);
  });

  test('Should order the unranked choices of a single partial ranking by choice order', () => {
    expect(borda({ choiceIds, rankings: [['D', 'B']], maxLength: 4 })).toEqual(['D', 'B', 'A', 'C']);
  });

  test('Should return a single complete ranking unchanged', () => {
    expect(borda({ choiceIds, rankings: [['C', 'A', 'D', 'B']], maxLength: 4 })).toEqual(['C', 'A', 'D', 'B']);
  });

  test('Should score a choice whose id is __proto__ like any other', () => {
    expect(borda({ choiceIds: ['C', '__proto__', 'B'], rankings: [['B', '__proto__']], maxLength: 3 })).toEqual([
      'B',
      '__proto__',
      'C'
    ]);
  });
});

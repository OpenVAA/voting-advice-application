import { describe, expect, test } from 'vitest';
import { borda } from './borda';

const choiceIds = ['A', 'B', 'C', 'D'];

describe('borda', () => {
  test('Should return an empty ranking when the list of rankings is empty', () => {
    expect(borda({ choiceIds, rankings: [], maxLength: 4 })).toEqual([]);
  });

  test('Should score unranked choices by the mean of the remaining positions', () => {
    // A 7, B 5, D 4, C 2
    const rankings = [['A', 'B', 'C', 'D'], ['A', 'B', 'D', 'C'], ['D']];
    expect(borda({ choiceIds, rankings, maxLength: 4 })).toEqual(['A', 'B', 'D', 'C']);
  });

  test('Should truncate the result to maxLength', () => {
    const rankings = [['A', 'B', 'C', 'D'], ['A', 'B', 'D', 'C'], ['D']];
    expect(borda({ choiceIds, rankings, maxLength: 2 })).toEqual(['A', 'B']);
    expect(borda({ choiceIds, rankings, maxLength: 0 })).toEqual([]);
  });

  test('Should count partial rankings of different lengths equally and leave choices nobody ranked unranked', () => {
    // C 6, B 3, A 1.5, D 1.5; a choice no ranking ranks scores 1.5
    expect(borda({ choiceIds, rankings: [['C'], ['C', 'B']], maxLength: 4 })).toEqual(['C', 'B']);
  });

  test('Should return a single ranking unchanged', () => {
    expect(borda({ choiceIds, rankings: [['D', 'B']], maxLength: 4 })).toEqual(['D', 'B']);
    expect(borda({ choiceIds, rankings: [['C', 'A', 'D', 'B']], maxLength: 4 })).toEqual(['C', 'A', 'D', 'B']);
  });

  test('Should break ties by choice order', () => {
    // A 6, B 3, C 3, D 0; a choice no ranking ranks scores -1
    expect(
      borda({
        choiceIds,
        rankings: [
          ['A', 'B', 'C', 'D'],
          ['A', 'C', 'B', 'D']
        ],
        maxLength: 4
      })
    ).toEqual(['A', 'B', 'C', 'D']);
  });

  test('Should rank tied top choices in choice order', () => {
    // A 5, B 5, C 1, D 1; a choice no ranking ranks scores 1
    expect(
      borda({
        choiceIds,
        rankings: [
          ['A', 'B'],
          ['B', 'A']
        ],
        maxLength: 4
      })
    ).toEqual(['A', 'B']);
  });

  test('Should score a choice whose id is __proto__ like any other', () => {
    expect(borda({ choiceIds: ['C', '__proto__', 'B'], rankings: [['B', '__proto__']], maxLength: 3 })).toEqual([
      'B',
      '__proto__'
    ]);
  });
});

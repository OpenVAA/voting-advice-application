import { describe, expect, it } from 'vitest';
import { choicesForOther, isAutomatic, isEven, isMonotonic, sameChoices, widened } from './choiceScale';
import type { AdminChoice } from '@openvaa/app-shared';

function scale(...values: Array<number>): Array<AdminChoice> {
  return values.map((value, index) => ({ id: `s${index}`, label: { en: `Step ${index}` }, normalizableValue: value }));
}

describe('the values of a scale', () => {
  it('are automatic only when they count from one', () => {
    expect(isAutomatic([1, 2, 3])).toBe(true);
    expect(isAutomatic([0, 1, 2])).toBe(false);
    expect(isAutomatic([3, 2, 1])).toBe(false);
  });

  it('are monotonic when they all rise or all fall, which a repeated or missing one does not', () => {
    expect(isMonotonic([1, 2.5, 7])).toBe(true);
    expect(isMonotonic([3, 1, -2])).toBe(true);
    expect(isMonotonic([1, 3, 2])).toBe(false);
    expect(isMonotonic([1, 1, 2])).toBe(false);
    expect(isMonotonic([1, NaN, 2])).toBe(false);
  });

  it('are even when equally far apart, rounded decimals included', () => {
    expect(isEven([0, 0.3333, 0.6667, 1])).toBe(true);
    expect(isEven([0, 1, 4])).toBe(false);
  });

  it('get a new one halfway between its neighbours, or a step past the end', () => {
    expect(widened([1, 2], 1)).toEqual([1, 1.5, 2]);
    expect(widened([1, 3], 2)).toEqual([1, 3, 5]);
    expect(widened([1, 3], 0)).toEqual([-1, 1, 3]);
    expect(widened([4, 2], 2)).toEqual([4, 2, 0]);
    expect(widened([], 0)).toEqual([1]);
    expect(widened([1], 1)).toEqual([1, 2]);
  });
});

describe('sameChoices', () => {
  it('compares texts and values in order, not ids, blank texts or how a label is stored', () => {
    const other = scale(1, 2).map((choice) => ({ ...choice, id: `x${choice.id}` }));
    expect(sameChoices(scale(1, 2), other, 'en')).toBe(true);
    expect(sameChoices(scale(1, 2), [{ ...other[0], label: 'Step 0' }, other[1]], 'en')).toBe(true);
    expect(sameChoices(scale(1, 2), [{ ...other[0], label: { fi: ' ', en: 'Step 0 ' } }, other[1]], 'en')).toBe(true);
    expect(sameChoices(scale(1, 2), [{ ...other[0], label: { en: 'Step 0', fi: 'Porras' } }, other[1]], 'en')).toBe(
      false
    );
    expect(sameChoices(scale(1, 2), scale(1, 3), 'en')).toBe(false);
    expect(sameChoices(scale(1, 2), scale(1, 2, 3), 'en')).toBe(false);
    expect(sameChoices(null, null, 'en')).toBe(false);
  });
});

describe('choicesForOther', () => {
  it('matches the choices by their stored place and gives new ones an id of the other question', () => {
    const other = scale(1, 2).map((choice, index) => ({ ...choice, id: `o${index}` }));
    const edited = [
      { key: 'c1', id: 's1', label: { en: 'Second' }, value: '1' },
      { key: 'n0', id: 'choice-aaaaaa', label: { en: 'New' }, value: '2' }
    ];
    const [first, second] = choicesForOther(scale(1, 2), other, edited);
    expect(first).toEqual({ ...edited[0], id: 'o1' });
    expect(second.id).toMatch(/^choice-/);
    expect(second.id).not.toBe('choice-aaaaaa');
  });
});

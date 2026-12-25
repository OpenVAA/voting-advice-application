/**
 * The words of each kind of value of a described collection, and the name of a row.
 */
import { describe, expect, it } from 'vitest';
import { cellText, rowName } from './cellText';
import { NORTH, sampleRows, SAMPLES, SOUTH } from './fixtures/sampleCollection';
import type { CellContext } from './cellText';

const context: CellContext = {
  t: (key) => `<${key}>`,
  locale: 'en',
  names: { constituencies: { [NORTH]: { en: 'North' }, [SOUTH]: { en: 'South' } } }
};

describe('cellText', () => {
  const [row, bare] = sampleRows();

  it.each([
    ['name', 'Birch'],
    ['note', 'Tall'],
    ['status', '<adminApp.questions.status.visible>'],
    ['moods', '<adminApp.questions.status.visible>'],
    ['active', '<adminApp.collections.editor.yes>'],
    ['seats', '12'],
    ['founded', 'Feb 3, 2020'],
    ['home', 'South'],
    ['regions', 'North, South'],
    ['external_id', 'sample-1']
  ])('writes %s as %s', (key, text) => {
    expect(cellText(SAMPLES, row, key, context)).toBe(text);
  });

  it('writes nothing for an unset value, the id of an unknown row and the words for a row without a name', () => {
    expect(cellText(SAMPLES, bare, 'home', context)).toBe('');
    expect(cellText(SAMPLES, row, 'home', { ...context, names: {} })).toBe(SOUTH);
    expect(rowName(SAMPLES, { ...bare, name: null }, context)).toBe('<adminApp.questions.category.untitled>');
  });
});

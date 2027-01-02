import { MISSING_FILTER_VALUE, NumberQuestionFilter, ObjectFilter, TextPropertyFilter } from '@openvaa/filters';
import { describe, expect, it } from 'vitest';
import { filterRulesOf, setFilterRules } from './filterRules';

function text() {
  return new TextPropertyFilter({ property: 'name', name: 'Name' } as never, 'en') as never;
}
function number() {
  return new NumberQuestionFilter({ question: { id: 'age', type: 'number', data: {} }, name: 'Age' } as never) as never;
}
function parties() {
  return new ObjectFilter({ id: 'party', property: 'party', name: 'Party', objects: [] } as never, {} as never);
}

describe('the rules of a filter', () => {
  it.each([
    ['text', text, { text: 'ada' }],
    ['a smallest and a largest number', number, { min: 2, max: 5, excludeMissing: true }]
  ])('are set and read back: %s', (_, create, rules) => {
    const filter = create();
    expect(filterRulesOf(filter)).toEqual({});
    expect(setFilterRules(filter, rules)).toBe(true);
    expect(filterRulesOf(filter)).toEqual(rules);
    expect(setFilterRules(filter, {})).toBe(true);
    expect(filterRulesOf(filter)).toEqual({});
  });

  it('name those without a value by `null`', () => {
    const filter = parties();
    expect(setFilterRules(filter as never, { values: ['x', null] })).toBe(true);
    expect(filter.include).toEqual(['x', MISSING_FILTER_VALUE]);
    expect(filterRulesOf(filter as never)).toEqual({ values: ['x', null] });
  });

  it('meant for another kind are not taken', () => {
    const filter = text();
    setFilterRules(filter, { text: 'ada' });
    expect(setFilterRules(filter, { values: ['x'] })).toBe(false);
    expect(setFilterRules(filter, { min: 1 })).toBe(false);
    expect(setFilterRules(parties() as never, { text: 'x' })).toBe(false);
    expect(filterRulesOf(filter)).toEqual({ text: 'ada' });
  });
});

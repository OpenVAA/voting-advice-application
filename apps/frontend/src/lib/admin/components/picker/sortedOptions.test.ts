import { describe, expect, it } from 'vitest';
import { sortedOptions } from './sortedOptions';

function options(...labels: Array<string>) {
  return labels.map((label) => ({ value: label, label }));
}

describe('sortedOptions', () => {
  it('orders numbers in the labels by their value and leaves the given options as they are', () => {
    const given = options('District 10', 'District 2');
    expect(sortedOptions(given, 'en').map(({ label }) => label)).toEqual(['District 2', 'District 10']);
    expect(given.map(({ label }) => label)).toEqual(['District 10', 'District 2']);
  });

  it("follows the locale's alphabet", () => {
    const given = options('Ö', 'Z', 'A');
    expect(sortedOptions(given, 'fi').map(({ label }) => label)).toEqual(['A', 'Z', 'Ö']);
    expect(sortedOptions(given, 'en').map(({ label }) => label)).toEqual(['A', 'Ö', 'Z']);
  });
});

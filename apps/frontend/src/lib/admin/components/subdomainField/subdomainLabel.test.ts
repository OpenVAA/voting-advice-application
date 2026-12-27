import { describe, expect, it } from 'vitest';
import { numberedLabel, subdomainLabelOf } from './subdomainLabel';

describe('subdomainLabelOf', () => {
  it.each([
    ['Eduskuntavaalit 2027', 'eduskuntavaalit-2027'],
    ['  Kävely & Pyöräily!  ', 'kavely-pyoraily'],
    ['Rødgrød på Ærø', 'rodgrod-pa-aero'],
    ['Straße', 'strasse'],
    ['Kadıköy', 'kadikoy'],
    ["Women's", 'womens'],
    ['!?', ''],
    ['', '']
  ])('suggests for %o the label %o', (name, label) => {
    expect(subdomainLabelOf(name)).toBe(label);
  });

  it('cuts a long name to a label that does not end in a hyphen', () => {
    expect(subdomainLabelOf(`${'a'.repeat(62)} b`)).toBe('a'.repeat(62));
  });
});

describe('numberedLabel', () => {
  it('adds the number, and stays within the length of a label', () => {
    expect(numberedLabel('vote', 2)).toBe('vote-2');
    expect(numberedLabel('a'.repeat(63), 2)).toBe(`${'a'.repeat(61)}-2`);
  });
});

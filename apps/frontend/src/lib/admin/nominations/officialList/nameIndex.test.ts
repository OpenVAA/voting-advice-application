import { describe, expect, it } from 'vitest';
import { NameIndex } from './nameIndex';

describe('NameIndex', () => {
  const index = new NameIndex([
    { id: 'matti', name: 'Matti Virtanen' },
    { id: 'maija', name: 'Maija Virtanen' },
    { id: 'anna', name: 'Anna-Liisa Äijälä' }
  ]);

  it('finds a name in any order, and one with more given names', () => {
    expect(index.find('VIRTANEN MATTI')[0]).toMatchObject({ id: 'matti', exact: true });
    expect(index.find('Virtanen, Matti Juhani')[0]).toMatchObject({ id: 'matti', exact: false, contained: true });
  });

  it('finds a misspelt name, and no other', () => {
    expect(index.find('Mati Virtanen').map(({ id }) => id)).toEqual(['matti', 'maija']);
    expect(index.find('Aijala Anna Lisa')[0]).toMatchObject({ id: 'anna', exact: false });
    expect(index.find('Kalle Korhonen')).toEqual([]);
  });
});

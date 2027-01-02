import { describe, expect, it } from 'vitest';
import { constituenciesByElection, linkedIds } from './structureRows';

describe('linkedIds', () => {
  it('keeps the strings of a list, and answers none for anything else', () => {
    expect(linkedIds(['a', 1, null, 'b'])).toEqual(['a', 'b']);
    expect(linkedIds(null)).toEqual([]);
    expect(linkedIds('a')).toEqual([]);
  });
});

describe('constituenciesByElection', () => {
  it('gives each election the constituencies of its groups, each once', () => {
    const byElection = constituenciesByElection(
      [
        { id: 'e1', constituency_group_ids: ['g1', 'g2', 'gone'] },
        { id: 'e2', constituency_group_ids: null }
      ],
      [
        { id: 'g1', constituency_ids: ['c1', 'c2'] },
        { id: 'g2', constituency_ids: ['c2', 'c3'] }
      ]
    );
    expect(byElection.get('e1')).toEqual(['c1', 'c2', 'c3']);
    expect(byElection.get('e2')).toEqual([]);
  });
});

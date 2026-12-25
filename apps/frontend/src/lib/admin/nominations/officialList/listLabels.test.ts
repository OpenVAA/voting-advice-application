import { describe, expect, it, vi } from 'vitest';
import { listLabelsOf, rowNameOf } from './listLabels';
import type { OfficialListData } from './officialList.type';

vi.mock('#lib/i18n/index.ts', () => ({
  translate: (text: Record<string, string> | null, locale: string) => text?.[locale] ?? ''
}));

describe('listLabelsOf', () => {
  const nomination = {
    id: 'n',
    candidate_id: 'ann',
    constituency_id: 'north',
    organization_id: 'red',
    election_symbol: null,
    updated_at: 'v1',
    confirmed: false,
    public: false,
    waiting: false
  };
  const data: OfficialListData = {
    elections: [],
    election: { id: 'e', round: 1, parent_required: false },
    constituencies: [{ id: 'north', name: { en: 'North' }, short_name: null, external_id: null }],
    organizations: [
      { id: 'red', name: null, short_name: { en: 'R' }, external_id: null },
      { id: 'bare', name: null, short_name: null, external_id: null }
    ],
    candidates: [
      { id: 'ann', first_name: 'Ann', last_name: 'Oak', external_id: 'c-1' },
      { id: 'bare', first_name: null, last_name: null, external_id: 'c-2' }
    ],
    nominations: [nomination, { ...nomination, id: 'n2', organization_id: null }]
  };
  const labels = listLabelsOf(data, 'en');

  it('names candidates, constituencies and parties, with a dash for one without a name', () => {
    expect(['ann', 'bare'].map(labels.candidateName)).toEqual(['Ann Oak', '–']);
    expect(['north', 'red', 'bare', null].map(labels.valueName)).toEqual(['North', 'R', '–', '']);
  });

  it("puts a candidate's nominations in one line", () => {
    expect(labels.nominationLine('ann')).toBe('North, R; North');
    expect(labels.nominationLine('bare')).toBe('');
  });
});

describe('rowNameOf', () => {
  it('calls a row without a name by its number', () => {
    function t(key: string, params?: object): string {
      return `${key}${JSON.stringify(params)}`;
    }
    expect(rowNameOf({ index: 4, name: 'Ann', identifiers: {} }, t)).toBe('Ann');
    expect(rowNameOf({ index: 4, name: '', identifiers: {} }, t)).toBe('adminApp.officialList.rowNumber{"row":5}');
  });
});

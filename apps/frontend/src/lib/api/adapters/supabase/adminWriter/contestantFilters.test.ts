import { describe, expect, it } from 'vitest';
import { contestantFilterFields, contestantFiltersOf } from './contestantFilters';

const FILTERS = { unanswered: 'all', confirmed: false, party: 'p' } as const;

describe('the filters of the contestant list', () => {
  it('are written under the database keys and read back', () => {
    const fields = contestantFilterFields({ ...FILTERS, state: undefined });
    expect(fields).toEqual({ unanswered: 'all', confirmed: false, organization_id: 'p' });
    expect(contestantFiltersOf({ ...fields, unknown: 1 })).toEqual(FILTERS);
  });
});

/**
 * Hand-authored election dates are anchored to the seed's reference date.
 *
 * A literal date in a template drifts into the past as the calendar moves on, while every generated date follows `SEED_REF_DATE`. Every fixed election row of every built-in template, including the rows a helper such as `buildMinimal` writes, must therefore carry `SEED_ELECTION_DATE`, which is derived from `SEED_REF_DATE`.
 *
 * contract: pure I/O. No Supabase imports, no `createClient`, no `.rpc`.
 */

import { describe, expect, it } from 'vitest';
import { SEED_ELECTION_DATE, SEED_REF_DATE, seedElectionDate } from '../../src/ctx';
import { BUILT_IN_TEMPLATES } from '../../src/templates';

const DAY_MS = 24 * 60 * 60 * 1000;

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
}

describe('SEED_ELECTION_DATE', () => {
  it('is an ISO date derived from SEED_REF_DATE', () => {
    expect(SEED_ELECTION_DATE).toBe('2027-06-15');
    expect(seedElectionDate(SEED_REF_DATE)).toBe(SEED_ELECTION_DATE);
  });

  it('moves with the reference date by the same offset', () => {
    const offset = daysBetween(SEED_REF_DATE, SEED_ELECTION_DATE);
    for (const refDate of ['2028-01-01T00:00:00.000Z', '2030-09-30T12:00:00.000Z']) {
      const date = seedElectionDate(refDate);
      expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(daysBetween(refDate.slice(0, 10), date)).toBe(offset);
    }
  });
});

describe('built-in templates', () => {
  it('give every fixed election row the anchored date', () => {
    const offenders: Array<string> = [];
    let rows = 0;
    for (const [name, template] of Object.entries(BUILT_IN_TEMPLATES)) {
      for (const row of template.elections?.fixed ?? []) {
        if (!('election_date' in row)) continue;
        rows++;
        if (row.election_date !== SEED_ELECTION_DATE)
          offenders.push(`${name}: ${String(row.external_id)} = ${String(row.election_date)}`);
      }
    }
    expect(rows).toBeGreaterThan(0);
    expect(offenders, `election rows with a date other than ${SEED_ELECTION_DATE}`).toEqual([]);
  });
});

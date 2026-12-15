/**
 * The default template's demo election names carry the year of its election date.
 *
 * The election row's `election_date` is `SEED_ELECTION_DATE`, which follows the seed's reference date, so a year
 * written into `name` or `short_name` by hand falls out of step with it. Both names must end with the date's year,
 * in the template's own row and in every locale the pipeline's translation expansion writes.
 *
 * contract: pure I/O. No Supabase imports, no `createClient`, no `.rpc`.
 */

import { describe, expect, it } from 'vitest';
import { SEED_ELECTION_DATE } from '../../src/ctx';
import { fanOutLocales } from '../../src/locales';
import { runPipeline } from '../../src/pipeline';
import { defaultOverrides, defaultTemplate } from '../../src/templates/default';

type LocalizedName = Record<string, string>;

interface ElectionRow {
  external_id?: string;
  name?: LocalizedName;
  short_name?: LocalizedName;
  election_date?: string;
}

const YEAR = SEED_ELECTION_DATE.slice(0, 4);

function namesNotEndingWithYear(row: ElectionRow): Array<string> {
  const offenders: Array<string> = [];
  for (const field of ['name', 'short_name'] as const) {
    const value = row[field] ?? {};
    if (Object.keys(value).length === 0) offenders.push(`${field}: missing`);
    for (const [locale, text] of Object.entries(value))
      if (!text.endsWith(YEAR)) offenders.push(`${field}.${locale} = ${text}`);
  }
  return offenders;
}

describe('default template election names', () => {
  it('end with the year of the template row election date', () => {
    const rows = (defaultTemplate.elections?.fixed ?? []) as Array<ElectionRow>;
    expect(rows).toHaveLength(1);
    const [row] = rows;
    expect(row.election_date).toBe(SEED_ELECTION_DATE);
    expect(row.name?.en?.endsWith(YEAR)).toBe(true);
    expect(row.short_name?.en?.endsWith(YEAR)).toBe(true);
    expect(namesNotEndingWithYear(row)).toEqual([]);
  });

  it('end with the same year in every locale the pipeline writes', () => {
    const rows = fanOutLocales(
      runPipeline(defaultTemplate, defaultOverrides),
      defaultTemplate,
      defaultTemplate.seed ?? 42
    );
    const elections = rows.elections as Array<ElectionRow>;
    expect(elections).toHaveLength(1);
    const [row] = elections;
    expect(row.election_date).toBe(SEED_ELECTION_DATE);
    expect(Object.keys(row.name ?? {}).length).toBeGreaterThan(1);
    expect(namesNotEndingWithYear(row)).toEqual([]);
  });
});

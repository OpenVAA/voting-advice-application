/**
 * `defaultRandomValidEmit` range guard.
 *
 * The emitter's contract is "random VALID per question type". For a `number` question, valid means *inside the range the question itself declares* in `custom_data.min` / `custom_data.max` — the same range `NumberQuestion.isMatchable` reads and the same range `normalizeCoordinate` (`@openvaa/core`) throws outside of.
 *
 * The defect this guards against: the `number` branch drew from a hardcoded `0–100` regardless of the declared range, so the default template's one number question (`{ min: 0, max: 10 }`) received answers up to 100. That was latent until candidates became anon-visible — at which point the voter app began normalizing those answers and threw on render.
 *
 * Both bounds are read back OFF THE QUESTION ROW rather than written as literals in the assertion, so the guard follows a template that later changes its range instead of silently passing for the wrong reason.
 *
 * contract: pure I/O. No Supabase imports, no `createClient`, no `.rpc `.
 */

import { describe, expect, it } from 'vitest';
import { defaultRandomValidEmit, multiChoiceBoundsOf, rankingBoundsOf } from '../../src/emitters/answers';
import { defaultProject } from '../../src/emitters/latent/project';
import { makeCtx } from '../utils';
import type { Enums, TablesInsert } from '@openvaa/supabase-types';

const PROJECT_UUID = '00000000-0000-0000-0000-000000000001';
const CATEGORY_UUID = '00000000-0000-0000-0000-000000000099';

/**
 * Enough draws that a `0–100` draw against a narrow declared range is certain to be observed: for `[0, 10]` the per-draw escape probability is ~90/101, so 100 draws miss it with probability ~1e-100.
 */
const ITERATIONS = 100;

/** The documented fallback for a question that declares no range at all. */
const FALLBACK = { min: 0, max: 100 };

function mkNumberQ(extId: string, customData?: unknown): TablesInsert<'questions'> {
  return {
    external_id: extId,
    project_id: PROJECT_UUID,
    type: 'number' satisfies Enums<'question_type'>,
    category_id: CATEGORY_UUID,
    ...(customData !== undefined ? { custom_data: customData } : {})
  } as TablesInsert<'questions'>;
}

/** Read the declared bounds back off the row — never hardcoded in the assertion. */
function declaredRange(q: TablesInsert<'questions'>): { min: number; max: number } {
  const cd = (q.custom_data ?? {}) as { min?: unknown; max?: unknown };
  return {
    min: typeof cd.min === 'number' ? cd.min : FALLBACK.min,
    max: typeof cd.max === 'number' ? cd.max : FALLBACK.max
  };
}

/**
 * Draw `ITERATIONS` answers for `q` through the PRODUCTION emit path — one shared `Ctx` so the seeded Faker advances between calls (a fresh `makeCtx()` per call re-seeds to 42 and would return the same value every time).
 */
function drawMany(q: TablesInsert<'questions'>): Array<number> {
  const ctx = makeCtx();
  const cand = { external_id: 'seed_c_test', project_id: PROJECT_UUID } as TablesInsert<'candidates'>;
  const out: Array<number> = [];
  for (let i = 0; i < ITERATIONS; i++) {
    const emitted = defaultRandomValidEmit(cand, [q], ctx);
    out.push(emitted[q.external_id as string].value as number);
  }
  return out;
}

describe('defaultRandomValidEmit — number answers respect the declared range (TMPL-03)', () => {
  // Two declared ranges, so a fix that merely hardcodes the default template's `[0, 10]` cannot satisfy this guard either.
  it.each([
    { label: "the default template's number question", custom_data: { min: 0, max: 10 } },
    { label: 'a narrow off-centre range', custom_data: { min: 3, max: 6 } }
  ])('emits inside custom_data.min/max for $label', ({ custom_data }) => {
    const q = mkNumberQ('seed_q_ranged', custom_data);
    const { min, max } = declaredRange(q);
    const values = drawMany(q);
    const offenders = values.filter((v) => typeof v !== 'number' || v < min || v > max);
    expect(
      offenders,
      `${offenders.length}/${ITERATIONS} emitted number answers fall outside the range the question declares ` +
        `[${min}, ${max}] — e.g. ${String(offenders[0])} (observed span ${Math.min(...values)}–${Math.max(...values)})`
    ).toEqual([]);
  });

  it('falls back to the documented 0–100 span when the question declares no range', () => {
    const q = mkNumberQ('seed_q_unranged');
    const { min, max } = declaredRange(q);
    expect({ min, max }).toEqual(FALLBACK);
    const values = drawMany(q);
    const offenders = values.filter((v) => typeof v !== 'number' || v < min || v > max);
    expect(
      offenders,
      `${offenders.length}/${ITERATIONS} emitted number answers fall outside the documented fallback [${min}, ${max}]`
    ).toEqual([]);
    // The fallback must remain a real span, not a collapsed constant.
    expect(new Set(values).size).toBeGreaterThan(1);
  });
});

const RANKING_CHOICES = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];

function mkRankingQ(extId: string, customData?: unknown): TablesInsert<'questions'> {
  return {
    external_id: extId,
    project_id: PROJECT_UUID,
    type: 'preferenceOrder' satisfies Enums<'question_type'>,
    category_id: CATEGORY_UUID,
    choices: RANKING_CHOICES,
    ...(customData !== undefined ? { custom_data: customData } : {})
  } as TablesInsert<'questions'>;
}

/** Read the choice ids back off the row — never hardcoded in the assertion. */
function choiceIdsOf(q: TablesInsert<'questions'>): Array<string> {
  return (q.choices as Array<{ id: string }>).map((c) => c.id);
}

/** Draw `ITERATIONS` rankings for `q` through the production emit path, with one shared `Ctx`. */
function drawRankings(q: TablesInsert<'questions'>): Array<unknown> {
  const ctx = makeCtx();
  const cand = { external_id: 'seed_c_test', project_id: PROJECT_UUID } as TablesInsert<'candidates'>;
  const out: Array<unknown> = [];
  for (let i = 0; i < ITERATIONS; i++) {
    out.push(defaultRandomValidEmit(cand, [q], ctx)[q.external_id as string].value);
  }
  return out;
}

describe('rankingBoundsOf', () => {
  it.each([
    { label: 'neither bound', customData: undefined, expected: { min: 4, max: 4 } },
    {
      label: 'both bounds null',
      customData: { minSelections: null, maxSelections: null },
      expected: { min: 4, max: 4 }
    },
    { label: 'min only', customData: { minSelections: 2 }, expected: { min: 2, max: 4 } },
    { label: 'max only', customData: { maxSelections: 2 }, expected: { min: 1, max: 2 } },
    { label: 'both bounds', customData: { minSelections: 2, maxSelections: 3 }, expected: { min: 2, max: 3 } },
    { label: 'a bound that is not a number', customData: { minSelections: '2' }, expected: { min: 4, max: 4 } },
    { label: 'the min and max of a number question', customData: { min: 2, max: 3 }, expected: { min: 4, max: 4 } }
  ])('gives the effective bounds for $label', ({ customData, expected }) => {
    expect(rankingBoundsOf(4, customData)).toEqual(expected);
  });
});

describe('defaultRandomValidEmit — ranking answers lie in the effective bounds', () => {
  it.each([
    { label: 'neither bound', custom_data: undefined },
    { label: 'min only', custom_data: { minSelections: 2 } },
    { label: 'max only', custom_data: { maxSelections: 2 } },
    { label: 'both bounds', custom_data: { minSelections: 2, maxSelections: 3 } },
    { label: 'explicit null bounds', custom_data: { minSelections: null, maxSelections: null } }
  ])('emits a ranking of distinct choice ids for $label', ({ custom_data }) => {
    const q = mkRankingQ('seed_q_ranking', custom_data);
    const ids = choiceIdsOf(q);
    const { min, max } = rankingBoundsOf(ids.length, q.custom_data);
    const values = drawRankings(q);
    const offenders = values.filter(
      (v) =>
        !Array.isArray(v) ||
        v.length < min ||
        v.length > max ||
        new Set(v).size !== v.length ||
        v.some((id) => typeof id !== 'string' || !ids.includes(id))
    );
    expect(
      offenders,
      `${offenders.length}/${ITERATIONS} emitted rankings are not distinct choice ids of length in [${min}, ${max}]`
    ).toEqual([]);
    const rankings = values as Array<Array<string>>;
    expect(new Set(rankings.map((r) => r.join(','))).size).toBeGreaterThan(1);
    if (min < max) expect(new Set(rankings.map((r) => r.length)).size).toBeGreaterThan(1);
  });

  it('emits null for a ranking question without choices', () => {
    const q = { ...mkRankingQ('seed_q_ranking_empty'), choices: [] } as TablesInsert<'questions'>;
    expect(drawRankings(q)[0]).toBeNull();
  });
});

const MULTI_CHOICES = [
  { id: 'm1', label: { en: 'One' } },
  { id: 'm2', label: { en: 'Two' } },
  { id: 'm3', label: { en: 'Three' } },
  { id: 'm4', label: { en: 'Four' } }
];

/** Enough draws that a selection count outside a 2–3 window, about a third of unconstrained draws, is certain to be observed. */
const MULTI_ITERATIONS = 500;

function mkMultiQ(extId: string, customData?: unknown): TablesInsert<'questions'> {
  return {
    external_id: extId,
    project_id: PROJECT_UUID,
    type: 'multipleChoiceCategorical' satisfies Enums<'question_type'>,
    category_id: CATEGORY_UUID,
    choices: MULTI_CHOICES,
    ...(customData !== undefined ? { custom_data: customData } : {})
  } as TablesInsert<'questions'>;
}

/** The selections of `values` that are not distinct choice ids of `q` with a count in `[min, max]`. */
function multiOffenders(
  q: TablesInsert<'questions'>,
  values: Array<unknown>,
  min: number,
  max: number
): Array<unknown> {
  const ids = choiceIdsOf(q);
  return values.filter(
    (v) =>
      !Array.isArray(v) ||
      v.length < min ||
      v.length > max ||
      new Set(v).size !== v.length ||
      v.some((id) => typeof id !== 'string' || !ids.includes(id))
  );
}

const MULTI_CASES = [
  { label: 'neither bound', custom_data: undefined, min: 1, max: 4 },
  { label: 'both bounds', custom_data: { minSelections: 2, maxSelections: 3 }, min: 2, max: 3 },
  { label: 'an equal window', custom_data: { minSelections: 1, maxSelections: 1 }, min: 1, max: 1 },
  { label: 'min only', custom_data: { minSelections: 3 }, min: 3, max: 4 },
  { label: 'max only', custom_data: { maxSelections: 2 }, min: 1, max: 2 },
  { label: 'a min of 0, which counts as 1', custom_data: { minSelections: 0, maxSelections: 2 }, min: 1, max: 2 }
];

describe('multiChoiceBoundsOf', () => {
  it.each(MULTI_CASES)('gives the effective bounds for $label', ({ custom_data, min, max }) => {
    expect(multiChoiceBoundsOf(MULTI_CHOICES.length, custom_data)).toEqual({ min, max });
  });
});

describe('defaultRandomValidEmit — multi-choice answers lie in the effective bounds', () => {
  it.each(MULTI_CASES)(
    'emits distinct choice ids, minSelections to maxSelections of them, for $label',
    ({ custom_data, min, max }) => {
      const q = mkMultiQ('seed_q_multi', custom_data);
      const ctx = makeCtx();
      const cand = { external_id: 'seed_c_test', project_id: PROJECT_UUID } as TablesInsert<'candidates'>;
      const values: Array<unknown> = [];
      for (let i = 0; i < MULTI_ITERATIONS; i++) values.push(defaultRandomValidEmit(cand, [q], ctx).seed_q_multi.value);
      const offenders = multiOffenders(q, values, min, max);
      expect(offenders, `${offenders.length}/${MULTI_ITERATIONS} selections fall outside [${min}, ${max}]`).toEqual([]);
      if (min < max) expect(new Set(values.map((v) => (v as Array<string>).length)).size).toBe(max - min + 1);
    }
  );
});

describe('defaultProject — latent multi-choice answers lie in the effective bounds', () => {
  it.each(MULTI_CASES)('selects minSelections to maxSelections choices for $label', ({ custom_data, min, max }) => {
    const q = mkMultiQ('seed_q_multi', custom_data);
    const ctx = makeCtx();
    const values: Array<unknown> = [];
    for (let i = 0; i < MULTI_ITERATIONS; i++) {
      const position = [ctx.faker.number.float({ min: -1, max: 1 }), ctx.faker.number.float({ min: -1, max: 1 })];
      values.push(defaultProject(position, {}, [q], 0, ctx).seed_q_multi.value);
    }
    const offenders = multiOffenders(q, values, min, max);
    expect(offenders, `${offenders.length}/${MULTI_ITERATIONS} selections fall outside [${min}, ${max}]`).toEqual([]);
  });
});

describe('defaultRandomValidEmit — date answers are an adult date of birth', () => {
  const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;

  function drawDates(refDate: Date): Array<unknown> {
    const ctx = makeCtx({ refDate });
    const q = {
      external_id: 'seed_q_birthdate',
      project_id: PROJECT_UUID,
      type: 'date' satisfies Enums<'question_type'>,
      category_id: CATEGORY_UUID
    } as TablesInsert<'questions'>;
    const cand = { external_id: 'seed_c_test', project_id: PROJECT_UUID } as TablesInsert<'candidates'>;
    return Array.from(
      { length: ITERATIONS },
      () => defaultRandomValidEmit(cand, [q], ctx)[q.external_id as string].value
    );
  }

  it('lies between 18 and 100 years before refDate', () => {
    const refDate = new Date('2027-01-01T00:00:00.000Z');
    const values = drawDates(refDate);
    const offenders = values.filter((v) => {
      if (typeof v !== 'string' || new Date(v).toISOString() !== v) return true;
      const age = (refDate.getTime() - Date.parse(v)) / YEAR_MS;
      return age < 18 || age > 100;
    });
    expect(offenders, `${offenders.length}/${ITERATIONS} date answers are not 18 to 100 years before refDate`).toEqual(
      []
    );
  });

  it('is deterministic for a fixed seed', () => {
    const refDate = new Date('2027-01-01T00:00:00.000Z');
    expect(drawDates(refDate)).toEqual(drawDates(refDate));
  });
});

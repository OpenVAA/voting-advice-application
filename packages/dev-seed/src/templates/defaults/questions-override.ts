/**
 * Default-template questions override — enforces the type mix: majority Likert (ordinal), some categorical, exactly 1 boolean, plus one number-scale, one multipleChoiceCategorical and two ranking opinion questions and one ranking info question so the demo exercises those question inputs. NO text/date/image/multipleText.
 *
 * Split:
 *   - 18 singleChoiceOrdinal (5-point Likert)
 *   - 5  singleChoiceCategorical (3-5 choices each)
 *   - 1  boolean
 *   - 1  number (custom_data min/max, matchable)
 *   - 1  multipleChoiceCategorical (4 choices, minSelections 2 / maxSelections 3)
 *   - 2  preferenceOrder opinion questions: a partial ranking (5 choices, custom_data maxSelections 3) and a complete one (4 choices, no bounds, with custom_data rangeLabels in en, fi and sv)
 *   - 1  preferenceOrder info question: a complete ranking (4 choices, no bounds)
 *
 * Total: 29
 *
 * Every 5th question (indices 0, 5, 10, 15, 20, 25) additionally carries a `customData.terms` definition whose trigger is a word from the question's own name, so the in-text term popup (Term.svelte) renders in the demo data.
 *
 * The latent emitter (emitters/latent/project.ts) supports number (via the defaultRandomValidEmit fallback) and multipleChoiceCategorical (mapMultiCategorical), so candidate answers for both types are emitted.
 *
 * ⚠ They are NOT emitted validly "for free". A fallback that draws every number answer from a hardcoded 0-100, irrespective of the range the question declares below, gives the { min: 0, max: 10 } number question 294 out-of-range answers out of 327 — measured — which normalizeCoordinate (@openvaa/core) throws on. The fallback reads custom_data.min/max, and tests/emitters/answers.test.ts holds it there.
 *
 * Opinion questions are distributed round-robin across the opinion categories of `ctx.refs.question_categories`, so every opinion category receives questions; the info question goes to the first info category.
 *
 * The latent emitter (installed by `pipeline.ts`) exercises the latent model for ordinal + categorical types. Boolean falls back to `defaultRandomValidEmit` — same behavior as the default generator.
 *
 * `QUESTION_PLAN` contains only ordinal / categorical / boolean / number / multipleChoiceCategorical / preferenceOrder questions; no `text/date/image/multipleText` path is possible. Ranking answers come from the `defaultRandomValidEmit` fallback, within the bounds `rankingBoundsOf` reads from `custom_data`.
 */

import type { Faker } from '@faker-js/faker';
import type { Enums, TablesInsert } from '@openvaa/supabase-types';
import type { LocaleCode } from '../../locales';
import type { Ctx } from '../../types';

type QuestionType = Enums<'question_type'>;

/** The choice count and `custom_data` of a ranking question: its bounds and the labels of its two ends. A ranking with no bounds is complete. */
interface RankingPlan {
  choiceCount: number;
  customData?: {
    maxSelections?: number;
    rangeLabels?: { top: SeedLocalizedLabel; bottom: SeedLocalizedLabel };
  };
}

/** A label in every locale of `LOCALES`; the locale fan-out does not reach `custom_data`. */
type SeedLocalizedLabel = Record<LocaleCode, string>;

/** A plan entry: a ranking carries its ranking plan, every other type none. */
type PlanEntry =
  | { type: Exclude<QuestionType, 'preferenceOrder'>; categoryType: Enums<'category_type'> }
  | { type: 'preferenceOrder'; categoryType: Enums<'category_type'>; ranking: RankingPlan };

/** An opinion question of a type other than a ranking. */
function opinion(type: Exclude<QuestionType, 'preferenceOrder'>): PlanEntry {
  return { type, categoryType: 'opinion' };
}

/**
 * Per-index plan: the question type, the category type the question goes to and, for a ranking, its choice count and bounds. Length is exactly 29 (questions count).
 *
 *   Indices  0..17 → 18 × singleChoiceOrdinal
 *   Indices 18..22 →  5 × singleChoiceCategorical
 *   Index      23  →  1 × boolean
 *   Index      24  →  1 × number
 *   Index      25  →  1 × multipleChoiceCategorical
 *   Index      26  →  1 × preferenceOrder, partial (5 choices, at most 3 ranked)
 *   Index      27  →  1 × preferenceOrder, complete (4 choices), with range labels
 *   Index      28  →  1 × preferenceOrder, complete (4 choices), info
 */
const QUESTION_PLAN: ReadonlyArray<PlanEntry> = [
  ...Array.from({ length: 18 }, () => opinion('singleChoiceOrdinal')),
  ...Array.from({ length: 5 }, () => opinion('singleChoiceCategorical')),
  opinion('boolean'),
  opinion('number'),
  opinion('multipleChoiceCategorical'),
  { type: 'preferenceOrder', categoryType: 'opinion', ranking: { choiceCount: 5, customData: { maxSelections: 3 } } },
  {
    type: 'preferenceOrder',
    categoryType: 'opinion',
    ranking: {
      choiceCount: 4,
      customData: {
        rangeLabels: {
          top: { en: 'Most important', fi: 'Tärkein', sv: 'Viktigast' },
          bottom: { en: 'Least important', fi: 'Vähiten tärkeä', sv: 'Minst viktig' }
        }
      }
    }
  },
  { type: 'preferenceOrder', categoryType: 'info', ranking: { choiceCount: 4 } }
];

/**
 * Standard 5-point Likert choices. Mirrors QuestionsGenerator.LIKERT_5 exactly (including `normalizableValue` on every entry) so the latent emitter's ordinal dispatch (the `COORDINATE` inverse-normalize in `emitters/latent/project.ts`) works without special-casing.
 */
const LIKERT_5 = [
  { id: '1', label: { en: 'Strongly disagree' }, normalizableValue: 1 },
  { id: '2', label: { en: 'Disagree' }, normalizableValue: 2 },
  { id: '3', label: { en: 'Neutral' }, normalizableValue: 3 },
  { id: '4', label: { en: 'Agree' }, normalizableValue: 4 },
  { id: '5', label: { en: 'Strongly agree' }, normalizableValue: 5 }
] as const;

/**
 * Build categorical choices for a given category question. Count varies 3-5 (faker-driven per index for visual variety). Labels are faker nouns — the locale fan-out expands `label.en` across locales if the template sets `generateTranslationsForAllLocales: true`.
 *
 * Note: fanOutLocales (locales.ts) does not currently expand nested `choices[].label` fields — only top-level `name`/`info`/`short_name`.
 * Synthetic categorical labels therefore stay in `en` only across locales; the default template tolerates this visual trade-off.
 */
function buildCategoricalChoices(faker: Faker, count: number): Array<{ id: string; label: { en: string } }> {
  return Array.from({ length: count }, (_, i) => ({
    id: `choice_${i}`,
    label: { en: capitalize(faker.word.noun()) }
  }));
}

function capitalize(s: string): string {
  return s.length === 0 ? s : s[0].toUpperCase() + s.slice(1);
}

/**
 * Pick a term-trigger word from a generated question name: the longest mid-sentence word (first word excluded — it is capitalized), stripped of punctuation, length >= 4. Deterministic: longest wins, ties broken by first occurrence. Returns undefined when no word qualifies.
 *
 * The trigger must appear VERBATIM in the question text — `QuestionHeading` splits `question.text` on the trigger strings to render the `<Term>` popup affordance. Locale fan-out mirrors the `en` name to all locales, so an English trigger matches in every locale.
 */
function pickTermTrigger(name: string): string | undefined {
  const words = name
    .split(/\s+/)
    .slice(1)
    .map((w) => w.replace(/[^\p{L}\p{N}-]/gu, ''))
    .filter((w) => w.length >= 4);
  if (words.length === 0) return undefined;
  return words.reduce((longest, w) => (w.length > longest.length ? w : longest));
}

/**
 * Every TERM_EVERY-th question gets a `customData.terms` definition (indices 0, 5, 10, 15, 20, 25 of the 29 questions) so the in-text term popup (`Term.svelte` toggletip) is exercised by the default demo dataset.
 */
const TERM_EVERY = 5;

/**
 * Questions override. Replaces QuestionsGenerator's type rotation with the fixed split. Row shape matches QuestionsGenerator output (external_id, project_id, type, name, choices[?], category ref, sort_order, required, allow_open) so bulk_import + the writer's localization fan-out process these rows identically to generator output.
 */
export function questionsOverride(_fragment: unknown, ctx: Ctx): Array<Record<string, unknown>> {
  const { faker, projectId, externalIdPrefix } = ctx;
  // The pipeline fills the refs with the full emitted rows; the public type narrows them to the external id.
  const cats = ctx.refs.question_categories as Array<{ external_id: string; category_type?: string | null }>;
  const opinionCats = cats.filter((c) => (c.category_type ?? 'opinion') === 'opinion');
  const infoCats = cats.filter((c) => c.category_type === 'info');
  if (opinionCats.length === 0) {
    throw new Error(
      'questionsOverride: expected at least 1 opinion question category in ctx.refs.question_categories. ' +
        'Templates using this override must populate `question_categories.fixed[]` (or `count`).'
    );
  }
  if (infoCats.length === 0 && QUESTION_PLAN.some((p) => p.categoryType === 'info')) {
    throw new Error(
      'questionsOverride: expected an info question category in ctx.refs.question_categories for the info question. ' +
        "Templates using this override must declare one with `category_type: 'info'`."
    );
  }

  const rows: Array<Record<string, unknown>> = [];
  let opinionIndex = 0;
  for (let i = 0; i < QUESTION_PLAN.length; i++) {
    const plan = QUESTION_PLAN[i];
    const { type, categoryType } = plan;
    const category = categoryType === 'info' ? infoCats[0] : opinionCats[opinionIndex++ % opinionCats.length];
    const row: Record<string, unknown> = {
      external_id: `${externalIdPrefix}q_${String(i).padStart(3, '0')}`,
      project_id: projectId,
      type,
      name: { en: capitalize(faker.lorem.sentence({ min: 6, max: 12 }).replace(/\.$/, '?')) },
      allow_open: categoryType === 'opinion',
      required: categoryType === 'opinion',
      sort_order: i,
      category: { external_id: category.external_id }
    };

    if (type === 'singleChoiceOrdinal') {
      row.choices = LIKERT_5;
    } else if (type === 'singleChoiceCategorical') {
      // 3-5 choices per categorical question for variety.
      const n = 3 + faker.number.int({ min: 0, max: 2 });
      row.choices = buildCategoricalChoices(faker, n);
      // Mark categorical questions filterable so they render in the voter results filter modal — combined with the parent-nomination filters (organization affiliation), this exercises the full filter surface against the default Finnish demo seed.
      row.custom_data = { filterable: true };
    } else if (type === 'number') {
      // number-scale opinion question. custom_data min/max makes it matchable (NumberQuestion.isMatchable) and drives the slider input.
      row.custom_data = { min: 0, max: 10 };
    } else if (type === 'multipleChoiceCategorical') {
      // multi-choice opinion question with 4 choices + the selection-count constraints so the demo exercises the helper text.
      row.choices = buildCategoricalChoices(faker, 4);
      row.custom_data = { filterable: true, minSelections: 2, maxSelections: 3 };
    } else if (plan.type === 'preferenceOrder') {
      row.choices = buildCategoricalChoices(faker, plan.ranking.choiceCount);
      if (plan.ranking.customData) row.custom_data = { ...plan.ranking.customData };
    }
    // boolean: no choices (QuestionsGenerator pattern — boolean is schema-free).

    // 1/5 of questions carry a term definition in customData (see TERM_EVERY).
    // Merged AFTER the type branches so the categorical `filterable` flag is preserved. Trigger is a word from the question's own name; content is seeded-faker prose (deterministic — same seed, same rows).
    if (i % TERM_EVERY === 0) {
      const trigger = pickTermTrigger((row.name as { en: string }).en);
      if (trigger) {
        row.custom_data = {
          ...(row.custom_data as Record<string, unknown> | undefined),
          terms: {
            en: [
              {
                triggers: [trigger],
                title: capitalize(trigger),
                content: capitalize(faker.lorem.sentence({ min: 8, max: 14 }))
              }
            ]
          }
        };
      }
    }

    rows.push(row);
  }

  return rows as unknown as Array<Record<string, unknown> & Partial<TablesInsert<'questions'>>>;
}

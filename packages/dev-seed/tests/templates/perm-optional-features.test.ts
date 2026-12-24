/**
 * `perm-optional-features` template contract: the shape the spec's picker, scores and absences depend on, which is two constituencies in one group, a five-point and a ranking question in one category, the two candidates' answers, and no arguments, range labels or settings of the tested features.
 *
 * contract: pure shape assertions plus the shared settings schema. No Supabase imports.
 */

import { StoredSettingsSchema } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { BUILT_IN_TEMPLATES } from '../../src/templates';
import {
  PERM_OPTIONAL_FEATURES_PREFIX,
  permOptionalFeaturesTemplate
} from '../../src/templates/e2e/perm/perm-optional-features';

const P = PERM_OPTIONAL_FEATURES_PREFIX;

/** The fixed rows of a table of the template. */
function rows(table: string): Array<Record<string, unknown>> {
  const fragment = (permOptionalFeaturesTemplate as Record<string, { fixed?: Array<Record<string, unknown>> }>)[table];
  return fragment?.fixed ?? [];
}

describe('perm-optional-features', () => {
  it('uses its own prefix and leaves the project open', () => {
    expect(PERM_OPTIONAL_FEATURES_PREFIX).toBe('e2e-perm-optional-features-');
    expect(permOptionalFeaturesTemplate.externalIdPrefix).toBe(P);
    expect(permOptionalFeaturesTemplate.openForVoters).not.toBe(false);
  });

  it('has one election in one group of two constituencies', () => {
    expect(rows('elections')).toHaveLength(1);
    expect(rows('constituencies').map(({ external_id }) => external_id)).toEqual(['co-1a', 'co-1b']);
    const groups = rows('constituency_groups');
    expect(groups).toHaveLength(1);
    expect(groups[0].constituencies).toEqual([{ external_id: `${P}co-1a` }, { external_id: `${P}co-1b` }]);
  });

  it('nominates both organizations and both candidates in each constituency', () => {
    for (const constituency of ['co-1a', 'co-1b']) {
      const nominations = rows('nominations').filter(
        (row) => (row.constituency as { external_id: string }).external_id === `${P}${constituency}`
      );
      expect(nominations.filter((row) => row.organization)).toHaveLength(2);
      expect(nominations.filter((row) => row.candidate).map((row) => row.candidate)).toEqual([
        { external_id: `${P}cand-1` },
        { external_id: `${P}cand-2` }
      ]);
    }
  });

  it('asks a five-point question with an info text and a ranking question in one category', () => {
    const [likert, ranking, ...others] = rows('questions');
    expect(others).toEqual([]);
    expect(likert).toMatchObject({ type: 'singleChoiceOrdinal', info: { en: expect.any(String) } });
    expect(likert.choices).toHaveLength(5);
    expect(likert.custom_data).toBeUndefined();
    expect(ranking).toMatchObject({ type: 'preferenceOrder', custom_data: { minSelections: 2, maxSelections: 3 } });
    expect(ranking.choices).toHaveLength(4);
    expect(ranking.custom_data).not.toHaveProperty('rangeLabels');
    expect(ranking.category).toEqual(likert.category);
  });

  it('gives the candidates the answers the expected scores are derived from', () => {
    expect(rows('candidates').map(({ answersByExternalId }) => answersByExternalId)).toEqual([
      { [`${P}qu-opin-l5-1`]: { value: '4' }, [`${P}qu-opin-ranking`]: { value: ['b', 'a'] } },
      { [`${P}qu-opin-l5-1`]: { value: '3' }, [`${P}qu-opin-ranking`]: { value: ['c', 'd'] } }
    ]);
  });

  it('turns the category tags on and leaves the tested features unset, in settings the stored schema accepts', () => {
    const result = StoredSettingsSchema.safeParse(rows('app_settings')[0].settings);
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
    expect(result.data?.questions?.showCategoryTags).toBe(true);
    expect(result.data?.questions?.showQuestionNumber).toBeUndefined();
    expect(result.data?.questions?.showArgumentsInBasicInfo).toBeUndefined();
    expect(result.data?.matching?.distanceMetric).toBeUndefined();
    expect(result.data?.elections?.fewNominationsWarning).toBeUndefined();
  });

  it('is registered as perm-optional-features', () => {
    expect(BUILT_IN_TEMPLATES['perm-optional-features']).toBe(permOptionalFeaturesTemplate);
  });
});

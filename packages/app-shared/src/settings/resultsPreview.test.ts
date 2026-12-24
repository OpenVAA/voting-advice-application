import { describe, expect, it } from 'vitest';
import { dynamicSettings } from './dynamicSettings';
import { resolveResultsPreview, RESULTS_PREVIEW_MAX } from './resultsPreview';
import type { ResultsPreviewSettings } from './resultsPreview';

/** The shipped preview, switched on. */
const ENABLED: ResultsPreviewSettings = { ...dynamicSettings.questions.resultsPreview, enabled: true };

describe('resolveResultsPreview', () => {
  it('is off when the setting is disabled', () => {
    expect(
      resolveResultsPreview({ resultsPreview: { ...ENABLED, enabled: false }, minimumAnswers: 5 })
    ).toBeUndefined();
  });

  it('uses the matching threshold when the setting has none, and keeps the other members', () => {
    const { enabled: _enabled, ...members } = ENABLED;
    expect(resolveResultsPreview({ resultsPreview: ENABLED, minimumAnswers: 5 })).toEqual({
      ...members,
      minimumAnswers: 5
    });
  });

  it('caps the number of results', () => {
    expect(
      resolveResultsPreview({
        resultsPreview: { ...ENABLED, numResults: RESULTS_PREVIEW_MAX + 15 },
        minimumAnswers: 5
      })?.numResults
    ).toBe(RESULTS_PREVIEW_MAX);
  });

  it('never lets minimumAnswers fall below the matching threshold', () => {
    expect(
      resolveResultsPreview({ resultsPreview: { ...ENABLED, minimumAnswers: 2 }, minimumAnswers: 5 })?.minimumAnswers
    ).toBe(5);
    expect(
      resolveResultsPreview({ resultsPreview: { ...ENABLED, minimumAnswers: 8 }, minimumAnswers: 5 })?.minimumAnswers
    ).toBe(8);
  });

  it('drops unknown content parts and keeps an empty list', () => {
    const withUnknown = { ...ENABLED, contents: ['score', 'party'] } as unknown as ResultsPreviewSettings;
    expect(resolveResultsPreview({ resultsPreview: withUnknown, minimumAnswers: 5 })?.contents).toEqual(['score']);
    expect(
      resolveResultsPreview({ resultsPreview: { ...ENABLED, contents: [] }, minimumAnswers: 5 })?.contents
    ).toEqual([]);
  });

  it('passes the entity type and initial state through', () => {
    expect(
      resolveResultsPreview({
        resultsPreview: { ...ENABLED, entityType: 'organization', initiallyOpen: false },
        minimumAnswers: 5
      })
    ).toMatchObject({ entityType: 'organization', initiallyOpen: false });
  });

  it('passes the election id through and reads an empty one as unset', () => {
    expect(
      resolveResultsPreview({ resultsPreview: { ...ENABLED, electionId: 'election-1' }, minimumAnswers: 5 })?.electionId
    ).toBe('election-1');
    expect(
      resolveResultsPreview({ resultsPreview: { ...ENABLED, electionId: '' }, minimumAnswers: 5 })
    ).not.toHaveProperty('electionId');
  });
});

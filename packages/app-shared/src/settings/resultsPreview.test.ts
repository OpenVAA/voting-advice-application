import { describe, expect, it } from 'vitest';
import { resolveResultsPreview } from './resultsPreview';

describe('resolveResultsPreview', () => {
  it('is off when the setting is absent or disabled', () => {
    expect(resolveResultsPreview({ resultsPreview: undefined, minimumAnswers: 5 })).toBeUndefined();
    expect(
      resolveResultsPreview({ resultsPreview: { enabled: false, numResults: 3 }, minimumAnswers: 5 })
    ).toBeUndefined();
  });

  it('uses the matching threshold and the defaults when only enabled', () => {
    expect(resolveResultsPreview({ resultsPreview: { enabled: true, numResults: 3 }, minimumAnswers: 5 })).toEqual({
      entityType: 'candidate',
      numResults: 3,
      minimumAnswers: 5,
      contents: ['score'],
      initiallyOpen: true
    });
  });

  it.each([
    [25, 10],
    [0, 1],
    [2.7, 2],
    [NaN, 3]
  ])('clamps numResults %s to %s', (numResults, expected) => {
    expect(
      resolveResultsPreview({ resultsPreview: { enabled: true, numResults }, minimumAnswers: 5 })?.numResults
    ).toBe(expected);
  });

  it('never lets minimumAnswers fall below the matching threshold', () => {
    expect(
      resolveResultsPreview({ resultsPreview: { enabled: true, minimumAnswers: 2 }, minimumAnswers: 5 })?.minimumAnswers
    ).toBe(5);
    expect(
      resolveResultsPreview({ resultsPreview: { enabled: true, minimumAnswers: 8 }, minimumAnswers: 5 })?.minimumAnswers
    ).toBe(8);
  });

  it('drops unknown content parts and keeps an empty list', () => {
    const withUnknown = { enabled: true, contents: ['score', 'party'] } as unknown as Parameters<
      typeof resolveResultsPreview
    >[0]['resultsPreview'];
    expect(resolveResultsPreview({ resultsPreview: withUnknown, minimumAnswers: 5 })?.contents).toEqual(['score']);
    expect(
      resolveResultsPreview({ resultsPreview: { enabled: true, contents: [] }, minimumAnswers: 5 })?.contents
    ).toEqual([]);
  });

  it('passes the entity type and initial state through', () => {
    expect(
      resolveResultsPreview({
        resultsPreview: { enabled: true, entityType: 'organization', initiallyOpen: false },
        minimumAnswers: 5
      })
    ).toMatchObject({ entityType: 'organization', initiallyOpen: false });
  });
});

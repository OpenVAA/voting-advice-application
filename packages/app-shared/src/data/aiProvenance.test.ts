import { describe, expect, it } from 'vitest';
import { aiProvenanceOf, isAiDraft } from './aiProvenance';

const AI = { model: 'm', generatedAt: '2027-01-01T00:00:00Z' };

describe('isAiDraft', () => {
  it('is false for an item a person wrote', () => {
    expect(isAiDraft({ title: 't', content: 'c' })).toBe(false);
    expect(isAiDraft({ title: 't', ai: undefined })).toBe(false);
    expect(isAiDraft('text')).toBe(false);
  });

  it('is true for a generated item until it is approved', () => {
    expect(isAiDraft({ content: 'c', ai: AI })).toBe(true);
    expect(isAiDraft({ content: 'c', ai: { ...AI, approved: false } })).toBe(true);
    expect(isAiDraft({ content: 'c', ai: { ...AI, approved: true } })).toBe(false);
  });

  it.each([true, 'yes', 1])('treats the malformed mark %s as an unapproved draft', (ai) => {
    expect(isAiDraft({ content: 'c', ai })).toBe(true);
    expect(aiProvenanceOf({ ai })).toEqual({});
  });

  it('does not take a truthy value other than true as an approval', () => {
    expect(isAiDraft({ ai: { ...AI, approved: 'true' } })).toBe(true);
  });
});

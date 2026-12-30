import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AI_WRITTEN_LISTS, aiProvenanceOf, isAiDraft } from './aiProvenance';

const AI = { model: 'm', generatedAt: '2027-01-01T00:00:00Z' };

describe('AI_WRITTEN_LISTS', () => {
  it('names the lists the database keeps unapproved texts out of', () => {
    const url = new URL('../../../../apps/supabase/supabase/schema/533-program-changes.sql', import.meta.url);
    const [, lists = ''] =
      readFileSync(url, 'utf8').match(/FUNCTION private\.ai_written_list_items [\s\S]*?unnest\(ARRAY\[([^\]]*)\]\)/) ??
      [];
    expect(
      lists,
      'private.ai_written_list_items was not found in 533-program-changes.sql: update the pattern of this test'
    ).not.toBe('');
    expect(
      [...lists.matchAll(/'([^']+)'/g)].map(([, name]) => name),
      'AI_WRITTEN_LISTS and the array of private.ai_written_list_items differ: a list the model writes must be named in both, in a new migration and in aiProvenance.ts'
    ).toEqual([...AI_WRITTEN_LISTS]);
  });
});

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

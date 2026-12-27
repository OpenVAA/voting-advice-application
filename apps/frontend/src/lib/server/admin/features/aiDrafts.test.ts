import { describe, expect, it, vi } from 'vitest';
import { aiDraftDecisionOf, readAiDrafts, resolveAiDrafts } from './aiDrafts';
import type { AiDraftWriter } from './aiDrafts';

const AI = { model: 'm', generatedAt: '2026-01-01T00:00:00.000Z' };
const DRAFT = { title: 'Draft', content: '<b>bold</b>', ai: { ...AI, approved: false } };
const APPROVED = { title: 'Approved', content: 'a', ai: { ...AI, approved: true } };
const WRITTEN = { title: 'By a person', content: 'p' };

/** A writer over one question with the given custom data, recording what is saved. */
function writerOf(customData: unknown, save: 'success' | 'failure' = 'success') {
  const updateQuestionLocale = vi.fn(async () => ({ type: save }));
  const writer = {
    listQuestionInterchangeRows: async () => ({
      type: 'success',
      categories: [],
      imageCount: 0,
      questions: [{ id: 'q1', name: { en: 'Question one', fi: 'Kysymys yksi' }, custom_data: customData }]
    }),
    updateQuestionLocale
  } as unknown as AiDraftWriter;
  return { writer, updateQuestionLocale };
}

describe('readAiDrafts', () => {
  it('lists only unapproved drafts, one group for each locale and kind', async () => {
    const { writer } = writerOf({
      infoSections: { fi: [WRITTEN, DRAFT, APPROVED], sv: [APPROVED] },
      arguments: { fi: [{ type: 'likertPros', arguments: [{ id: '1', content: 'For' }], ai: AI }] },
      terms: [{ triggers: ['x'], content: 'no locale', ai: AI }]
    });
    await expect(readAiDrafts(writer, 'fi')).resolves.toEqual([
      {
        questionId: 'q1',
        questionName: 'Kysymys yksi',
        locale: 'fi',
        kind: 'arguments',
        generatedAt: AI.generatedAt,
        model: 'm',
        items: [{ heading: 'likertPros', lines: ['For'] }]
      },
      {
        questionId: 'q1',
        questionName: 'Kysymys yksi',
        locale: 'fi',
        kind: 'infoSections',
        generatedAt: AI.generatedAt,
        model: 'm',
        items: [{ heading: 'Draft', lines: ['<b>bold</b>'] }]
      }
    ]);
    await expect(readAiDrafts(writer, 'fi', ['terms'])).resolves.toEqual([]);
  });

  it('answers undefined when the questions cannot be read', async () => {
    const writer = { listQuestionInterchangeRows: async () => ({ type: 'failure' }) } as unknown as AiDraftWriter;
    await expect(readAiDrafts(writer, 'en')).resolves.toBeUndefined();
  });
});

describe('resolveAiDrafts', () => {
  const target = { questionId: 'q1', locale: 'fi', kind: 'infoSections' } as const;

  it('approves the drafts and keeps every other item as it is', async () => {
    const { writer, updateQuestionLocale } = writerOf({ infoSections: { fi: [WRITTEN, DRAFT, APPROVED] } });
    await expect(resolveAiDrafts(writer, { ...target, decision: 'approve' })).resolves.toBe('done');
    expect(updateQuestionLocale).toHaveBeenCalledWith({
      id: 'q1',
      locale: 'fi',
      data: { customData: { infoSections: [WRITTEN, { ...DRAFT, ai: { ...AI, approved: true } }, APPROVED] } }
    });
  });

  it('discards the drafts alone', async () => {
    const { writer, updateQuestionLocale } = writerOf({ infoSections: { fi: [WRITTEN, DRAFT, APPROVED] } });
    await expect(resolveAiDrafts(writer, { ...target, decision: 'discard' })).resolves.toBe('done');
    expect(updateQuestionLocale).toHaveBeenCalledWith({
      id: 'q1',
      locale: 'fi',
      data: { customData: { infoSections: [WRITTEN, APPROVED] } }
    });
  });

  it('writes nothing when the question holds no such draft', async () => {
    const { writer, updateQuestionLocale } = writerOf({ infoSections: { fi: [WRITTEN, APPROVED] } });
    await expect(resolveAiDrafts(writer, { ...target, decision: 'approve' })).resolves.toBe('nothing');
    await expect(resolveAiDrafts(writer, { ...target, locale: '__proto__', decision: 'approve' })).resolves.toBe(
      'nothing'
    );
    await expect(resolveAiDrafts(writer, { ...target, questionId: 'other', decision: 'discard' })).resolves.toBe(
      'nothing'
    );
    expect(updateQuestionLocale).not.toHaveBeenCalled();
  });

  it('answers failed when the save fails', async () => {
    const { writer } = writerOf({ infoSections: { fi: [DRAFT] } }, 'failure');
    await expect(resolveAiDrafts(writer, { ...target, decision: 'approve' })).resolves.toBe('failed');
  });
});

describe('aiDraftDecisionOf', () => {
  /** A form of the given fields. */
  function form(fields: Record<string, string>): FormData {
    const data = new FormData();
    for (const [name, value] of Object.entries(fields)) data.set(name, value);
    return data;
  }

  it('reads a decision, and none from a form that asks for something else', () => {
    expect(aiDraftDecisionOf(form({ intent: 'approve', questionId: 'q1', locale: 'fi', kind: 'terms' }))).toEqual({
      questionId: 'q1',
      locale: 'fi',
      kind: 'terms',
      decision: 'approve'
    });
    expect(aiDraftDecisionOf(form({ electionId: 'e1' }))).toBeUndefined();
  });

  it('refuses a decision with a field missing or unknown', () => {
    expect(aiDraftDecisionOf(form({ intent: 'discard', questionId: 'q1', locale: 'fi', kind: 'info' }))).toBe(
      'invalid'
    );
    expect(aiDraftDecisionOf(form({ intent: 'discard', locale: 'fi', kind: 'terms' }))).toBe('invalid');
  });
});

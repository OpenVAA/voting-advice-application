import { describe, expect, it, vi } from 'vitest';
import { readAiDrafts, resolveAiDrafts } from './aiDrafts';
import type { AiDraftWriter } from './aiDrafts';

const AI = { model: 'm', generatedAt: '2026-01-01T00:00:00.000Z' };
const DRAFT = { title: 'Draft', content: '<b>bold</b>', ai: { ...AI, approved: false } };
const APPROVED = { title: 'Approved', content: 'a', ai: { ...AI, approved: true } };
const VERSION = '2026-01-01T00:00:00.123456+00:00';
const WRITTEN = { title: 'By a person', content: 'p' };

/** A writer over one question with the given custom data, recording what is saved. */
function writerOf(customData: unknown, save: 'success' | 'changed' | 'failure' = 'success') {
  const updateQuestionLocale = vi.fn(async () => ({ type: save }));
  const writer = {
    listQuestionInterchangeRows: async () => ({
      type: 'success',
      categories: [],
      imageCount: 0,
      questions: [
        { id: 'q1', name: { en: 'Question one', fi: 'Kysymys yksi' }, updated_at: VERSION, custom_data: customData }
      ]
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
        version: VERSION,
        questionName: 'Kysymys yksi',
        locale: 'fi',
        kind: 'arguments',
        generatedAt: AI.generatedAt,
        model: 'm',
        items: [{ heading: 'likertPros', lines: ['For'] }]
      },
      {
        questionId: 'q1',
        version: VERSION,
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

  it('shows a text of any type, as the Voter App prints it, and no time that cannot be read', async () => {
    const ai = { generatedAt: 'just now', approved: false };
    const { writer } = writerOf({
      infoSections: { fi: [{ title: 'T', content: ['Hidden text'], ai }] },
      arguments: { fi: [{ type: 'likertPros', arguments: [{ id: '1', content: 42 }], ai }] }
    });
    const groups = await readAiDrafts(writer, 'fi');
    expect(groups?.map(({ items }) => items)).toEqual([
      [{ heading: 'likertPros', lines: ['42'] }],
      [{ heading: 'T', lines: ['Hidden text'] }]
    ]);
    expect(groups?.every((group) => !('generatedAt' in group))).toBe(true);
  });

  it('answers undefined when the questions cannot be read', async () => {
    const writer = { listQuestionInterchangeRows: async () => ({ type: 'failure' }) } as unknown as AiDraftWriter;
    await expect(readAiDrafts(writer, 'en')).resolves.toBeUndefined();
  });
});

describe('resolveAiDrafts', () => {
  const target = { questionId: 'q1', locale: 'fi', kind: 'infoSections', expectedVersion: VERSION } as const;

  it('approves the drafts and keeps every other item as it is', async () => {
    const { writer, updateQuestionLocale } = writerOf({ infoSections: { fi: [WRITTEN, DRAFT, APPROVED] } });
    await expect(resolveAiDrafts(writer, { ...target, decision: 'approve' })).resolves.toBe('done');
    expect(updateQuestionLocale).toHaveBeenCalledWith({
      id: 'q1',
      locale: 'fi',
      data: { customData: { infoSections: [WRITTEN, { ...DRAFT, ai: { ...AI, approved: true } }, APPROVED] } },
      expectedVersion: VERSION
    });
  });

  it('discards the drafts alone', async () => {
    const { writer, updateQuestionLocale } = writerOf({ infoSections: { fi: [WRITTEN, DRAFT, APPROVED] } });
    await expect(resolveAiDrafts(writer, { ...target, decision: 'discard' })).resolves.toBe('done');
    expect(updateQuestionLocale).toHaveBeenCalledWith({
      id: 'q1',
      locale: 'fi',
      data: { customData: { infoSections: [WRITTEN, APPROVED] } },
      expectedVersion: VERSION
    });
  });

  it('writes nothing when the question is at another version than the drafts were read at', async () => {
    const { writer, updateQuestionLocale } = writerOf({ infoSections: { fi: [DRAFT] } });
    const expectedVersion = '2026-01-01T00:00:00.123455+00:00';
    await expect(resolveAiDrafts(writer, { ...target, expectedVersion, decision: 'approve' })).resolves.toBe('changed');
    expect(updateQuestionLocale).not.toHaveBeenCalled();
  });

  it('answers changed when the question changes before the save', async () => {
    const { writer } = writerOf({ infoSections: { fi: [DRAFT] } }, 'changed');
    await expect(resolveAiDrafts(writer, { ...target, decision: 'approve' })).resolves.toBe('changed');
  });

  it('writes nothing when the question holds no such draft', async () => {
    const { writer, updateQuestionLocale } = writerOf({ infoSections: { fi: [WRITTEN, APPROVED] } });
    await expect(resolveAiDrafts(writer, { ...target, decision: 'approve' })).resolves.toBe('changed');
    await expect(resolveAiDrafts(writer, { ...target, locale: '__proto__', decision: 'approve' })).resolves.toBe(
      'changed'
    );
    await expect(resolveAiDrafts(writer, { ...target, questionId: 'other', decision: 'discard' })).resolves.toBe(
      'changed'
    );
    expect(updateQuestionLocale).not.toHaveBeenCalled();
  });

  it('answers failed when the save fails', async () => {
    const { writer } = writerOf({ infoSections: { fi: [DRAFT] } }, 'failure');
    await expect(resolveAiDrafts(writer, { ...target, decision: 'approve' })).resolves.toBe('failed');
  });
});

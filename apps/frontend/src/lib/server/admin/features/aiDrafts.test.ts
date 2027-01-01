import { describe, expect, it, vi } from 'vitest';
import { readAiDrafts } from './aiDrafts';
import type { AiDraftReader } from './aiDrafts';

const AI = { model: 'm', generatedAt: '2026-01-01T00:00:00.000Z', approved: false };
const VERSION = '2026-01-01T00:00:00.123456+00:00';
const NAME = { en: 'Question one', fi: 'Kysymys yksi' };

/** A reader over one question with the given drafts and choices. */
function readerOf(drafts: object, choices: Array<object> | null = null) {
  const getQuestion = vi.fn(async () => ({ type: 'success', question: { choices } }));
  const reader = {
    listQuestionAiDrafts: async () => ({
      type: 'success',
      questions: [{ questionId: 'q1', name: NAME, version: VERSION, drafts }]
    }),
    getQuestion
  } as unknown as AiDraftReader;
  return { reader, getQuestion };
}

describe('readAiDrafts', () => {
  it('lists one group for each kind and locale, with the version a decision names', async () => {
    const { reader, getQuestion } = readerOf({
      infoSections: { fi: [{ title: 'Draft', content: '<b>bold</b>', ai: AI }], sv: [] },
      arguments: { fi: [{ type: 'likertPros', arguments: [{ id: '1', content: 'For' }], ai: AI }] },
      terms: { en: [{ triggers: ['x'], content: 'A term', ai: AI }] }
    });
    const common = { questionId: 'q1', version: VERSION, name: NAME, generatedAt: AI.generatedAt, model: 'm' };
    await expect(readAiDrafts(reader)).resolves.toEqual([
      { ...common, locale: 'fi', kind: 'arguments', items: [{ argumentType: 'likertPros', lines: ['For'] }] },
      { ...common, locale: 'fi', kind: 'infoSections', items: [{ heading: 'Draft', lines: ['<b>bold</b>'] }] },
      { ...common, locale: 'en', kind: 'terms', items: [{ heading: 'x', lines: ['A term'] }] }
    ]);
    await expect(readAiDrafts(reader, ['terms'])).resolves.toHaveLength(1);
    expect(getQuestion).not.toHaveBeenCalled();
  });

  it("names the choice a group of arguments is about by the question's stored label, else by its id", async () => {
    const drafts = {
      arguments: {
        fi: [
          { type: 'categoricalPros', choiceId: 'c1', arguments: [{ id: '1', content: 'For' }], ai: AI },
          { type: 'categoricalPros', choiceId: 'gone', arguments: [], ai: AI }
        ]
      }
    };
    const { reader, getQuestion } = readerOf(drafts, [{ id: 'c1', label: { fi: 'Kyllä', en: 'Yes' } }]);
    const groups = await readAiDrafts(reader);
    expect(groups?.[0].items).toEqual([
      { argumentType: 'categoricalPros', option: { fi: 'Kyllä', en: 'Yes' }, lines: ['For'] },
      { argumentType: 'categoricalPros', option: 'gone', lines: [] }
    ]);
    expect(getQuestion).toHaveBeenCalledExactlyOnceWith('q1');

    getQuestion.mockResolvedValue({ type: 'failure' } as never);
    expect((await readAiDrafts(reader))?.[0].items[0]).toMatchObject({ option: 'c1' });
    await readAiDrafts(reader, ['terms']);
    expect(getQuestion).toHaveBeenCalledTimes(2);
  });

  it('shows a text of any type, as the Voter App prints it, an unknown type as stored, and no time or model that cannot be read', async () => {
    const ai = { generatedAt: 'just now', model: '', approved: false };
    const { reader } = readerOf({
      infoSections: { fi: [{ title: 'T', content: ['Hidden text'], ai }] },
      arguments: { fi: [{ type: 'other', arguments: [{ id: '1', content: 42 }], ai }] }
    });
    const groups = await readAiDrafts(reader);
    expect(groups?.map(({ items }) => items)).toEqual([
      [{ heading: 'other', lines: ['42'] }],
      [{ heading: 'T', lines: ['Hidden text'] }]
    ]);
    expect(groups?.every((group) => !('generatedAt' in group) && !('model' in group))).toBe(true);
  });

  it('answers undefined when the drafts cannot be read', async () => {
    const reader = { listQuestionAiDrafts: async () => ({ type: 'failure' }) } as unknown as AiDraftReader;
    await expect(readAiDrafts(reader)).resolves.toBeUndefined();
  });
});

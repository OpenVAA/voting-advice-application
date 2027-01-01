import { describe, expect, it } from 'vitest';
import { dynamicSettings } from './dynamicSettings';
import { resolveVoterTools } from './voterTools';
import type { DynamicSettings } from './dynamicSettings.type';
import type { VoterTools } from './voterTools';

const ALL: VoterTools = {
  bookmarks: true,
  comparison: true,
  editInResults: true,
  previewWhileEditing: true,
  editInEntityDetails: true,
  editInComparison: true,
  pinning: true
};

type Changes = {
  [TKey in 'answerEditing' | 'bookmarks' | 'questions']?: Partial<DynamicSettings[TKey]>;
};

function resolve({ answerEditing, bookmarks, questions }: Changes = {}): VoterTools {
  return resolveVoterTools({
    answerEditing: { ...dynamicSettings.answerEditing, ...answerEditing },
    bookmarks: { ...dynamicSettings.bookmarks, ...bookmarks },
    questions: { ...dynamicSettings.questions, ...questions }
  });
}

describe('resolveVoterTools', () => {
  it('has every tool on with the shipped settings', () => {
    expect(resolve()).toEqual(ALL);
  });

  it.each<[string, Changes, Array<keyof VoterTools>]>([
    ['bookmarks.enabled', { bookmarks: { enabled: false } }, ['bookmarks', 'comparison', 'editInComparison']],
    ['bookmarks.comparison', { bookmarks: { comparison: false } }, ['comparison', 'editInComparison']],
    ['answerEditing.inResults', { answerEditing: { inResults: false } }, ['editInResults', 'previewWhileEditing']],
    ['answerEditing.showResultsPreview', { answerEditing: { showResultsPreview: false } }, ['previewWhileEditing']],
    ['answerEditing.inEntityDetails', { answerEditing: { inEntityDetails: false } }, ['editInEntityDetails']],
    ['answerEditing.inComparison', { answerEditing: { inComparison: false } }, ['editInComparison']],
    ['questions.allowPinning', { questions: { allowPinning: false } }, ['pinning']]
  ])('turns off with %s that tool and those that need it', (_, changes, off) => {
    expect(resolve(changes)).toEqual({ ...ALL, ...Object.fromEntries(off.map((tool) => [tool, false])) });
  });
});

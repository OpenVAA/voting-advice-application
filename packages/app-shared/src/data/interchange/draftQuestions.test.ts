import { describe, expect, it } from 'vitest';
import { draftQuestionIds } from './draftQuestions';

describe('draftQuestionIds', () => {
  it('names the questions that are drafts themselves or through their category', () => {
    const categories = [
      { external_id: 'open', draft: false },
      { external_id: 'closed', draft: true }
    ];
    const questions = [
      { external_id: 'q1', category: 'open', draft: false },
      { external_id: 'q2', category: 'open', draft: true },
      { external_id: 'q3', category: 'closed', draft: false },
      { external_id: 'q4', category: 'open' }
    ];
    expect([...draftQuestionIds(categories, questions)]).toEqual(['q2', 'q3']);
  });
});

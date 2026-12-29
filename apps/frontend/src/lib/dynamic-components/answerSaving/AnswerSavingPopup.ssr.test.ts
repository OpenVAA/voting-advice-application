// @vitest-environment node

/**
 * `AnswerSavingPopup` rendered on the server, where the voter context has no questions yet and no stored choice: the popup is left out, so a voter who has chosen never sees it flash.
 */

import { render } from 'svelte/server';
import { expect, it, vi } from 'vitest';

vi.mock('$app/state', () => ({ page: { route: { id: '/(voters)/(located)/questions/[questionId]' } } }));
vi.mock('#lib/contexts/voter/index.ts', () => ({
  getVoterContext: () => ({
    t: (key: string) => key,
    track: () => undefined,
    opinionQuestions: [],
    appSettings: { answerSaving: { prompt: 'popup' } },
    answerSaving: { choice: undefined, savesToDevice: false, expiry: { type: 'never' } },
    popupQueue: { current: undefined }
  })
}));

const { default: AnswerSavingPopup } = await import('./AnswerSavingPopup.svelte');

it('renders no popup, only its empty status region', () => {
  const { body } = render(AnswerSavingPopup);
  expect(body).toContain('role="status"');
  expect(body).not.toContain('data-testid="voter-answer-saving-popup"');
});

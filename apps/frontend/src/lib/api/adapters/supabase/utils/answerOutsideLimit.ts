import { z } from 'zod';
import { jsonOf } from './jsonOf';
import { parseRpcAnswer } from './rpcAnswer';
import type { Id } from '@openvaa/core';

/** What the adapter reads of the detail of an `answerOutsideLimit` refusal, which names the limit too. */
const AnswerOutsideLimitDetailSchema = z.object({ questionId: z.guid() });

/**
 * The question whose answer an `answerOutsideLimit` refusal is about.
 * @param error - The refusal.
 * @returns The question's id, read from the refusal's detail.
 * @throws Error when the detail does not name a question.
 */
export function questionOutsideLimitOf(error: { details?: string | null }): Id {
  return parseRpcAnswer(AnswerOutsideLimitDetailSchema, jsonOf(error.details), 'validate_answers_jsonb').questionId;
}

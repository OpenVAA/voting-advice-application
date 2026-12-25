/** The name an image that answers a question is posted under in the editor of an entity. */
export function answerImageName(questionId: string): string {
  return `${ANSWER_IMAGE_PREFIX}${questionId}`;
}

export const ANSWER_IMAGE_PREFIX = 'answer.';

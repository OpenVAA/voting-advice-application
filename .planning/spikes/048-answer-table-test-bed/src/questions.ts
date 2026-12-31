import { isBooleanQuestion, isMultipleChoiceCategoricalQuestion, isNumberQuestion, isPreferenceOrderQuestion, isSingleChoiceQuestion } from '@openvaa/data';
import { t } from './stubs/t';
import type { AnyEntityVariant, AnyQuestionVariant } from '@openvaa/data';

export type Choice = { id: string; label: string };

/** The choices drawn side by side on every screen, or `undefined` for any other question. */
export function rowChoices(q: AnyQuestionVariant): Array<Choice> | undefined {
  if (isBooleanQuestion(q)) return [{ id: 'no', label: t('common.answer.no') }, { id: 'yes', label: t('common.answer.yes') }];
  if (q.type === 'singleChoiceOrdinal' && q.choices.length <= 5) return q.choices as Array<Choice>;
}

/** The most common side-by-side scale, the questions that use it and their share. */
export function commonScale(questions: Array<AnyQuestionVariant>) {
  const groups: Record<string, Array<AnyQuestionVariant>> = {};
  for (const q of questions) {
    const choices = rowChoices(q);
    if (choices) (groups[choices.map((c) => c.label).join('|')] ??= []).push(q);
  }
  const best = Object.values(groups).toSorted((a, b) => b.length - a.length)[0] ?? [];
  return { choices: best.length ? rowChoices(best[0])! : [], ids: new Set(best.map((q) => q.id)), share: best.length / questions.length };
}

export const valueOf = (q: AnyQuestionVariant, answer: unknown): unknown => q.ensureValue((answer as { value?: unknown } | undefined)?.value as never) ?? undefined;

/** The ids of the picked choices, in order for a ranking. */
export function picked(q: AnyQuestionVariant, answer: unknown): Array<string> {
  const v = valueOf(q, answer);
  if (v === undefined) return [];
  if (isBooleanQuestion(q)) return [v ? 'yes' : 'no'];
  if (isNumberQuestion(q)) return [];
  return Array.isArray(v) ? v : [v as string];
}

export function answerText(q: AnyQuestionVariant, answer: unknown): string {
  const v = valueOf(q, answer);
  if (v === undefined) return '–';
  if (isNumberQuestion(q)) return String(v);
  const choices = rowChoices(q) ?? (q as unknown as { choices: Array<Choice> }).choices;
  const labels = picked(q, answer).map((id) => choices.find((c) => c.id === id)?.label ?? '');
  return isPreferenceOrderQuestion(q) ? labels.map((l, i) => `${i + 1}. ${l}`).join(', ') : labels.join(', ');
}

/** How far apart two answers are, from 0 to 1, or `undefined` if either is missing. */
export function distance(q: AnyQuestionVariant, a: unknown, b: unknown): number | undefined {
  const [x, y] = [valueOf(q, a), valueOf(q, b)];
  if (x === undefined || y === undefined) return undefined;
  if (isNumberQuestion(q)) return Math.abs((x as number) - (y as number)) / (q.max! - q.min!);
  if (q.type === 'singleChoiceOrdinal') return Math.abs(Number(x) - Number(y)) / (q.choices.length - 1);
  if (isSingleChoiceQuestion(q) || isBooleanQuestion(q)) return x === y ? 0 : 1;
  const [p, r] = [picked(q, a), picked(q, b)];
  if (isMultipleChoiceCategoricalQuestion(q)) return 1 - p.filter((id) => r.includes(id)).length / new Set([...p, ...r]).size;
  return p.reduce((s, id, i) => s + Math.abs(i - r.indexOf(id)), 0) / Math.floor((p.length * p.length) / 2);
}

/** What an entity has written of its answer. */
export const commentOf = (e: AnyEntityVariant, q: AnyQuestionVariant) => (candidateAnswer(e, q) as { info?: string } | undefined)?.info?.trim() || undefined;
export const candidateAnswer = (e: AnyEntityVariant, q: AnyQuestionVariant) => e.getAnswer(q as never);

/** How a comparison shows a question: in a column for each candidate, or with their pictures on the scale, the list or the number line of the voter's own input. */
export type Display = 'columns' | 'scale' | 'list' | 'number';
export function displayOf(q: AnyQuestionVariant, layout: string): Display {
  if (layout === 'columns' || isPreferenceOrderQuestion(q)) return 'columns';
  if (isNumberQuestion(q)) return 'number';
  return rowChoices(q) ? 'scale' : 'list';
}

import { MatchingAlgorithm, MISSING_VALUE_METHOD } from '@openvaa/matching';
import { DISTANCE_METRIC } from '@openvaa/matching';
import type { AnyQuestionVariant } from '@openvaa/data';

export type Order = 'app' | 'differ' | 'distance' | 'weight';
type Answers = { answers: Record<string, any> };

const algorithm = new MatchingAlgorithm({
  distanceMetric: DISTANCE_METRIC.Manhattan,
  missingValueOptions: { method: MISSING_VALUE_METHOD.Neutral }
});
const has = (q: AnyQuestionVariant, { answers }: Answers) => q.ensureAnswer(answers[q.id] ?? undefined) != null;

/** The app's `orderQuestions`, but over all the questions and not within each category. */
export function orderAll(questions: Array<AnyQuestionVariant>, order: Order, entities: Array<Answers>, voter: Answers, weightOf: (id: string) => number): Array<AnyQuestionVariant> {
  const distances = (q: AnyQuestionVariant, reference: Answers, others: Array<Answers>) => {
    const targets = others.filter((other) => has(q, other));
    if (!q.isMatchable || !targets.length || !has(q, reference)) return [];
    return algorithm.match({ questions: [q], reference, targets } as never).map(({ distance }) => distance);
  };
  const mean = (values: Array<number>) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : -1);
  const rate = (q: AnyQuestionVariant) =>
    order === 'differ' ? mean(entities.flatMap((e, i) => distances(q, e, entities.slice(i + 1))))
    : order === 'distance' ? mean(distances(q, voter, entities))
    : order === 'weight' ? weightOf(q.id)
    : 0;
  const rates = new Map(questions.map((q) => [q, rate(q)]));
  return questions.toSorted((a, b) => rates.get(b)! - rates.get(a)!);
}

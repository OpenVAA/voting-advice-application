import { DISTANCE_METRIC, MatchingAlgorithm, MISSING_VALUE_METHOD, OrdinalQuestion } from '../src';
import type { AnswerDict, HasAnswers, MatchableQuestion } from '@openvaa/core';
import type { MatchableQuestionGroup, MatchingOptions } from '../src';

/**
 * Simple example.
 * Run from `packages/matching` with `tsx examples/example.ts`
 */
function main(
  numCandidates = 5,
  numQuestions = 5,
  likertScale = 5,
  voterAnswer = 2,
  numMissing = 1,
  randomCandAnswer = false,
  subGroup = 0
): void {
  // Create dummy questions
  const questions = Array.from({ length: numQuestions }, (_, i) =>
    OrdinalQuestion.fromLikert({ id: `q${i}`, scale: likertScale })
  );

  // Create answer subgroup
  const matchingOptions: MatchingOptions<MatchableQuestionGroup & { label: string }> = {};
  if (subGroup > 0) {
    if (subGroup > numQuestions) throw new Error("subGroup can't be larger than numQuestions!");
    matchingOptions.questionGroups = [
      {
        label: `Questions 1 to ${subGroup}`,
        questions: questions.slice(0, subGroup)
      }
    ];
  }

  // Create dummy candidates with dummy answers
  const candidates = Array.from({ length: numCandidates }, (_, i) => {
    const value = randomCandAnswer ? () => Math.floor(Math.random() * likertScale) + 1 : (i % likertScale) + 1;
    const answers = createAnswers(questions, value, numMissing);
    const shown = Object.values(answers).map((answer) => answer?.value ?? '-');
    return new Candidate(`Candidate ${i} - Answers ${shown.join(', ')}`, answers);
  });

  // Create a Candidate to represent the voter
  const voter = new Candidate('Voter', createAnswers(questions, voterAnswer));

  // Manhattan matching algorithm
  const manhattan = new MatchingAlgorithm({
    distanceMetric: DISTANCE_METRIC.Manhattan,
    missingValueOptions: {
      method: MISSING_VALUE_METHOD.RelativeMaximum
    }
  });

  // Directional matching algorithm
  const directional = new MatchingAlgorithm({
    distanceMetric: DISTANCE_METRIC.Directional,
    missingValueOptions: {
      method: MISSING_VALUE_METHOD.RelativeMaximum
    }
  });

  // Get matches for both methods
  const args = { questions, reference: voter, targets: candidates, options: matchingOptions };
  const manhattanMatches = manhattan.match(args);
  const directionalMatches = directional.match(args);

  // Generate output string
  let output = `Questions: ${numQuestions} • Likert scale ${likertScale}\n`;
  output += `The voter answers ${voterAnswer} to all\n`;
  // Both lists are sorted by match, so the directional match is looked up by its target
  for (const manhattanMatch of manhattanMatches) {
    const directionalMatch = directionalMatches.find((match) => match.target === manhattanMatch.target);
    output += `${manhattanMatch.target} • Matches: Manhattan ${manhattanMatch} • Directional ${directionalMatch}\n`;
    if (subGroup > 0)
      output += `  Submatches ${manhattanMatch.subMatches?.[0]?.questionGroup?.label}: Manhattan ${manhattanMatch.subMatches?.[0]} • Directional ${directionalMatch?.subMatches?.[0]}\n`;
  }

  console.info(output);
}

/**
 * Create dummy answers to Likert questions made with `OrdinalQuestion.fromLikert`.
 *
 * @param questions - Question list
 * @param answerValue - The same Likert value (1-based) for all or a function to generate one
 * @param missing - Number of missing answers
 * @returns Answer dict whose values are the questions' choice ids
 */
function createAnswers(
  questions: Array<MatchableQuestion>,
  answerValue: number | ((index: number) => number),
  missing = 0
): AnswerDict {
  const answers = {} as AnswerDict;
  for (let i = 0; i < questions.length; i++) {
    answers[questions[i].id] = {
      value: i < missing ? undefined : `choice_${typeof answerValue === 'number' ? answerValue : answerValue(i)}`
    };
  }
  return answers;
}

/**
 * A dummy candidate object for matching.
 */
class Candidate implements HasAnswers {
  constructor(
    public readonly name: string,
    public answers: AnswerDict
  ) {}

  toString(): string {
    return this.name;
  }
}

main();
// main(4, 4, 4, 2, 1);
main(4, 4, 4, 2, 0, true, 2);

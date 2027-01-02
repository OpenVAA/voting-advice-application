/**
 * The state of the question view: which question is shown, the voter's work on it, and the acts that change it. The parts of the question screen read and call this, and hold no state of their own.
 */

import { isBooleanQuestion, isSingleChoiceQuestion } from '@openvaa/data';
import { untrack } from 'svelte';
import { inputEpoch } from '#lib/components/questions/index.ts';
import { currentMatch } from '#lib/utils/matches.ts';
import { DELAY } from '#lib/utils/timing.ts';
import type { AnyQuestionVariant } from '@openvaa/data';
import type { InputEpoch } from '#lib/components/questions/index.ts';
import type { VoterContext } from '#lib/contexts/voter/index.ts';
import type { Resolution, Step, Steps } from './controller';
import type { Intent } from './views';

/** What the question state reads of the voter context. */
export type QuestionContext = Pick<
  VoterContext,
  | 'answers'
  | 'autoAdvance'
  | 'dataRoot'
  | 'firstQuestionId'
  | 'matches'
  | 'opinionQuestionCategories'
  | 'questionWeights'
  | 'selectedQuestionBlocks'
  | 'selectedQuestionCategoryIds'
  | 'track'
>;

/** What the question state reads of the flow that owns it. */
type QuestionFlow = {
  readonly resolution: Resolution;
  readonly steps: Steps;
  go(intent: Intent, options?: { reset?: boolean }): unknown;
};

export class QuestionState {
  #ctx: QuestionContext;
  #flow: QuestionFlow;

  /** Whether the inputs wait for the next question after a confirmed answer. */
  waiting = $state(false);
  /** Mounts the input anew when the stored answer changes to a value the input did not give. Watches while the input is drawn. */
  #inputKey: InputEpoch | undefined;
  /** The question whose input reports a selection that cannot be stored. Kept by question, so that the inputs of two questions, one leaving and one arriving, do not write over each other. */
  #invalidFor = $state<string>();
  /** The entity whose details the preview drawer shows. */
  #previewEntity = $state.raw<MaybeWrappedEntityVariant>();

  constructor(ctx: QuestionContext, flow: QuestionFlow) {
    this.#ctx = ctx;
    this.#flow = flow;
  }

  /** Watch the stored answer for changes the input did not give. To be called at the init of the component that draws the input, whose lifetime the watch shares. */
  watchInput(): void {
    this.#inputKey = inputEpoch(
      () => this.question?.id,
      () => this.answer?.value
    );
  }

  // Derived in two steps, so that a reader of the question is told only when the question changes, not whenever the facts behind the shown view do.
  #questionId = $derived.by(() => {
    const shown = this.#flow.resolution;
    return shown.view === 'question' && !shown.pending && !shown.forwarded ? shown.questionId : undefined;
  });
  #question = $derived.by<AnyQuestionVariant | undefined>(() => {
    const id = this.#questionId;
    return id ? this.#ctx.dataRoot.getQuestion(id) : undefined;
  });

  /** The shown question; `undefined` while another view is shown, or while the controller leads on to a question from another address. */
  get question(): AnyQuestionVariant | undefined {
    return this.#question;
  }

  /** The place of the question among those the voter is asked. */
  get block() {
    const question = this.question;
    return question ? this.#ctx.selectedQuestionBlocks.getByQuestion(question) : undefined;
  }

  /** The stored answer to the shown question. */
  get answer() {
    const question = this.question;
    return question ? this.#ctx.answers.answers[question.id] : undefined;
  }

  /** Changes when the input must be mounted anew. */
  get inputEpoch(): number {
    return this.#inputKey?.current ?? 0;
  }

  /** Whether the input's present selection can be stored. Only multiple choice and ranking inputs ever report `false`. */
  get inputValid(): boolean {
    return this.#invalidFor === undefined || this.#invalidFor !== this.question?.id;
  }
  set inputValid(valid: boolean) {
    // Untracked, so that the effect that reports the validity does not run anew for what is read here.
    untrack(() => {
      const id = this.question?.id;
      if (!id) return;
      if (!valid) this.#invalidFor = id;
      else if (this.#invalidFor === id) this.#invalidFor = undefined;
    });
  }

  /** Whether the question has a stored answer that stands. */
  get answered(): boolean {
    return this.answer?.value != null && this.inputValid;
  }

  /** Store an answer, or remove the stored one when the selection is empty or cannot be stored. */
  setAnswer = (value: unknown): void => {
    const question = this.question;
    if (!question) return;
    const { answers } = this.#ctx;
    // Zero selections are no answer, and an out-of-range selection is in progress: neither may reach matching. Only an answer that exists is deleted.
    if (Array.isArray(value) && (!value.length || !this.inputValid)) {
      if (answers.answers[question.id] != null) {
        this.#inputKey?.sending(undefined);
        answers.deleteAnswer(question.id);
      }
      return;
    }
    this.#inputKey?.sending(value);
    answers.setAnswer(question.id, value);
  };

  /**
   * The voter confirmed an answer by a pointer selection, Enter or Space: move on after a moment when the app advances by itself. Only single-choice and boolean inputs advance; a slider or a multiple choice would jump at each key step or toggle.
   */
  confirm = (): void => {
    const question = this.question;
    if (!question || !this.#ctx.autoAdvance) return;
    if (!isSingleChoiceQuestion(question) && !isBooleanQuestion(question)) return;
    if (this.answer?.value == null) return;
    this.waiting = true;
    setTimeout(() => this.take(this.#flow.steps.next), DELAY.md);
  };

  /** Remove the answer and the importance given to the question. */
  deleteAnswer = (): void => {
    const question = this.question;
    if (!question) return;
    this.#ctx.answers.deleteAnswer(question.id);
    this.#ctx.questionWeights.resetWeight(question.id);
  };

  /** Take a step the controller offers, if there is one. A step to another question keeps the scroll position. */
  take = (step: Step | undefined): void => {
    if (!step) return;
    this.#flow.go(step.intent, { reset: step.intent.view !== 'question' });
    this.waiting = false;
  };

  next = (): void => this.#tracked('question_next', this.#flow.steps.next);
  skip = (): void => this.#tracked('question_skip', this.#flow.steps.next);
  previous = (): void => this.#tracked('question_previous', this.#flow.steps.previous);

  #tracked(event: 'question_next' | 'question_skip' | 'question_previous', step: Step | undefined): void {
    this.#ctx.track(event, { questionIndex: this.block?.index });
    this.take(step);
  }

  /** Answer from this question on, with every category chosen. */
  startFromHere = (): void => {
    const question = this.question;
    if (!question) return;
    this.#ctx.selectedQuestionCategoryIds = this.#ctx.opinionQuestionCategories.map((c) => c.id);
    this.#ctx.firstQuestionId = question.id;
    this.#ctx.track('question_startFrom', { questionId: question.id });
  };

  /** The entity of the preview drawer with its present score, which changes when the voter edits their answers in the drawer; `undefined` while the drawer is closed. */
  get previewEntity(): MaybeWrappedEntityVariant | undefined {
    return this.#previewEntity && currentMatch(this.#ctx.matches, this.#previewEntity);
  }

  openPreview = (entity: MaybeWrappedEntityVariant): void => {
    this.#previewEntity = entity;
  };

  closePreview = (): void => {
    this.#previewEntity = undefined;
  };
}

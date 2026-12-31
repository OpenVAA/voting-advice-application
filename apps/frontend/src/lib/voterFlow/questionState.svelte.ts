/**
 * The state of the question view: which question is shown, the voter's work on it, and the acts that change it. The parts of the question screen read and call this, and hold no state of their own.
 */

import { isBooleanQuestion, isSingleChoiceQuestion } from '@openvaa/data';
import { inputEpoch } from '#lib/components/questions/index.ts';
import { currentMatch } from '#lib/utils/matches.ts';
import { DELAY } from '#lib/utils/timing.ts';
import type { AnyQuestionVariant } from '@openvaa/data';
import type { InputEpoch } from '#lib/components/questions/index.ts';
import type { VoterContext } from '../contexts/voter';
import type { Step } from './controller';
import type { VoterFlow } from './voterFlow.svelte';

export class QuestionState {
  #ctx: VoterContext;
  #flow: VoterFlow;

  /** Whether the inputs wait for the next question after a confirmed answer. */
  disabled = $state(false);
  /** Mounts the input anew when the stored answer changes to a value the input did not give. */
  #inputKey: InputEpoch;
  /** The validity the input last reported, and for which question. */
  #validity = $state.raw<{ id: string; valid: boolean }>();
  /** The entity whose details the preview drawer shows. */
  #previewEntity = $state.raw<MaybeWrappedEntityVariant>();

  constructor(ctx: VoterContext, flow: VoterFlow) {
    this.#ctx = ctx;
    this.#flow = flow;
    this.#inputKey = inputEpoch(
      () => this.question?.id,
      () => this.answer?.value
    );
  }

  get inputEpoch(): number {
    return this.#inputKey.current;
  }

  // Derived, so that a reader of the question is told only when the question changes, not whenever the facts behind the shown view do.
  #question = $derived.by<AnyQuestionVariant | undefined>(() => {
    const r = this.#flow.resolution;
    const id = r?.view === 'question' ? r.intent.questionId : undefined;
    return id ? this.#ctx.dataRoot.getQuestion(id) : undefined;
  });

  /** The shown question; `undefined` while another view is shown. */
  get question(): AnyQuestionVariant | undefined {
    return this.#question;
  }

  /** The place of the question among those the voter is asked. */
  get block() {
    const question = this.question;
    return question ? this.#ctx.selectedQuestionBlocks.getByQuestion(question) : undefined;
  }

  get answer() {
    const question = this.question;
    return question ? this.#ctx.answers.answers[question.id] : undefined;
  }

  /** Whether the input's present selection can be stored. Only multiple choice and ranking inputs ever report `false`. */
  get inputValid(): boolean {
    const v = this.#validity;
    return v && v.id === this.question?.id ? v.valid : true;
  }
  set inputValid(valid: boolean) {
    const id = this.question?.id;
    if (id) this.#validity = { id, valid };
  }

  /** Whether the question has a stored answer that stands. */
  get answered(): boolean {
    return this.answer?.value != null && this.inputValid;
  }

  /** Store an answer, or remove it when the selection is empty or cannot be stored. */
  setAnswer = (value: unknown): void => {
    const question = this.question;
    if (!question) return;
    const { answers } = this.#ctx;
    // Zero selections are no answer, and an out-of-range selection is in progress: neither is stored, and a stored answer is deleted.
    if (Array.isArray(value) && (!value.length || !this.inputValid)) {
      if (answers.answers[question.id] != null) {
        this.#inputKey.sending(undefined);
        answers.deleteAnswer(question.id);
      }
      return;
    }
    this.#inputKey.sending(value);
    answers.setAnswer(question.id, value);
  };

  /** The voter confirmed a single choice or boolean answer: move on after a moment when the app advances by itself. */
  confirm = (): void => {
    const question = this.question;
    if (!question || !this.#ctx.autoAdvance) return;
    if (!isSingleChoiceQuestion(question) && !isBooleanQuestion(question)) return;
    if (this.answer?.value == null) return;
    this.disabled = true;
    setTimeout(() => this.take(), DELAY.md);
  };

  /** Remove the answer and the importance given to the question. */
  deleteAnswer = (): void => {
    const question = this.question;
    if (!question) return;
    this.#ctx.answers.deleteAnswer(question.id);
    this.#ctx.questionWeights.resetWeight(question.id);
  };

  /** Take a step the controller offers; the next one by default. A step to another question keeps the scroll position. */
  take = (step: Step | undefined = this.#flow.steps.next): void => {
    if (!step) return;
    this.#flow.go(step.intent, undefined, { reset: step.intent.view !== 'question' });
    this.disabled = false;
  };

  next = (): void => this.#tracked('question_next', this.#flow.steps.next);
  skip = (): void => this.#tracked('question_skip', this.#flow.steps.next);
  previous = (): void => this.#tracked('question_previous', this.#flow.steps.previous);

  #tracked(event: 'question_next' | 'question_skip' | 'question_previous', step: Step | undefined): void {
    this.#ctx.track(event, { questionIndex: this.block?.index });
    this.take(step);
  }

  /** The entity of the preview drawer with its present score; `undefined` while the drawer is closed. */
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

import type { QuestionWeightOption } from '@openvaa/app-shared';
import type { Answer, AnyQuestionVariant } from '@openvaa/data';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { AnswerComparison } from '#lib/components/questions/index.ts';

export type OpinionQuestionProps = Omit<SvelteHTMLElements['li'], 'children'> & {
  /**
   * The opinion question.
   */
  question: AnyQuestionVariant;
  /**
   * The user's own answer. @default undefined
   */
  answer?: Answer | null;
  /**
   * The answers of others to show with the user's. The open answer of a single one is shown, and those of several behind a button. The answers of several are hidden while the question is open. @default []
   */
  compare?: Array<AnswerComparison>;
  /**
   * `'default'` shows the answers until the user opens the question to edit theirs. `'compact'` is always open for editing and has small buttons. @default 'default'
   */
  variant?: 'default' | 'compact';
  /**
   * Whether the user has answers of their own here. Without them nothing says that they have not answered. @default true
   */
  hasOwnAnswers?: boolean;
  /**
   * Whether the user can answer the question here. @default false
   */
  editable?: boolean;
  /**
   * Whether the user can pin the question. @default false
   */
  pinnable?: boolean;
  /**
   * Whether the question is pinned. @default false
   */
  pinned?: boolean;
  /**
   * The weights the user can give the question, none of which is offered when empty. @default []
   */
  weightOptions?: ReadonlyArray<QuestionWeightOption>;
  /**
   * The question's weight. @default 1
   */
  weight?: number;
  /**
   * Whether the question is open for editing in the default variant. @default false
   */
  open?: boolean;
  /**
   * Whether the question has the tag of its category. @default false
   */
  showCategory?: boolean;
  /**
   * The heading level of the question's text: one below that of the heading it stands under. @default 'h4'
   */
  headingLevel?: 'h3' | 'h4';
  /**
   * Whether the choices of a side-by-side scale are named. An open question of the default variant always has the names. @default true
   */
  showNames?: boolean;
  /**
   * The choice names to show once below this question for all the questions that follow and use the same scale. They stick to the top of the scrolled view, at the CSS variable `--table-top`. @default undefined
   */
  sharedNames?: ReadonlyArray<string>;
  /**
   * Called when the user gives an answer the question accepts.
   */
  onAnswer?: (value: unknown) => void;
  /**
   * Called when the user removes their answer, or changes it to one that is not complete.
   */
  onDelete?: () => void;
  /**
   * Called when the user picks a weight, and with the default one when they delete their answer.
   */
  onWeight?: (weight: number) => void;
  /**
   * Called when the user pins or unpins the question.
   */
  onPin?: () => void;
  /**
   * Called when the user opens the question.
   */
  onOpen?: () => void;
  /**
   * Called when the user is done with editing.
   */
  onDone?: () => void;
};

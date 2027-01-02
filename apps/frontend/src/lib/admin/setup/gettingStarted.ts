import { SETUP_STEPS } from './projectSetup';
import type { SetupOptions, SetupStep } from './projectSetup';
import type { RegistrationOffer } from './registration';

/**
 * The steps from an empty project to an open one, in the order they are taken. The first three are the setup's, answered on the list itself while the project has no content of its own. Who answers the questions is answered there at any time. The others are done on the Admin App's pages, and the list follows what the project holds.
 */
export const GETTING_STARTED_STEPS = [
  ...SETUP_STEPS,
  'registration',
  'constituencyList',
  'questions',
  'contestants',
  'answers',
  'look',
  'try',
  'open'
] as const;

/** One of {@link GETTING_STARTED_STEPS}. */
export type GettingStartedStep = (typeof GETTING_STARTED_STEPS)[number];

/** The steps whose end only the reader can judge, and who therefore marks them as completed by hand. */
export const HAND_MARKED_STEPS = ['look', 'try'] as const satisfies ReadonlyArray<GettingStartedStep>;

/** One of {@link HAND_MARKED_STEPS}. */
export type HandMarkedStep = (typeof HAND_MARKED_STEPS)[number];

/** The steps answered on the list that are marked when they are saved, because what they store does not tell that they were answered: a project that offers every language stores no list, and every project's settings say who uses the Contestant App. */
export const SAVE_MARKED_STEPS = ['languages', 'registration'] as const satisfies ReadonlyArray<GettingStartedStep>;

/** A step whose mark is stored: one marked by hand, or one marked when it is saved. */
export type MarkedStep = HandMarkedStep | (typeof SAVE_MARKED_STEPS)[number];

/** What the answers given on the list are read against: those of the setup, and the ways of registering this deployment has. */
export type GettingStartedOptions = SetupOptions & Pick<RegistrationOffer, 'modes'>;

/** What the project holds, as far as the steps are told from it. */
export type StepFacts = Record<Exclude<GettingStartedStep, HandMarkedStep>, boolean> & {
  /** Whether the whole area is one constituency, so that there are none to add. */
  singleArea: boolean;
};

/** One step of the list. */
export type StepState = {
  step: GettingStartedStep;
  done: boolean;
};

/**
 * The steps of a project and where each stands. A project whose whole area is one constituency has no step for adding constituencies.
 * @param facts - What the project holds.
 * @param marked - The names of the steps marked as done. Only the marks made by hand are read from it.
 */
export function gettingStartedSteps(facts: StepFacts, marked: ReadonlyArray<string>): Array<StepState> {
  return GETTING_STARTED_STEPS.filter((step) => step !== 'constituencyList' || !facts.singleArea).map((step) => ({
    step,
    done: isHandMarked(step) ? marked.includes(step) : facts[step]
  }));
}

/**
 * The setup step that has to be saved before another can be answered, if any: the first earlier one that was never saved or whose answers on the page are not.
 * @param step - The step to answer.
 * @param settled - Which setup steps are saved as they are on the page.
 */
export function stepBefore(step: SetupStep, settled: Record<SetupStep, boolean>): SetupStep | undefined {
  return SETUP_STEPS.slice(0, SETUP_STEPS.indexOf(step)).find((earlier) => !settled[earlier]);
}

/** Whether a step is one of the setup's. */
export function isSetupStep(step: GettingStartedStep): step is SetupStep {
  return (SETUP_STEPS as ReadonlyArray<string>).includes(step);
}

/** Whether a step is marked as completed by hand. */
export function isHandMarked(step: GettingStartedStep): step is HandMarkedStep {
  return (HAND_MARKED_STEPS as ReadonlyArray<string>).includes(step);
}

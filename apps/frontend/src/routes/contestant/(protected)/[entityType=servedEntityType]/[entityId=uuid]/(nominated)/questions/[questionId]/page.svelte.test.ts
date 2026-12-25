/**
 * The page of one opinion question of the Contestant App, mounted for real against a fake contestant context, with the real `MainContent`, `Button`, `Input` and `AutosaveStatus` below it. The question's heading is a stub, and so is its answer input: the page hands it the question and its `onChange`, through which a case chooses an answer, and it puts the radio buttons a case asks for into the page, in the element the page wraps it in.
 *
 * What this file holds:
 *
 * 1. **The label of the main button.** "Continue" while it leads onward — another question is unanswered, or this is the last unanswered one — and "Return" when this is an answered question with none left.
 * 2. **Where the main button leads.** Nothing is saved by it. It reads the entity's data again through the entity layout's refresh, disabled meanwhile so a second press does nothing, and leads where the data read says, or nowhere when the page was torn down, the route moved to another question or another navigation began meanwhile; Cancel is disabled while it reads. The first unanswered question while one remains; the profile, or the entity's home, once this question has answered the last unanswered one, also after its answer was stored; the questions list after an edit with none left, when it is the page's only way back.
 * 3. **A chosen answer is stored at once,** through the autosave, with a status line; a multiple-choice selection outside its limits is not stored, the page asks before it is left and Cancel drops it. A stored write sends `contestantAnswer_saved` from the question; a write not stored sends nothing.
 * 4. **Answers locked.** No main button and no Cancel, and a Return button to the list.
 * 5. **A write the answers lock refuses.** The page says that answers can no longer be edited for the question, and reads its data again: when the write rejects with the answers-locked error, and when any other failed write is followed by a read of the lock alone that finds answers locked. A failed write after which the lock is read as open runs no load again, and the status line says the write failed.
 * 6. **The open answer.** It can be written while the question is unanswered; the main button stays disabled but in the Tab order, the sentence that says why is beside it and describes it, and a press of it moves focus to the answer. What is written is held by the page and stored with the answer once one is chosen, never on its own. An open answer of an answered question is stored as it is typed, for the question it was typed for even when the page has moved on.
 * 7. **Emptying a ranking.** An emptied ranking whose answer is stored deletes it at once through the autosave; the main button is then enabled, reads "Return" and leads to the questions list without asking, and the open answer is held for the next ranking, which is stored with it. With no stored answer the draft is dropped and the main button stays disabled. A ranking its bounds do not accept is not stored, the reason beside the main button says so, and a press of it moves focus into the ranking through the input's own focus.
 *
 * The fake context is the shared `fakeContestantContext`, and its task state is the real `taskStateOf` over the facts of its raw state box, behind a getter of this file's own, as the real accessor is a derived value over the store. The store's `setAnswer` writes the box's answers, as the real one writes the draft. Messages are their keys, and a route is its name, followed by the question's id where it has one.
 */

import { log } from '@openvaa/app-shared';
import { OBJECT_TYPE } from '@openvaa/data';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MIN_SAVING_MS } from '#contestant/components/autosaveStatus/minSavingTime.ts';
import { AnswersLockedError } from '#lib/api/base/answersLockedError.ts';
import { hasActiveNavigationGuard } from '#lib/components/preventNavigation/navigationGuards.ts';
import { taskStateOf } from '#lib/contestant/tasks/taskState.ts';
import { fakeContestantContext } from '#lib/contexts/contestant/contestantContext.testUtils.svelte.ts';
import type { TaskStateInput } from '#lib/contestant/tasks/taskState.ts';
import type { TaskStateOverrides } from '#lib/contexts/contestant/index.ts';

/** A question as the page reads one. */
type FakeQuestion = {
  id: string;
  text: string;
  info: string;
  objectType: string;
  category: { id: string };
  customData: object;
  choices?: Array<{ id: string; label: string }>;
  minSelections?: number | null;
  maxSelections?: number | null;
  effectiveMinSelections?: number;
  effectiveMaxSelections?: number;
};

/** Everything a case decides of what the page reads from the contestant context. */
type Box = {
  answersLocked: boolean;
  hasUnsaved: boolean;
  /** The answers of the store's current data by question id: the saved ones with the draft. */
  answers: Record<string, { value: unknown; info?: unknown }>;
  /** The saved answers by question id, without the draft. */
  savedAnswers: Record<string, { value: unknown; info?: unknown }>;
  /** The ids of the drafted answers. */
  unsavedQuestionIds: Array<string>;
  opinionQuestions: Array<FakeQuestion>;
  /** The opinion questions with no saved answer. */
  unansweredOpinionQuestions: Array<FakeQuestion>;
  /** The required info questions with no saved answer: one is enough to leave the profile incomplete. */
  unansweredRequiredInfoQuestions: Array<{ id: string }>;
};

/** A route as the page hands one to the route builder. */
type RouteArgument = string | { route: string; questionId?: string };

function question(id: string, extra: Partial<FakeQuestion> = {}): FakeQuestion {
  return {
    id,
    text: `Question ${id}`,
    info: '',
    objectType: OBJECT_TYPE.SingleChoiceOrdinalQuestion,
    category: { id: 'category' },
    customData: {},
    ...extra
  };
}

const FIRST = question('q-first');
const SECOND = question('q-second');
const QUESTIONS = [FIRST, SECOND];
const REQUIRED_INFO = { id: 'q-required-info' };

const EMPTY_BOX: Box = {
  answersLocked: false,
  hasUnsaved: false,
  answers: {},
  savedAnswers: {},
  unsavedQuestionIds: [],
  opinionQuestions: QUESTIONS,
  unansweredOpinionQuestions: [],
  unansweredRequiredInfoQuestions: []
};

/** The page state the page reads its question's id from, reactive as the real one is, so a case can show the mounted page another question as SvelteKit does. */
const routePage = $state({ params: {} as Record<string, string | undefined> });
vi.mock('$app/state', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  // A getter, so the hoisted factory does not read `routePage` before its declaration has run.
  get page() {
    return routePage;
  }
}));

const {
  getQuestion,
  setAnswer,
  resetAnswer,
  save,
  saveAnswers,
  resetUnsaved,
  goto,
  refreshAll,
  refreshEntity,
  forgetRefresh,
  readAnswersLocked,
  track
} = vi.hoisted(() => ({
  track: vi.fn(),
  readAnswersLocked: vi.fn(),
  getQuestion: vi.fn(),
  setAnswer: vi.fn(),
  resetAnswer: vi.fn(),
  save: vi.fn(),
  saveAnswers: vi.fn(),
  resetUnsaved: vi.fn(),
  goto: vi.fn(),
  refreshAll: vi.fn(),
  refreshEntity: vi.fn(),
  forgetRefresh: vi.fn()
}));

/** The settings the page reads. A case may turn the extended info on; `afterEach` turns it off again. */
const appSettings = {
  contestantApp: { questions: { hideVideo: false, hideHero: false } },
  questions: { interactiveInfo: { enabled: false } }
};

const { context, box } = fakeContestantContext(EMPTY_BOX, (held) => {
  /** The input of the entity's task state over the box's saved facts. */
  function inputOf(facts: typeof held.current): TaskStateInput {
    return {
      entityKnown: true,
      hasNomination: true,
      nominationEntryOffered: true,
      questionsReady: true,
      unansweredRequiredInfoCount: facts.unansweredRequiredInfoQuestions.length,
      requiredNameMissing: false,
      opinionCount: facts.opinionQuestions.length,
      unansweredOpinionCount: facts.unansweredOpinionQuestions.length,
      firstUnansweredOpinionId: facts.unansweredOpinionQuestions[0]?.id
    };
  }
  return {
    track,
    getRoute: {
      current: (route: RouteArgument) =>
        typeof route === 'string'
          ? `/route/${route}`
          : `/route/${route.route}${route.questionId ? `/${route.questionId}` : ''}`
    },
    appSettings,
    dataRoot: { getQuestion },
    questionBlocks: { blocks: [] },
    nominations: [{ id: 'nomination' }],
    userData: {
      get current() {
        return { entity: { answers: held.current.answers } };
      },
      get hasUnsaved() {
        return held.current.hasUnsaved;
      },
      get savedEntityData() {
        return { answers: held.current.savedAnswers };
      },
      get unsavedQuestionIds() {
        return held.current.unsavedQuestionIds;
      },
      /** A case that is unsaved with no drafted answer stands for one staged property. */
      get unsavedProperties() {
        return held.current.hasUnsaved && held.current.unsavedQuestionIds.length === 0 ? ['image'] : [];
      },
      setAnswer,
      resetAnswer,
      save,
      saveAnswers,
      /** Every saver writes through `saveAnswers`, so a case reads the autosave's writes there. */
      answerSaver: () => saveAnswers,
      resetUnsaved
    },
    get nominationEntryOffered() {
      return true;
    },
    /** The state of an entity that has a nomination and whose question lists are loaded, over the box's saved facts. */
    get taskState() {
      return taskStateOf(inputOf(held.current));
    },
    taskStateWith: (overrides: TaskStateOverrides) => taskStateOf({ ...inputOf(held.current), ...overrides })
  };
});

vi.mock('#lib/contexts/contestant/index.ts', () => ({ getContestantContext: () => context }));

// `ContactSupport` reads the app context, which in the Contestant App is the contestant context's app half.
vi.mock('#lib/contexts/app/index.ts', async () => {
  const { getContestantContext } = await import('#lib/contexts/contestant/index.ts');
  const { asContestantAppContext } = await import('#lib/contexts/app/contestantAppContext.testUtils.ts');
  return { getAppContext: () => asContestantAppContext(getContestantContext()) };
});
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    locale: 'en',
    locales: ['en', 'fi', 'sv'],
    t: (key: string) => key,
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));
vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({
    video: { hasContent: false, load: () => undefined },
    setRouteTitle: () => undefined,
    pageStyles: { use: () => undefined }
  })
}));

/** The `beforeNavigate` callbacks of the mounted components, each removed when its component is torn down, as SvelteKit does. */
const beforeNavigateCallbacks = vi.hoisted(() => new Set<(navigation: { type: string; cancel: () => void }) => void>());

// The other members stay the resolvable stubs: components the page reaches import them too.
vi.mock('$app/navigation', async (importOriginal) => {
  const { onDestroy } = await import('svelte');
  return {
    ...(await importOriginal<object>()),
    beforeNavigate: (callback: (navigation: { type: string; cancel: () => void }) => void) => {
      beforeNavigateCallbacks.add(callback);
      onDestroy(() => beforeNavigateCallbacks.delete(callback));
    },
    goto,
    refreshAll
  };
});

vi.mock('#lib/contestant/utils/readAnswersLocked.ts', () => ({ readAnswersLocked }));

// The refresh the entity layout offers: it settles at once and changes nothing unless a case says otherwise.
vi.mock('#lib/contestant/utils/entityRefresh.ts', () => ({ getEntityRefresh: () => refreshEntity }));

// The heading reads the app's contexts and the answer input a question of the data model. Each is replaced by a component that renders nothing.
vi.mock('#lib/dynamic-components/questionHeading/index.ts', () => ({ QuestionHeading: () => undefined }));
/** The props the page last handed the answer input, through which a case chooses an answer, the number of radio buttons the stub puts into the page, and the `focus` the stub exports, as the real input does. */
const answerInput = vi.hoisted(() => ({
  props: undefined as
    | {
        onChange: (change: { value: unknown; question: unknown }) => void;
        warnUnmetConstraint?: boolean;
        valid?: boolean;
      }
    | undefined,
  radios: 0,
  focus: vi.fn()
}));
vi.mock('#lib/components/questions/index.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  OpinionQuestionInput: (anchor: ChildNode, props: NonNullable<typeof answerInput.props>) => {
    answerInput.props = props;
    for (let i = 0; i < answerInput.radios; i += 1) {
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'answer';
      radio.dataset.testid = 'stub-choice';
      anchor.before(radio);
    }
    return { focus: answerInput.focus };
  }
}));

// jsdom has no `window.matchMedia`, and `svelte/motion` reads it when the `#layouts/main` barrel loads the header. The stub answers "no preference".
if (typeof window.matchMedia !== 'function') {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false
    })
  });
}

const Page = (await import('./+page.svelte')).default;

const MAIN = '[data-testid="contestant-questions-save"]';
const CANCEL = '[data-testid="contestant-questions-cancel"]';
const RETURN = '[data-testid="contestant-questions-return"]';
const LOCKED_NOTE = '[data-testid="contestant-answers-locked-warning"]';
const STATUS = '[data-testid="contestant-autosave-status"]';

const CONTINUE_LABEL = 'common.continue';
const RETURN_LABEL = 'common.return';
const CANCEL_LABEL = 'common.cancel';

const QUESTION_ROUTE = '/route/ContestantAppQuestion';
const LIST_ROUTE = '/route/ContestantAppQuestions';
const PROFILE_ROUTE = '/route/ContestantAppProfile';
const HOME_ROUTE = '/route/ContestantAppEntityHome';

/** An answer the store holds for a question, saved or drafted. */
const ANSWER = { value: 'choice' };

let teardown: Array<() => void> = [];

beforeEach(() => {
  vi.spyOn(log, 'error').mockImplementation(() => undefined);
  getQuestion.mockImplementation((id: string) => {
    const found = QUESTIONS.find((candidate) => candidate.id === id);
    if (!found) throw new Error(`Question with id ${id} not found`);
    return found;
  });
  goto.mockResolvedValue(undefined);
  refreshAll.mockResolvedValue(undefined);
  refreshEntity.mockResolvedValue({ forget: forgetRefresh });
  readAnswersLocked.mockResolvedValue(false);
  // A write that never settles unless a case says otherwise.
  saveAnswers.mockReturnValue(new Promise(() => undefined));
  setAnswer.mockImplementation((id: string, answer: { value: unknown; info?: unknown }) => {
    box.set({
      answers: { ...box.current.answers, [id]: answer },
      unsavedQuestionIds: [...new Set([...box.current.unsavedQuestionIds, id])]
    });
  });
});

afterEach(() => {
  appSettings.questions.interactiveInfo.enabled = false;
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  box.current = EMPTY_BOX;
  routePage.params = {};
  answerInput.radios = 0;
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

/** Mount the page of `shown` for a state of the context. The store holds an answer to the question unless `state.answers` says otherwise, so the main button is enabled. */
function render(shown: FakeQuestion, state: Partial<Box>): HTMLElement {
  box.current = { ...EMPTY_BOX, ...state, answers: { [shown.id]: ANSWER, ...state.answers } };
  routePage.params = { questionId: shown.id };
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(Page, { target });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

function mainOf(target: HTMLElement): HTMLButtonElement {
  const button = target.querySelector<HTMLButtonElement>(MAIN);
  expect(button, 'the main button should be rendered').not.toBeNull();
  return button!;
}

function cancelOf(target: HTMLElement): HTMLElement {
  const button = target.querySelector<HTMLElement>(CANCEL);
  expect(button, 'the Cancel button should be rendered').not.toBeNull();
  return button!;
}

/** Let awaited calls settle, then apply the state they wrote. */
async function settle(): Promise<void> {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
  flushSync();
}

/** Choose an answer in the answer input of `shown`. */
function choose(shown: FakeQuestion, value: unknown): void {
  answerInput.props!.onChange({ value, question: shown });
  flushSync();
}

describe('question page — the answer input', () => {
  it('asks for the warning colour of a multiple-choice constraint while it is not met', () => {
    render(FIRST, { unansweredOpinionQuestions: [FIRST, SECOND] });

    expect(answerInput.props?.warnUnmetConstraint).toBe(true);
  });
});

describe('question page — the question info', () => {
  const WITH_INFO = question('q-info', { info: 'Background' });
  const EXTENDED_INFO_LABEL = 'components.questionExtendedInfo.title';

  function hasExtendedInfoButton(target: HTMLElement): boolean {
    return [...target.querySelectorAll('button')].some((button) => button.textContent?.includes(EXTENDED_INFO_LABEL));
  }

  beforeEach(() => {
    getQuestion.mockImplementation(() => WITH_INFO);
  });

  it('shows the extended-info button while the extended info is enabled', () => {
    appSettings.questions.interactiveInfo.enabled = true;
    const target = render(WITH_INFO, { unansweredOpinionQuestions: [WITH_INFO] });

    expect(hasExtendedInfoButton(target)).toBe(true);
  });

  it('shows the basic info, and no extended-info button, while the extended info is disabled', () => {
    const target = render(WITH_INFO, { unansweredOpinionQuestions: [WITH_INFO] });

    expect(hasExtendedInfoButton(target)).toBe(false);
    // The basic info is the collapsed Read more expander.
    expect(target.textContent).toContain('common.readMore');
  });
});

describe('question page — the label of the main button', () => {
  it.each([
    ['the first of two unanswered questions', FIRST],
    ['the last of two unanswered questions', SECOND]
  ])('reads "Continue" on %s', (_name, shown) => {
    const target = render(shown, { unansweredOpinionQuestions: [FIRST, SECOND] });

    expect(mainOf(target).textContent).toContain(CONTINUE_LABEL);
  });

  it('reads "Continue" on an answered question while another is unanswered', () => {
    const target = render(FIRST, { unansweredOpinionQuestions: [SECOND] });

    expect(mainOf(target).textContent).toContain(CONTINUE_LABEL);
  });

  it.each([
    ['incomplete', [REQUIRED_INFO]],
    ['complete', []]
  ])('reads "Continue" on the only unanswered question while the profile is %s', (_name, requiredInfo) => {
    const target = render(SECOND, {
      unansweredOpinionQuestions: [SECOND],
      unansweredRequiredInfoQuestions: requiredInfo
    });

    expect(mainOf(target).textContent).toContain(CONTINUE_LABEL);
  });

  it('reads "Return" on an answered question when none is unanswered, whatever is drafted', () => {
    const target = render(FIRST, { hasUnsaved: true, unsavedQuestionIds: [FIRST.id], unansweredOpinionQuestions: [] });

    expect(mainOf(target).textContent).toContain(RETURN_LABEL);
    expect(mainOf(target).textContent).not.toContain(CONTINUE_LABEL);
  });
});

describe('question page — where the main button leads', () => {
  it.each([
    ['complete', []],
    ['incomplete', [REQUIRED_INFO]]
  ])('leads to the other unanswered question, with the profile %s, and saves nothing', async (_name, requiredInfo) => {
    const target = render(FIRST, {
      unansweredOpinionQuestions: [FIRST, SECOND],
      unansweredRequiredInfoQuestions: requiredInfo
    });

    mainOf(target).click();
    await settle();

    expect(save).not.toHaveBeenCalled();
    expect(saveAnswers).not.toHaveBeenCalled();
    expect(goto).toHaveBeenCalledTimes(1);
    expect(goto).toHaveBeenCalledWith(`${QUESTION_ROUTE}/${SECOND.id}`);
  });

  it('leads to the first unanswered question after an edit of an answered one', async () => {
    const target = render(SECOND, { unansweredOpinionQuestions: [FIRST] });

    mainOf(target).click();
    await settle();

    expect(goto).toHaveBeenCalledWith(`${QUESTION_ROUTE}/${FIRST.id}`);
  });

  it('leads to the profile from the last unanswered question while the profile is incomplete', async () => {
    const target = render(SECOND, {
      unansweredOpinionQuestions: [SECOND],
      unansweredRequiredInfoQuestions: [REQUIRED_INFO]
    });

    mainOf(target).click();
    await settle();

    expect(goto).toHaveBeenCalledWith(PROFILE_ROUTE);
  });

  it('leads home from the last unanswered question when nothing else is left', async () => {
    const target = render(SECOND, { unansweredOpinionQuestions: [SECOND] });

    mainOf(target).click();
    await settle();

    expect(goto).toHaveBeenCalledWith(HOME_ROUTE);
  });

  it('still leads home once the answer chosen on the page was stored and took the question out of the unanswered ones', async () => {
    const target = render(SECOND, {
      unansweredOpinionQuestions: [SECOND],
      answers: { [SECOND.id]: { value: undefined } }
    });

    choose(SECOND, 'choice');
    box.set({ unansweredOpinionQuestions: [] });
    flushSync();
    mainOf(target).click();
    await settle();

    expect(goto).toHaveBeenCalledWith(HOME_ROUTE);
    expect(goto).not.toHaveBeenCalledWith(LIST_ROUTE);
  });

  it('leads back to the questions list after an edit of an answered question when none is unanswered', async () => {
    const target = render(FIRST, { unansweredOpinionQuestions: [] });

    mainOf(target).click();
    await settle();

    expect(goto).toHaveBeenCalledWith(LIST_ROUTE);
  });

  it('offers no second way back to the list after an edit of an answered question when none is unanswered', () => {
    const target = render(FIRST, { unansweredOpinionQuestions: [] });

    choose(FIRST, 'other');

    expect(mainOf(target).textContent).toContain(RETURN_LABEL);
    expect(target.querySelector(CANCEL)).toBeNull();
  });

  it('reads the entity data again before it leads on, and leads where the data read says', async () => {
    let finishRefresh: (() => void) | undefined;
    refreshEntity.mockImplementation(
      () =>
        new Promise((resolve) => {
          finishRefresh = () => {
            // The other question was answered elsewhere, so the refreshed data leaves this one the last unanswered.
            box.set({ unansweredOpinionQuestions: [FIRST] });
            resolve({ forget: forgetRefresh });
          };
        })
    );
    const target = render(FIRST, { unansweredOpinionQuestions: [FIRST, SECOND] });

    mainOf(target).click();
    await settle();

    expect(refreshEntity).toHaveBeenCalledTimes(1);
    expect(goto).not.toHaveBeenCalled();
    expect(mainOf(target).disabled, 'the main button should be disabled while it reads').toBe(true);

    mainOf(target).click();
    await settle();
    expect(refreshEntity, 'a second press while reading should do nothing').toHaveBeenCalledTimes(1);

    finishRefresh!();
    await settle();

    expect(goto).toHaveBeenCalledTimes(1);
    expect(goto).toHaveBeenCalledWith(HOME_ROUTE);
    expect(mainOf(target).disabled).toBe(false);
    expect(
      forgetRefresh,
      'a navigation that happened should keep the refresh standing in for its own'
    ).not.toHaveBeenCalled();
  });

  it('forgets the refresh when its navigation fails, so the next move reads the data again', async () => {
    const logError = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    goto.mockRejectedValueOnce(new Error('load failed'));
    const target = render(FIRST, { unansweredOpinionQuestions: [FIRST, SECOND] });

    mainOf(target).click();
    await settle();

    expect(goto).toHaveBeenCalledTimes(1);
    expect(forgetRefresh).toHaveBeenCalledTimes(1);
    expect(logError.mock.calls.some(([message]) => String(message).includes('load failed'))).toBe(true);
    expect(mainOf(target).disabled).toBe(false);
  });

  it('leads nowhere, and keeps Cancel disabled, when a navigation began while the entity data was read', async () => {
    let finishRefresh: (() => void) | undefined;
    refreshEntity.mockImplementation(
      () => new Promise((resolve) => (finishRefresh = () => resolve({ forget: forgetRefresh })))
    );
    const target = render(FIRST, { unansweredOpinionQuestions: [FIRST, SECOND] });

    mainOf(target).click();
    await settle();
    expect(cancelOf(target).hasAttribute('disabled'), 'Cancel should be disabled while the main button reads').toBe(
      true
    );

    // A header link pressed meanwhile: the page and its params stay as they are until that navigation completes.
    for (const callback of beforeNavigateCallbacks) callback({ type: 'link', cancel: () => undefined });
    finishRefresh!();
    await settle();

    expect(goto).not.toHaveBeenCalled();
    expect(forgetRefresh).toHaveBeenCalledTimes(1);
    expect(cancelOf(target).hasAttribute('disabled')).toBe(false);
  });

  it('leads nowhere when the route moved to another question while the entity data was read', async () => {
    let finishRefresh: (() => void) | undefined;
    refreshEntity.mockImplementation(
      () => new Promise((resolve) => (finishRefresh = () => resolve({ forget: forgetRefresh })))
    );
    const target = render(FIRST, { unansweredOpinionQuestions: [FIRST, SECOND] });

    mainOf(target).click();
    await settle();
    // The page is kept across questions, so SvelteKit shows the mounted page the other question.
    routePage.params = { ...routePage.params, questionId: SECOND.id };
    flushSync();
    finishRefresh!();
    await settle();

    expect(goto).not.toHaveBeenCalled();
    expect(forgetRefresh).toHaveBeenCalledTimes(1);
  });

  it('leads nowhere when the page was torn down while the entity data was read', async () => {
    let finishRefresh: (() => void) | undefined;
    refreshEntity.mockImplementation(
      () => new Promise((resolve) => (finishRefresh = () => resolve({ forget: forgetRefresh })))
    );
    const target = render(FIRST, { unansweredOpinionQuestions: [FIRST, SECOND] });

    mainOf(target).click();
    await settle();
    for (const fn of teardown.reverse()) fn();
    teardown = [];
    finishRefresh!();
    await settle();

    expect(goto).not.toHaveBeenCalled();
    expect(forgetRefresh).toHaveBeenCalledTimes(1);
  });
});

describe('question page — a chosen answer is stored at once', () => {
  /** A multiple-choice question that takes exactly one of its three choices. */
  const EXACT = question('q-exact', {
    objectType: OBJECT_TYPE.MultipleChoiceCategoricalQuestion,
    minSelections: 1,
    maxSelections: 1,
    effectiveMinSelections: 1,
    effectiveMaxSelections: 1,
    choices: ['a', 'b', 'c'].map((id) => ({ id, label: id }))
  });

  beforeEach(() => {
    getQuestion.mockImplementation((id: string) => {
      const found = [EXACT, ...QUESTIONS].find((candidate) => candidate.id === id);
      if (!found) throw new Error(`Question with id ${id} not found`);
      return found;
    });
  });

  it('drafts and writes the chosen answer through the autosave, with a status line, and asks nothing before leaving', () => {
    const target = render(FIRST, { unansweredOpinionQuestions: [FIRST] });

    choose(FIRST, 'other');

    expect(setAnswer).toHaveBeenCalledWith(FIRST.id, { value: 'other' });
    expect(saveAnswers).toHaveBeenCalledWith([FIRST.id]);
    expect(save).not.toHaveBeenCalled();
    expect(target.querySelector(STATUS)?.getAttribute('data-status')).toBe('saving');
    expect(hasActiveNavigationGuard()).toBe(false);
    expect(cancelOf(target).textContent).toContain(RETURN_LABEL);
  });

  it('stores no selection outside its limits, asks before leaving, and Cancel drops it', () => {
    const target = render(EXACT, { opinionQuestions: [EXACT], answers: { [EXACT.id]: { value: ['a'] } } });

    choose(EXACT, ['a', 'b']);

    expect(setAnswer).not.toHaveBeenCalled();
    expect(saveAnswers).not.toHaveBeenCalled();
    expect(hasActiveNavigationGuard()).toBe(true);
    expect(cancelOf(target).textContent).toContain(CANCEL_LABEL);

    cancelOf(target).click();
    flushSync();

    expect(hasActiveNavigationGuard()).toBe(false);
    expect(goto).toHaveBeenCalledWith(LIST_ROUTE);
    expect(resetUnsaved).not.toHaveBeenCalled();
  });

  it('sends contestantAnswer_saved from the question for a stored write, and nothing for a write not stored', async () => {
    saveAnswers.mockResolvedValueOnce({ type: 'success' }).mockResolvedValueOnce({ type: 'failure' });
    render(FIRST, { unansweredOpinionQuestions: [FIRST] });

    choose(FIRST, 'other');
    await settle();
    expect(track.mock.calls).toEqual([['contestantAnswer_saved', { from: 'question' }]]);

    choose(FIRST, 'another');
    await settle();
    expect(saveAnswers).toHaveBeenCalledTimes(2);
    expect(track).toHaveBeenCalledTimes(1);
  });

  it('stores a selection once it is back inside its limits, and then asks nothing', () => {
    render(EXACT, { opinionQuestions: [EXACT], answers: { [EXACT.id]: { value: ['a'] } } });

    choose(EXACT, ['a', 'b']);
    choose(EXACT, ['b']);

    expect(setAnswer).toHaveBeenCalledWith(EXACT.id, { value: ['b'] });
    expect(saveAnswers).toHaveBeenCalledWith([EXACT.id]);
    expect(hasActiveNavigationGuard()).toBe(false);
  });
});

describe('question page — while answers are locked', () => {
  it('renders no main button and no Cancel, and a Return button that leads to the questions list', () => {
    const target = render(FIRST, { answersLocked: true, unansweredOpinionQuestions: [SECOND] });

    expect(target.querySelector(MAIN)).toBeNull();
    expect(target.querySelector(CANCEL)).toBeNull();
    const back = target.querySelector<HTMLAnchorElement>(RETURN);
    expect(back, 'the Return button should be rendered').not.toBeNull();
    expect(back!.getAttribute('href')).toBe(LIST_ROUTE);
    expect(back!.textContent).toContain(RETURN_LABEL);
  });
});

describe('question page — a write the answers lock refuses', () => {
  /** Make the next read of the lock, and of the page's data, find answers locked, as a read after the lock came on does. */
  function lockOnRead(): void {
    readAnswersLocked.mockResolvedValue(true);
    refreshAll.mockImplementation(async () => {
      box.set({ answersLocked: true });
    });
  }

  it('reads the data again and shows that answers are locked when the write rejects with the answers-locked error', async () => {
    saveAnswers.mockRejectedValue(new AnswersLockedError());
    const target = render(SECOND, { unansweredOpinionQuestions: [SECOND] });
    expect(target.querySelector(LOCKED_NOTE)).toBeNull();

    choose(SECOND, 'other');
    await settle();

    expect(readAnswersLocked).not.toHaveBeenCalled();
    expect(refreshAll).toHaveBeenCalledTimes(1);
    expect(goto).not.toHaveBeenCalled();
    expect(target.querySelector(LOCKED_NOTE)).not.toBeNull();
    expect(target.querySelector(MAIN)).toBeNull();
  });

  it('holds a refusal for the lock to the question it was made on, so the next question the mounted page shows can be answered', async () => {
    saveAnswers.mockRejectedValue(new AnswersLockedError());
    const target = render(FIRST, { unansweredOpinionQuestions: [SECOND] });

    choose(FIRST, 'other');
    await settle();
    expect(target.querySelector(LOCKED_NOTE)).not.toBeNull();

    routePage.params = { questionId: SECOND.id };
    flushSync();

    expect(target.querySelector(LOCKED_NOTE)).toBeNull();
    expect(target.querySelector(MAIN)).not.toBeNull();
  });

  it.each([
    ['rejects', () => saveAnswers.mockRejectedValue(new Error('the write was refused'))],
    ['reports a failure', () => saveAnswers.mockResolvedValue({ type: 'failure' })]
  ])(
    'shows that answers are locked when the write %s and the lock read again finds answers locked',
    async (_name, failWrite) => {
      failWrite();
      lockOnRead();
      const target = render(SECOND, { unansweredOpinionQuestions: [SECOND] });

      choose(SECOND, 'other');
      await settle();

      expect(readAnswersLocked).toHaveBeenCalledTimes(1);
      expect(refreshAll).toHaveBeenCalledTimes(1);
      expect(target.querySelector(LOCKED_NOTE)).not.toBeNull();
    }
  );

  it.each([
    ['open', false],
    ['not readable', undefined]
  ])(
    'runs no load again after a failed write while the lock is %s, keeps the draft and says in the status line that the write failed',
    async (_kind, locked) => {
      readAnswersLocked.mockResolvedValue(locked);
      saveAnswers.mockRejectedValue(new TypeError('Failed to fetch'));
      // The status line says "Saving…" for a minimum time before it says how the write ended.
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      try {
        const target = render(SECOND, { unansweredOpinionQuestions: [SECOND] });

        choose(SECOND, 'other');
        await settle();
        vi.advanceTimersByTime(MIN_SAVING_MS);
        flushSync();

        expect(readAnswersLocked).toHaveBeenCalledTimes(1);
        expect(refreshAll).not.toHaveBeenCalled();
        expect(resetUnsaved).not.toHaveBeenCalled();
        expect(box.current.unsavedQuestionIds).toEqual([SECOND.id]);
        expect(target.querySelector(LOCKED_NOTE)).toBeNull();
        expect(target.querySelector(STATUS)?.getAttribute('data-status')).toBe('failed');
      } finally {
        vi.useRealTimers();
      }
    }
  );
});

describe('question page — the open answer', () => {
  /** Two opinion questions that take an open answer in one text field. */
  const OPEN = question('q-open', { customData: { allowOpen: true, disableMultilingual: true } });
  const OTHER_OPEN = question('q-other-open', { customData: { allowOpen: true, disableMultilingual: true } });
  const OPEN_QUESTIONS = [OPEN, OTHER_OPEN];
  const COMMENT = '[data-testid="contestant-questions-comment"]';
  const CONTINUE_REASON = '[data-testid="contestant-questions-save-reason"]';
  const ANSWER_FIRST = 'contestantApp.questions.answerQuestionFirst';
  const STORED = { [OPEN.id]: { value: 'choice' }, [OTHER_OPEN.id]: { value: 'choice' } };

  beforeEach(() => {
    getQuestion.mockImplementation((id: string) => {
      const found = OPEN_QUESTIONS.find((candidate) => candidate.id === id);
      if (!found) throw new Error(`Question with id ${id} not found`);
      return found;
    });
  });

  /** Mount the page of the first open question, with no answer chosen unless `answered`. */
  function renderOpen({ answered = false, answersLocked = false } = {}): HTMLElement {
    return render(OPEN, {
      answersLocked,
      opinionQuestions: OPEN_QUESTIONS,
      unansweredOpinionQuestions: answered ? [] : OPEN_QUESTIONS,
      answers: answered ? STORED : { [OPEN.id]: { value: undefined } },
      savedAnswers: answered ? STORED : {}
    });
  }

  function commentOf(target: HTMLElement): HTMLTextAreaElement {
    const comment = target.querySelector<HTMLTextAreaElement>(COMMENT);
    expect(comment, 'the open answer should be rendered').not.toBeNull();
    return comment!;
  }

  /** Type into the open answer and leave it, as a change of the field hands it on. */
  function writeOpenAnswer(target: HTMLElement, text: string): void {
    const comment = commentOf(target);
    // A field that is disabled cannot be written in, though an event dispatched to it is still handled.
    expect(comment.disabled).toBe(false);
    comment.value = text;
    comment.dispatchEvent(new Event('input', { bubbles: true }));
    comment.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
  }

  it('leaves the open answer editable while the question is unanswered, keeps the main button disabled and says why beside it', () => {
    const target = renderOpen();

    expect(commentOf(target).disabled).toBe(false);
    const main = mainOf(target);
    expect(main.getAttribute('aria-disabled')).toBe('true');
    expect(main.disabled, 'the main button stays in the Tab order').toBe(false);
    const reason = target.querySelector<HTMLElement>(CONTINUE_REASON);
    expect(reason, 'the reason the main button is disabled should be rendered').not.toBeNull();
    expect(reason!.textContent?.trim()).toBe(ANSWER_FIRST);
    expect(main.getAttribute('aria-describedby')?.split(' ')).toContain(reason!.id);
  });

  it('leads nowhere when the disabled main button is pressed, and moves focus to the first choice of the answer', () => {
    answerInput.radios = 2;
    const target = renderOpen();

    mainOf(target).click();
    flushSync();

    expect(goto).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(target.querySelector('[data-testid="stub-choice"]'));
  });

  it('moves focus to the checked choice of the answer when one is checked', () => {
    answerInput.radios = 2;
    const target = renderOpen();
    const choices = target.querySelectorAll<HTMLInputElement>('[data-testid="stub-choice"]');
    choices[1].checked = true;

    mainOf(target).click();
    flushSync();

    expect(document.activeElement).toBe(choices[1]);
  });

  it('holds an open answer written first on the page: nothing is drafted or written, and the page asks before it is left', () => {
    const target = renderOpen();

    writeOpenAnswer(target, 'Because');

    expect(setAnswer).not.toHaveBeenCalled();
    expect(saveAnswers).not.toHaveBeenCalled();
    expect(commentOf(target).value).toBe('Because');
    expect(hasActiveNavigationGuard()).toBe(true);
    expect(cancelOf(target).textContent).toContain(CANCEL_LABEL);
  });

  it('stores the open answer written first together with the answer once one is chosen', () => {
    const target = renderOpen();

    writeOpenAnswer(target, 'Because');
    choose(OPEN, 'choice');

    expect(setAnswer).toHaveBeenCalledTimes(1);
    expect(setAnswer).toHaveBeenCalledWith(OPEN.id, { value: 'choice', info: 'Because' });
    expect(saveAnswers).toHaveBeenCalledWith([OPEN.id]);
    expect(hasActiveNavigationGuard()).toBe(false);
    expect(cancelOf(target).textContent).toContain(RETURN_LABEL);
  });

  it('keeps its guard active while the route names the question whose open answer it holds, and not once the route names another', () => {
    const target = renderOpen();
    expect(hasActiveNavigationGuard()).toBe(false);

    writeOpenAnswer(target, 'Because');
    expect(hasActiveNavigationGuard()).toBe(true);

    routePage.params = { questionId: OTHER_OPEN.id };
    flushSync();

    expect(hasActiveNavigationGuard()).toBe(false);
  });

  it('stores the open answer of an answered question through the autosave as it is typed, with a status line', () => {
    const target = renderOpen({ answered: true });

    writeOpenAnswer(target, 'Because');

    expect(setAnswer).toHaveBeenCalledWith(OPEN.id, { value: 'choice', info: 'Because' });
    expect(saveAnswers).toHaveBeenCalledWith([OPEN.id]);
    expect(target.querySelector(STATUS)?.getAttribute('data-status')).toBe('saving');
    expect(hasActiveNavigationGuard()).toBe(false);
  });

  it('says no reason beside the main button once the question is answered', () => {
    const target = renderOpen({ answered: true });

    expect(mainOf(target).disabled).toBe(false);
    expect(target.querySelector(CONTINUE_REASON)).toBeNull();
    expect(mainOf(target).hasAttribute('aria-describedby')).toBe(false);
  });

  it('locks the open answer while answers are locked, and says no reason', () => {
    const target = renderOpen({ answersLocked: true });

    expect(commentOf(target).disabled).toBe(true);
    expect(target.querySelector(CONTINUE_REASON)).toBeNull();
  });

  it('reports text still pending when the page moves to another question for the question it was typed for', () => {
    vi.useFakeTimers();
    try {
      const target = renderOpen({ answered: true });
      const comment = commentOf(target);
      comment.value = 'Typed for the first';
      comment.dispatchEvent(new Event('input', { bubbles: true }));
      flushSync();
      routePage.params = { questionId: OTHER_OPEN.id };
      flushSync();

      expect(setAnswer).toHaveBeenCalledTimes(1);
      expect(setAnswer).toHaveBeenCalledWith(OPEN.id, { value: 'choice', info: 'Typed for the first' });
      expect(saveAnswers).toHaveBeenCalledTimes(1);
      expect(saveAnswers).toHaveBeenCalledWith([OPEN.id]);
      expect(commentOf(target).value).toBe('');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('question page — its guard across a route change', () => {
  it('reads as inactive, and throws nothing, on a route that names no question', () => {
    render(FIRST, { unansweredOpinionQuestions: [] });

    routePage.params = {};
    // Unmounted in this task, before the flush this write scheduled, because the page's own effects read the question.
    try {
      expect(hasActiveNavigationGuard()).toBe(false);
    } finally {
      for (const fn of teardown.splice(0).reverse()) fn();
    }
  });
});

describe('question page — emptying a ranking', () => {
  /** A ranking opinion question that takes a ranking of both its choices and an open answer in one text field. */
  const RANKED = question('q-rank', {
    objectType: OBJECT_TYPE.PreferenceOrderQuestion,
    customData: { allowOpen: true, disableMultilingual: true },
    choices: ['a', 'b'].map((id) => ({ id, label: id })),
    minSelections: null,
    maxSelections: null,
    effectiveMinSelections: 2,
    effectiveMaxSelections: 2
  });
  const RANKED_QUESTIONS = [RANKED, SECOND];
  const STORED = { value: ['a', 'b'], info: 'why' };
  const COMMENT = '[data-testid="contestant-questions-comment"]';
  const CONTINUE_REASON = '[data-testid="contestant-questions-save-reason"]';

  beforeEach(() => {
    getQuestion.mockImplementation((id: string) => {
      const found = RANKED_QUESTIONS.find((candidate) => candidate.id === id);
      if (!found) throw new Error(`Question with id ${id} not found`);
      return found;
    });
    // The real store drops the draft, leaving the saved answer as the current one.
    resetAnswer.mockImplementation((id: string) => {
      const { [id]: _dropped, ...answers } = box.current.answers;
      const saved = box.current.savedAnswers[id];
      box.set({
        answers: saved === undefined ? answers : { ...answers, [id]: saved },
        unsavedQuestionIds: box.current.unsavedQuestionIds.filter((candidate) => candidate !== id)
      });
    });
  });

  /** Mount the page of the ranking question, every other question answered unless `state` says otherwise. */
  function renderRanked(state: Partial<Box> = {}): HTMLElement {
    return render(RANKED, {
      opinionQuestions: RANKED_QUESTIONS,
      unansweredOpinionQuestions: [],
      answers: { [RANKED.id]: STORED },
      savedAnswers: { [RANKED.id]: STORED },
      ...state
    });
  }

  /** Report a ranking from the input, with the validity the real input sets before it reports. */
  function rank(value: Array<string>, valid: boolean): void {
    answerInput.props!.valid = valid;
    choose(RANKED, value);
  }

  it('deletes a stored ranking at once once it is emptied, and the main button, reading "Return", leads to the questions list without asking', async () => {
    const target = renderRanked();

    rank([], false);

    expect(setAnswer).toHaveBeenCalledExactlyOnceWith(RANKED.id, null);
    expect(saveAnswers).toHaveBeenCalledWith([RANKED.id]);
    const main = mainOf(target);
    expect(main.getAttribute('aria-disabled')).not.toBe('true');
    expect(main.textContent).toContain(RETURN_LABEL);
    expect(target.querySelector(CONTINUE_REASON)).toBeNull();

    const guardedAtNavigation: Array<boolean> = [];
    goto.mockImplementation(async () => {
      guardedAtNavigation.push(hasActiveNavigationGuard());
    });
    main.click();
    await settle();

    expect(save).not.toHaveBeenCalled();
    expect(goto).toHaveBeenCalledExactlyOnceWith(LIST_ROUTE);
    expect(guardedAtNavigation).toEqual([false]);
  });

  it('holds the open answer of the deleted ranking and stores it with the next ranking', () => {
    const target = renderRanked();

    rank([], false);

    expect(target.querySelector<HTMLTextAreaElement>(COMMENT)?.value).toBe('why');
    rank(['b', 'a'], true);

    expect(setAnswer).toHaveBeenLastCalledWith(RANKED.id, { value: ['b', 'a'], info: 'why' });
    expect(hasActiveNavigationGuard()).toBe(false);
  });

  it('drops the draft of an emptied ranking with no stored answer, writes nothing and keeps the main button disabled', () => {
    const target = renderRanked({
      answers: { [RANKED.id]: { value: ['a'] } },
      savedAnswers: {},
      unsavedQuestionIds: [RANKED.id],
      unansweredOpinionQuestions: [RANKED]
    });

    rank([], false);

    expect(resetAnswer).toHaveBeenCalledExactlyOnceWith(RANKED.id);
    expect(saveAnswers).not.toHaveBeenCalled();
    expect(mainOf(target).getAttribute('aria-disabled')).toBe('true');
    expect(target.querySelector(CONTINUE_REASON)?.textContent?.trim()).toBe(
      'contestantApp.questions.answerQuestionFirst'
    );
  });

  it('stores no ranking its bounds do not accept, says so beside the main button, and a press of it moves focus into the ranking', async () => {
    const target = renderRanked();

    rank(['a'], false);

    expect(saveAnswers).not.toHaveBeenCalled();
    expect(hasActiveNavigationGuard()).toBe(true);
    expect(mainOf(target).getAttribute('aria-disabled')).toBe('true');
    expect(target.querySelector(CONTINUE_REASON)?.textContent?.trim()).toBe(
      'contestantApp.questions.rankingOutOfLimits'
    );
    mainOf(target).click();
    await settle();
    expect(goto).not.toHaveBeenCalled();
    expect(answerInput.focus).toHaveBeenCalledOnce();
  });
});

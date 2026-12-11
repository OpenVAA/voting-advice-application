/**
 * The page of one opinion question of the Contestant App, mounted for real against a fake contestant context, with the real `MainContent` and `Button` below it. The question's heading and its answer input are stubs: the page hands them the question, and nothing they render is read here.
 *
 * What this file holds is the Save button: what it reads and where it leads.
 *
 * 1. **The label, before any save.** "Save and Continue" while a save would lead onward — another question is unanswered, or this is the last unanswered one — and "Save and Return" or "Return" when the save is an edit with no question left.
 * 2. **The target of a stored save.** The first unanswered question while one remains; the profile, or the entity's home, after the last unanswered question was answered; the questions list after an edit with none left.
 * 3. **A save that is not stored.** Nothing navigates, the failure is said in the alert region rendered before the press, and the label is what it was.
 * 4. **Answers locked.** No Save button.
 * 5. **A save the answers lock refuses.** The page says that answers can no longer be edited rather than that the save failed, and reads its data again: when the save rejects with the answers-locked error, and when any other failed save is followed by a read of the lock alone that finds answers locked. A failed save after which the lock is read as open, or cannot be read, runs no load again: the page stays as it is, with the draft, and says that the save failed.
 * 7. **Clearing a ranking.** An emptied ranking drafts the deletion of its stored answer, which Save stores, saying "Save and Return", before leading to the questions list; its open answer is held and stored with the next valid ranking. With no stored answer the draft is dropped and Save stays disabled. A press of the disabled Save moves focus to the first enabled button of the answer when it holds no input.
 * 6. **The open answer before the answer.** The open answer of a question that allows one can be written while the question is unanswered; Save stays disabled but in the Tab order, the sentence that says why is beside it and describes it, and a press of it moves focus to the answer. What is written is held by the page and staged with the answer once one is chosen, never on its own, so no save can store an open answer with no answer.
 *
 * The fake context is the shared `fakeContestantContext`, and its task state is the real `taskStateOf` over the facts of its raw state box, behind a getter of this file's own, as the real accessor is a derived value over the store. A fake save rewrites the box before it resolves, as the real save takes the saved question out of the unanswered ones. A case can therefore tell a page that reads the state after the save, with `wasUnanswered` read before it, from one that reads both at one moment. Messages are their keys, and a route is its name, followed by the question's id where it has one.
 */

import { log } from '@openvaa/app-shared';
import { OBJECT_TYPE } from '@openvaa/data';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnswersLockedError } from '#lib/api/base/answersLockedError.ts';
import { hasActiveNavigationGuard } from '#lib/components/preventNavigation/navigationGuards.ts';
import { taskStateOf } from '#lib/contestant/tasks/taskState.ts';
import { fakeContestantContext } from '#lib/contexts/contestant/contestantContext.testUtils.svelte.ts';

/** A question as the page reads one. */
type FakeQuestion = {
  id: string;
  text: string;
  info: string;
  category: { id: string };
  customData: object;
  objectType?: string;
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

function question(id: string): FakeQuestion {
  return { id, text: `Question ${id}`, info: '', category: { id: 'category' }, customData: {} };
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

const { getQuestion, setAnswer, resetAnswer, save, saveAnswers, resetUnsaved, goto, invalidateAll, readAnswersLocked } =
  vi.hoisted(() => ({
    readAnswersLocked: vi.fn(),
    getQuestion: vi.fn(),
    setAnswer: vi.fn(),
    resetAnswer: vi.fn(),
    save: vi.fn(),
    saveAnswers: vi.fn(),
    resetUnsaved: vi.fn(),
    goto: vi.fn(),
    invalidateAll: vi.fn()
  }));

const { context, box } = fakeContestantContext(EMPTY_BOX, (held) => ({
  getRoute: {
    current: (route: RouteArgument) =>
      typeof route === 'string'
        ? `/route/${route}`
        : `/route/${route.route}${route.questionId ? `/${route.questionId}` : ''}`
  },
  appSettings: { contestantApp: { questions: { hideVideo: false, hideHero: false } } },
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
    const facts = held.current;
    return taskStateOf({
      entityKnown: true,
      hasNomination: true,
      nominationEntryOffered: true,
      questionsReady: true,
      unansweredRequiredInfoCount: facts.unansweredRequiredInfoQuestions.length,
      requiredNameMissing: false,
      opinionCount: facts.opinionQuestions.length,
      unansweredOpinionCount: facts.unansweredOpinionQuestions.length,
      firstUnansweredOpinionId: facts.unansweredOpinionQuestions[0]?.id
    });
  }
}));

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

// The other members stay the resolvable stubs: components the page reaches import them too.
vi.mock('$app/navigation', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  goto,
  invalidateAll
}));

vi.mock('#lib/contestant/utils/readAnswersLocked.ts', () => ({ readAnswersLocked }));

// The heading reads the app's contexts and the answer input a question of the data model. Each is replaced by a component that renders nothing.
vi.mock('#lib/dynamic-components/questionHeading/index.ts', () => ({ QuestionHeading: () => undefined }));
/** The props the page last handed the answer input, through which a case chooses an answer. */
const answerInput = vi.hoisted(() => ({
  props: undefined as
    | {
        onChange: (change: { value: unknown; question: unknown }) => void;
        warnUnmetConstraint?: boolean;
        valid?: boolean;
        'data-testid'?: string;
      }
    | undefined,
  /** The markup the stub renders inside an element carrying the test id it was handed, or nothing. */
  markup: undefined as string | undefined
}));
vi.mock('#lib/components/questions/index.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  OpinionQuestionInput: (anchor: Node, props: NonNullable<typeof answerInput.props>) => {
    answerInput.props = props;
    if (answerInput.markup === undefined) return;
    const element = document.createElement('div');
    element.dataset.testid = props['data-testid'];
    element.innerHTML = answerInput.markup;
    anchor.parentNode?.insertBefore(element, anchor);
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

const SAVE = '[data-testid="contestant-questions-save"]';
const RETURN = '[data-testid="contestant-questions-return"]';
const LOCKED_NOTE = '[data-testid="contestant-answers-locked-warning"]';
const SAVE_MESSAGE = '[data-testid="contestant-questions-save-message"]';

const SAVE_AND_CONTINUE = 'common.saveAndContinue';
const SAVE_AND_RETURN = 'common.saveAndReturn';
const RETURN_LABEL = 'common.return';
const SAVE_FAILED = 'contestantApp.error.saveFailed';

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
  invalidateAll.mockResolvedValue(undefined);
  readAnswersLocked.mockResolvedValue(false);
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  answerInput.markup = undefined;
  box.current = EMPTY_BOX;
  routePage.params = {};
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

/** Mount the page of `shown` for a state of the context. The store holds an answer to the question, so the Save button is enabled. */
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

function saveOf(target: HTMLElement): HTMLButtonElement {
  const button = target.querySelector<HTMLButtonElement>(SAVE);
  expect(button, 'the Save button should be rendered').not.toBeNull();
  return button!;
}

/** Let the submit handler's awaited calls settle, then apply the state they wrote. */
async function settle(): Promise<void> {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
  flushSync();
}

/** Press Save and let the handler run as far as it can. */
async function pressSave(target: HTMLElement): Promise<void> {
  saveOf(target).click();
  await settle();
}

/**
 * Make the store's save a stored one. Before it resolves, the saved data holds the answer to `saved`: the question is no longer among the unanswered ones, and nothing is unsaved.
 */
function storeOnSave(saved: FakeQuestion): void {
  save.mockImplementation(async () => {
    box.current = {
      ...box.current,
      hasUnsaved: false,
      unansweredOpinionQuestions: box.current.unansweredOpinionQuestions.filter(
        (candidate) => candidate.id !== saved.id
      )
    };
    return { type: 'success' };
  });
}

describe('question page — the answer input', () => {
  it('asks for the warning colour of a multiple-choice constraint while it is not met', () => {
    render(FIRST, { unansweredOpinionQuestions: [FIRST, SECOND] });

    expect(answerInput.props?.warnUnmetConstraint).toBe(true);
  });
});

describe('question page — the label of the Save button', () => {
  it.each([
    ['the first of two unanswered questions', FIRST],
    ['the last of two unanswered questions', SECOND]
  ])('reads "Save and Continue" on %s', (_name, shown) => {
    const target = render(shown, { hasUnsaved: true, unansweredOpinionQuestions: [FIRST, SECOND] });

    expect(saveOf(target).textContent).toContain(SAVE_AND_CONTINUE);
  });

  it('reads "Save and Continue" on an answered question while another is unanswered', () => {
    const target = render(FIRST, { hasUnsaved: true, unansweredOpinionQuestions: [SECOND] });

    expect(saveOf(target).textContent).toContain(SAVE_AND_CONTINUE);
  });

  it.each([
    ['incomplete', [REQUIRED_INFO]],
    ['complete', []]
  ])('reads "Save and Continue" on the only unanswered question while the profile is %s', (_name, requiredInfo) => {
    const target = render(SECOND, {
      hasUnsaved: true,
      unansweredOpinionQuestions: [SECOND],
      unansweredRequiredInfoQuestions: requiredInfo
    });

    expect(saveOf(target).textContent).toContain(SAVE_AND_CONTINUE);
  });

  it('reads "Save and Return" on an answered question with an unsaved change when none is unanswered', () => {
    const target = render(FIRST, { hasUnsaved: true, unansweredOpinionQuestions: [] });

    expect(saveOf(target).textContent).toContain(SAVE_AND_RETURN);
  });

  it('reads "Return" on an answered question with nothing unsaved when none is unanswered', () => {
    const target = render(FIRST, { hasUnsaved: false, unansweredOpinionQuestions: [] });

    expect(saveOf(target).textContent).toContain(RETURN_LABEL);
    expect(saveOf(target).textContent).not.toContain(SAVE_AND_RETURN);
    expect(saveOf(target).textContent).not.toContain(SAVE_AND_CONTINUE);
  });
});

describe('question page — where a stored save leads', () => {
  it.each([
    ['complete', []],
    ['incomplete', [REQUIRED_INFO]]
  ])(
    'leads to the other unanswered question once the save has taken this one out of the unanswered ones, with the profile %s',
    async (_name, requiredInfo) => {
      storeOnSave(FIRST);
      const target = render(FIRST, {
        hasUnsaved: true,
        unansweredOpinionQuestions: [FIRST, SECOND],
        unansweredRequiredInfoQuestions: requiredInfo
      });

      await pressSave(target);

      expect(save).toHaveBeenCalledTimes(1);
      expect(goto).toHaveBeenCalledTimes(1);
      expect(goto).toHaveBeenCalledWith(`${QUESTION_ROUTE}/${SECOND.id}`);
    }
  );

  it('leads to the first unanswered question after an edit of an answered one', async () => {
    storeOnSave(SECOND);
    const target = render(SECOND, { hasUnsaved: true, unansweredOpinionQuestions: [FIRST] });

    await pressSave(target);

    expect(goto).toHaveBeenCalledTimes(1);
    expect(goto).toHaveBeenCalledWith(`${QUESTION_ROUTE}/${FIRST.id}`);
  });

  it('leads to the profile after the last unanswered question while the profile is incomplete, although the save empties the unanswered ones before it resolves', async () => {
    storeOnSave(SECOND);
    const target = render(SECOND, {
      hasUnsaved: true,
      unansweredOpinionQuestions: [SECOND],
      unansweredRequiredInfoQuestions: [REQUIRED_INFO]
    });

    await pressSave(target);

    expect(box.current.unansweredOpinionQuestions).toEqual([]);
    expect(goto).toHaveBeenCalledTimes(1);
    expect(goto).toHaveBeenCalledWith(PROFILE_ROUTE);
  });

  it('leads home after the last unanswered question when nothing else is left, and not to the questions list: `wasUnanswered` is read before the save empties the unanswered ones', async () => {
    storeOnSave(SECOND);
    const target = render(SECOND, { hasUnsaved: true, unansweredOpinionQuestions: [SECOND] });

    await pressSave(target);

    expect(box.current.unansweredOpinionQuestions).toEqual([]);
    expect(goto).toHaveBeenCalledTimes(1);
    expect(goto).toHaveBeenCalledWith(HOME_ROUTE);
    expect(goto).not.toHaveBeenCalledWith(LIST_ROUTE);
  });

  it('leads back to the questions list after an edit of an answered question when none is unanswered', async () => {
    storeOnSave(FIRST);
    const target = render(FIRST, { hasUnsaved: true, unansweredOpinionQuestions: [] });

    await pressSave(target);

    expect(goto).toHaveBeenCalledTimes(1);
    expect(goto).toHaveBeenCalledWith(LIST_ROUTE);
  });
});

describe('question page — a save that is not stored', () => {
  it('stays, says that the save failed and keeps its label when the store reports a failure', async () => {
    save.mockResolvedValue({ type: 'failure' });
    const target = render(SECOND, { hasUnsaved: true, unansweredOpinionQuestions: [SECOND] });
    expect(saveOf(target).textContent).toContain(SAVE_AND_CONTINUE);

    await pressSave(target);

    expect(save).toHaveBeenCalledTimes(1);
    expect(goto).not.toHaveBeenCalled();
    expect(target.textContent).toContain(SAVE_FAILED);
    expect(saveOf(target).textContent).toContain(SAVE_AND_CONTINUE);
    expect(saveOf(target).disabled).toBe(false);
  });

  it('stays, says that the save failed and keeps its label when the save rejects', async () => {
    save.mockRejectedValue(new Error('the write was refused'));
    const target = render(SECOND, { hasUnsaved: true, unansweredOpinionQuestions: [SECOND] });

    await pressSave(target);

    expect(goto).not.toHaveBeenCalled();
    expect(target.textContent).toContain(SAVE_FAILED);
    expect(target.textContent).not.toContain('the write was refused');
    expect(saveOf(target).textContent).toContain(SAVE_AND_CONTINUE);
  });

  it('stays, keeps the draft and says that the data changed elsewhere when the save is refused as changed, and the next save stores it', async () => {
    save.mockResolvedValueOnce({ type: 'changed' });
    const target = render(SECOND, { hasUnsaved: true, unansweredOpinionQuestions: [SECOND] });
    const region = target.querySelector<HTMLElement>(SAVE_MESSAGE)!;

    await pressSave(target);

    expect(goto).not.toHaveBeenCalled();
    expect(resetUnsaved).not.toHaveBeenCalled();
    expect(readAnswersLocked).not.toHaveBeenCalled();
    expect(region.querySelector('[data-testid="contestant-save-changed"]')?.textContent).toContain(
      'contestantApp.common.changedElsewhere'
    );
    expect(region.textContent).not.toContain(SAVE_FAILED);
    expect(saveOf(target).disabled).toBe(false);

    save.mockResolvedValueOnce({ type: 'success' });
    await pressSave(target);

    expect(save).toHaveBeenCalledTimes(2);
    expect(region.querySelector('[data-testid="contestant-save-changed"]')).toBeNull();
    expect(goto).toHaveBeenCalledTimes(1);
  });

  it('puts the failure into an alert region that is rendered before the press, so that it is announced', async () => {
    save.mockResolvedValue({ type: 'failure' });
    const target = render(SECOND, { hasUnsaved: true, unansweredOpinionQuestions: [SECOND] });
    const region = target.querySelector<HTMLElement>(SAVE_MESSAGE);
    expect(region, 'the message region should be rendered before any save').not.toBeNull();
    expect(region!.getAttribute('role')).toBe('alert');
    expect(region!.textContent?.trim()).toBe('');

    await pressSave(target);

    expect(target.querySelector(SAVE_MESSAGE)).toBe(region);
    expect(region!.textContent).toContain(SAVE_FAILED);
  });
});

describe('question page — while answers are locked', () => {
  it('renders no Save button, and a Return button that leads to the questions list', () => {
    const target = render(FIRST, { answersLocked: true, unansweredOpinionQuestions: [SECOND] });

    expect(target.querySelector(SAVE)).toBeNull();
    const back = target.querySelector<HTMLAnchorElement>(RETURN);
    expect(back, 'the Return button should be rendered').not.toBeNull();
    expect(back!.getAttribute('href')).toBe(LIST_ROUTE);
    expect(back!.textContent).toContain(RETURN_LABEL);
  });
});

describe('question page — the open answer before the answer', () => {
  /** An opinion question that takes an open answer in one text field. */
  const OPEN = { ...question('q-open'), customData: { allowOpen: true, disableMultilingual: true } };
  const OPEN_QUESTIONS = [OPEN, SECOND];
  const COMMENT = '[data-testid="contestant-questions-comment"]';
  const SAVE_REASON = '[data-testid="contestant-questions-save-reason"]';
  const ANSWER_FIRST = 'contestantApp.questions.answerQuestionFirst';

  beforeEach(() => {
    getQuestion.mockImplementation((id: string) => {
      const found = OPEN_QUESTIONS.find((candidate) => candidate.id === id);
      if (!found) throw new Error(`Question with id ${id} not found`);
      return found;
    });
  });

  /** Mount the page of the open question, with no answer chosen unless `answered`. */
  function renderOpen({ answered = false, answersLocked = false } = {}): HTMLElement {
    return render(OPEN, {
      answersLocked,
      opinionQuestions: OPEN_QUESTIONS,
      unansweredOpinionQuestions: answered ? [SECOND] : OPEN_QUESTIONS,
      answers: answered ? {} : { [OPEN.id]: { value: undefined } }
    });
  }

  function commentOf(target: HTMLElement): HTMLTextAreaElement {
    const comment = target.querySelector<HTMLTextAreaElement>(COMMENT);
    expect(comment, 'the open answer should be rendered').not.toBeNull();
    return comment!;
  }

  it('leaves the open answer editable while the question is unanswered, keeps Save disabled and says why beside it', () => {
    const target = renderOpen();

    const comment = commentOf(target);
    expect(comment.disabled).toBe(false);
    expect(comment.getAttribute('placeholder') ?? '').not.toContain(ANSWER_FIRST);

    const save = saveOf(target);
    expect(save.getAttribute('aria-disabled')).toBe('true');
    expect(save.disabled, 'Save stays in the Tab order').toBe(false);
    const reason = target.querySelector<HTMLElement>(SAVE_REASON);
    expect(reason, 'the reason Save is disabled should be rendered').not.toBeNull();
    expect(reason!.textContent?.trim()).toBe(ANSWER_FIRST);
    expect(save.getAttribute('aria-describedby')?.split(' ')).toContain(reason!.id);
  });

  it('saves nothing when the disabled Save is pressed', async () => {
    const target = renderOpen();

    saveOf(target).click();
    await settle();

    expect(save).not.toHaveBeenCalled();
    expect(setAnswer).not.toHaveBeenCalled();
  });

  /** Write an open answer into the field, as a change of the field hands it on. */
  function writeOpenAnswer(target: HTMLElement, text: string): void {
    const comment = commentOf(target);
    // A field that is disabled cannot be written in, though a change event dispatched to it is still handled.
    expect(comment.disabled).toBe(false);
    comment.value = text;
    comment.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
  }

  it('holds an open answer written first on the page: nothing is staged in the draft, so no save of any question can store it', async () => {
    const target = renderOpen();

    writeOpenAnswer(target, 'Because');
    saveOf(target).click();
    await settle();

    expect(setAnswer).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(commentOf(target).value).toBe('Because');
    expect(saveOf(target).getAttribute('aria-disabled')).toBe('true');
  });

  it('stages the open answer written first together with the answer once one is chosen', () => {
    const target = renderOpen();

    writeOpenAnswer(target, 'Because');
    answerInput.props!.onChange({ value: 'choice', question: OPEN });
    flushSync();

    expect(setAnswer).toHaveBeenCalledTimes(1);
    expect(setAnswer).toHaveBeenCalledWith(OPEN.id, { value: 'choice', info: 'Because' });
  });

  it('keeps its guard active while the route names the question whose open answer it holds, and not once the route names another', () => {
    const target = renderOpen();
    expect(hasActiveNavigationGuard()).toBe(false);

    writeOpenAnswer(target, 'Because');
    expect(hasActiveNavigationGuard()).toBe(true);

    routePage.params = { questionId: SECOND.id };
    flushSync();

    expect(hasActiveNavigationGuard()).toBe(false);
  });

  it('offers Cancel rather than Return while it holds an open answer written first', () => {
    const target = renderOpen();
    function cancel(): HTMLElement | null {
      return target.querySelector<HTMLElement>('[data-testid="contestant-questions-cancel"]');
    }
    expect(cancel()?.textContent).toContain(RETURN_LABEL);

    writeOpenAnswer(target, 'Because');

    expect(cancel()?.textContent).toContain('common.cancel');
  });

  it('says no reason beside Save once the question is answered', () => {
    const target = renderOpen({ answered: true });

    expect(commentOf(target).disabled).toBe(false);
    expect(saveOf(target).disabled).toBe(false);
    expect(target.querySelector(SAVE_REASON)).toBeNull();
    expect(saveOf(target).hasAttribute('aria-describedby')).toBe(false);
  });

  it('locks the open answer while answers are locked, and says no reason', () => {
    const target = renderOpen({ answersLocked: true });

    expect(commentOf(target).disabled).toBe(true);
    expect(target.querySelector(SAVE_REASON)).toBeNull();
  });
});

describe('question page — its guard across a route change', () => {
  it('reads as inactive, and throws nothing, on a route that names no question', () => {
    render(FIRST, { hasUnsaved: false, unansweredOpinionQuestions: [] });

    routePage.params = {};
    // Unmounted in this task, before the flush this write scheduled, because the page's own effects read the question.
    try {
      expect(hasActiveNavigationGuard()).toBe(false);
    } finally {
      for (const fn of teardown.splice(0).reverse()) fn();
    }
  });
});

describe('question page — a save the answers lock refuses', () => {
  /** Make the next read of the lock, and of the page's data, find answers locked, as a read after the lock came on does. */
  function lockOnRead(): void {
    readAnswersLocked.mockResolvedValue(true);
    invalidateAll.mockImplementation(async () => {
      box.set({ answersLocked: true });
    });
  }

  it('reads the data again and says that answers are locked, not that the save failed, when the save rejects with the answers-locked error', async () => {
    save.mockRejectedValue(new AnswersLockedError());
    const target = render(SECOND, { hasUnsaved: true, unansweredOpinionQuestions: [SECOND] });
    expect(target.querySelector(LOCKED_NOTE)).toBeNull();

    await pressSave(target);

    expect(readAnswersLocked).not.toHaveBeenCalled();
    expect(invalidateAll).toHaveBeenCalledTimes(1);
    expect(goto).not.toHaveBeenCalled();
    expect(target.querySelector(LOCKED_NOTE)).not.toBeNull();
    expect(target.textContent).not.toContain(SAVE_FAILED);
    expect(target.querySelector(SAVE)).toBeNull();
  });

  it('holds a refusal for the lock to the question it was made on, so the next question the mounted page shows can be answered', async () => {
    save.mockRejectedValue(new AnswersLockedError());
    const target = render(FIRST, { hasUnsaved: true, unansweredOpinionQuestions: [SECOND] });

    await pressSave(target);
    expect(target.querySelector(LOCKED_NOTE)).not.toBeNull();

    routePage.params = { questionId: SECOND.id };
    flushSync();

    expect(target.querySelector(LOCKED_NOTE)).toBeNull();
    expect(target.querySelector(SAVE)).not.toBeNull();
  });

  it.each([
    ['rejects', () => save.mockRejectedValue(new Error('the write was refused'))],
    ['reports a failure', () => save.mockResolvedValue({ type: 'failure' })]
  ])(
    'says that answers are locked, not that the save failed, when the save %s and the data read again finds answers locked',
    async (_name, failSave) => {
      failSave();
      lockOnRead();
      const target = render(SECOND, { hasUnsaved: true, unansweredOpinionQuestions: [SECOND] });

      await pressSave(target);

      expect(readAnswersLocked).toHaveBeenCalledTimes(1);
      expect(invalidateAll).toHaveBeenCalledTimes(1);
      expect(goto).not.toHaveBeenCalled();
      expect(target.querySelector(LOCKED_NOTE)).not.toBeNull();
      expect(target.textContent).not.toContain(SAVE_FAILED);
    }
  );

  it.each([
    ['open', false],
    ['not readable', undefined]
  ])(
    'runs no load again after a failed save while the lock is %s, keeps the draft and says that the save failed',
    async (_kind, locked) => {
      readAnswersLocked.mockResolvedValue(locked);
      save.mockRejectedValue(new TypeError('Failed to fetch'));
      const target = render(SECOND, { hasUnsaved: true, unansweredOpinionQuestions: [SECOND] });

      await pressSave(target);

      expect(readAnswersLocked).toHaveBeenCalledTimes(1);
      expect(invalidateAll).not.toHaveBeenCalled();
      expect(resetUnsaved).not.toHaveBeenCalled();
      expect(target.querySelector(LOCKED_NOTE)).toBeNull();
      expect(target.textContent).toContain(SAVE_FAILED);
      expect(saveOf(target).disabled).toBe(false);
    }
  );
});

describe('question page — the open answer saved as it is typed', () => {
  /** Two opinion questions that take an open answer in one text field. */
  const OPEN = { ...question('q-open'), customData: { allowOpen: true, disableMultilingual: true } };
  const OTHER_OPEN = { ...question('q-other-open'), customData: { allowOpen: true, disableMultilingual: true } };
  const OPEN_QUESTIONS = [OPEN, OTHER_OPEN];
  const COMMENT = '[data-testid="contestant-questions-comment"]';
  const STATUS = '[data-testid="contestant-autosave-status"]';
  const STORED = { [OPEN.id]: { value: 'choice' }, [OTHER_OPEN.id]: { value: 'choice' } };

  beforeEach(() => {
    getQuestion.mockImplementation((id: string) => {
      const found = OPEN_QUESTIONS.find((candidate) => candidate.id === id);
      if (!found) throw new Error(`Question with id ${id} not found`);
      return found;
    });
    saveAnswers.mockReturnValue(new Promise(() => undefined));
  });

  /** Mount the page of the first open question, both questions answered and stored. */
  function renderStored(state: Partial<Box> = {}): HTMLElement {
    return render(OPEN, {
      opinionQuestions: OPEN_QUESTIONS,
      unansweredOpinionQuestions: [],
      answers: STORED,
      savedAnswers: STORED,
      ...state
    });
  }

  function commentOf(target: HTMLElement): HTMLTextAreaElement {
    const comment = target.querySelector<HTMLTextAreaElement>(COMMENT);
    expect(comment, 'the open answer should be rendered').not.toBeNull();
    return comment!;
  }

  /** Type into the open answer without leaving it. */
  function typeOpenAnswer(target: HTMLElement, text: string): void {
    const comment = commentOf(target);
    comment.value = text;
    comment.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
  }

  it('stores the open answer of a stored, unchanged choice through the autosave, with a status line', () => {
    const target = renderStored();
    typeOpenAnswer(target, 'Because');
    commentOf(target).dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    expect(setAnswer).toHaveBeenCalledWith(OPEN.id, { value: 'choice', info: 'Because' });
    expect(saveAnswers).toHaveBeenCalledWith([OPEN.id]);
    expect(target.querySelector(STATUS)?.getAttribute('data-status')).toBe('saving');
  });

  it('drafts the open answer as before, with no status line, beside a changed choice', () => {
    const target = renderStored({ answers: { ...STORED, [OPEN.id]: { value: 'other' } } });
    expect(target.querySelector(STATUS)).toBeNull();
    typeOpenAnswer(target, 'Because');
    commentOf(target).dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    expect(saveAnswers).not.toHaveBeenCalled();
    expect(setAnswer).toHaveBeenCalledWith(OPEN.id, { value: 'other', info: 'Because' });
  });

  it('asks before leaving once the choice is changed after an autosaved open answer, and Cancel drops the change', () => {
    goto.mockResolvedValue(undefined);
    const target = renderStored();
    typeOpenAnswer(target, 'Because');
    commentOf(target).dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    box.set({
      answers: { ...STORED, [OPEN.id]: { value: 'choice', info: 'Because' } },
      unsavedQuestionIds: [OPEN.id],
      hasUnsaved: true
    });
    flushSync();
    expect(hasActiveNavigationGuard()).toBe(false);

    answerInput.props!.onChange({ value: 'other', question: OPEN });
    box.set({ answers: { ...STORED, [OPEN.id]: { value: 'other', info: 'Because' } } });
    flushSync();
    expect(hasActiveNavigationGuard()).toBe(true);
    expect(saveOf(target).textContent).toContain(SAVE_AND_RETURN);

    target.querySelector<HTMLButtonElement>('[data-testid="contestant-questions-cancel"]')!.click();
    flushSync();
    expect(resetUnsaved).toHaveBeenCalledWith({ keep: [] });
    expect(saveAnswers).toHaveBeenCalledTimes(1);
    expect(save).not.toHaveBeenCalled();
  });

  it('reports text still pending when the page moves to another question for the question it was typed for', () => {
    vi.useFakeTimers();
    try {
      const target = renderStored();
      typeOpenAnswer(target, 'Typed for the first');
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

describe('question page — clearing a ranking', () => {
  /** A ranking opinion question that takes an open answer in one text field. */
  const RANKED: FakeQuestion = {
    ...question('q-rank'),
    objectType: OBJECT_TYPE.PreferenceOrderQuestion,
    customData: { allowOpen: true, disableMultilingual: true }
  };
  const RANKED_QUESTIONS = [RANKED, SECOND];
  const STORED = { value: ['a', 'b'], info: 'why' };
  const COMMENT = '[data-testid="contestant-questions-comment"]';
  const SAVE_REASON = '[data-testid="contestant-questions-save-reason"]';

  beforeEach(() => {
    getQuestion.mockImplementation((id: string) => {
      const found = RANKED_QUESTIONS.find((candidate) => candidate.id === id);
      if (!found) throw new Error(`Question with id ${id} not found`);
      return found;
    });
    // The store's draft, as the real store keeps it: the current answers are the saved ones with the draft over them.
    setAnswer.mockImplementation((id: string, answer: unknown) => {
      box.set({
        answers: { ...box.current.answers, [id]: answer as Box['answers'][string] },
        unsavedQuestionIds: [...new Set([...box.current.unsavedQuestionIds, id])],
        hasUnsaved: true
      });
    });
    resetAnswer.mockImplementation((id: string) => {
      const { [id]: _dropped, ...answers } = box.current.answers;
      const saved = box.current.savedAnswers[id];
      const unsavedQuestionIds = box.current.unsavedQuestionIds.filter((candidate) => candidate !== id);
      box.set({
        answers: saved === undefined ? answers : { ...answers, [id]: saved },
        unsavedQuestionIds,
        hasUnsaved: unsavedQuestionIds.length > 0
      });
    });
  });

  /** Mount the page of the ranking question, every other question answered unless `unanswered` says otherwise. */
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
    answerInput.props!.onChange({ value, question: RANKED });
    flushSync();
  }

  function commentOf(target: HTMLElement): HTMLTextAreaElement {
    const comment = target.querySelector<HTMLTextAreaElement>(COMMENT);
    expect(comment, 'the open answer should be rendered').not.toBeNull();
    return comment!;
  }

  /** Write an open answer into the field, as a change of the field hands it on. */
  function writeOpenAnswer(target: HTMLElement, text: string): void {
    const comment = commentOf(target);
    comment.value = text;
    comment.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
  }

  it('drafts the deletion of a stored ranking once it is emptied, and Save, reading "Save and Return", stores it and leads to the questions list', async () => {
    const target = renderRanked();

    rank([], false);

    expect(setAnswer).toHaveBeenCalledExactlyOnceWith(RANKED.id, null);
    const button = saveOf(target);
    expect(button.getAttribute('aria-disabled')).not.toBe('true');
    expect(button.disabled).toBe(false);
    expect(button.textContent).toContain(SAVE_AND_RETURN);
    expect(target.querySelector(SAVE_REASON)).toBeNull();
    expect(hasActiveNavigationGuard()).toBe(true);

    save.mockImplementation(async () => {
      box.current = {
        ...box.current,
        hasUnsaved: false,
        unsavedQuestionIds: [],
        answers: {},
        savedAnswers: {},
        unansweredOpinionQuestions: [RANKED]
      };
      return { type: 'success' };
    });
    const guardedAtNavigation: Array<boolean> = [];
    goto.mockImplementation(async () => {
      guardedAtNavigation.push(hasActiveNavigationGuard());
    });
    await pressSave(target);

    expect(save).toHaveBeenCalledTimes(1);
    expect(goto).toHaveBeenCalledExactlyOnceWith(LIST_ROUTE);
    // The deletion took the open answer with it, so the navigation that follows asks nothing.
    expect(guardedAtNavigation).toEqual([false]);
  });

  it('keeps showing the open answer of the deleted ranking, and Cancel restores the stored one', () => {
    const target = renderRanked();

    rank([], false);

    expect(commentOf(target).value).toBe('why');
    target.querySelector<HTMLButtonElement>('[data-testid="contestant-questions-cancel"]')!.click();
    flushSync();
    expect(resetUnsaved).toHaveBeenCalledWith({ keep: [] });
    expect(goto).toHaveBeenCalledWith(LIST_ROUTE);
  });

  it('holds an open answer typed after the deletion and stores it with the next valid ranking, whose save leads on as any answer', async () => {
    const target = renderRanked({ unansweredOpinionQuestions: [SECOND] });

    rank([], false);
    writeOpenAnswer(target, 'Because');

    expect(setAnswer).toHaveBeenCalledExactlyOnceWith(RANKED.id, null);
    expect(commentOf(target).value).toBe('Because');

    rank(['b', 'a'], true);

    expect(setAnswer).toHaveBeenLastCalledWith(RANKED.id, { value: ['b', 'a'], info: 'Because' });
    expect(saveOf(target).textContent).toContain(SAVE_AND_CONTINUE);
    storeOnSave(RANKED);
    await pressSave(target);
    expect(goto).toHaveBeenCalledExactlyOnceWith(`${QUESTION_ROUTE}/${SECOND.id}`);
  });

  it('drops the draft of an emptied ranking with no stored answer, and Save stays disabled asking for an answer', () => {
    const target = renderRanked({
      answers: { [RANKED.id]: { value: ['a'] } },
      savedAnswers: {},
      unsavedQuestionIds: [RANKED.id],
      hasUnsaved: true,
      unansweredOpinionQuestions: [RANKED]
    });

    rank([], false);

    expect(resetAnswer).toHaveBeenCalledWith(RANKED.id);
    expect(setAnswer).not.toHaveBeenCalled();
    expect(saveOf(target).getAttribute('aria-disabled')).toBe('true');
    expect(target.querySelector(SAVE_REASON)?.textContent?.trim()).toBe('contestantApp.questions.answerQuestionFirst');
  });

  it('holds an open answer written before a ranking and drafts it with the first valid one, which Save stores', async () => {
    const target = renderRanked({
      answers: { [RANKED.id]: { value: undefined } },
      savedAnswers: {},
      unansweredOpinionQuestions: [RANKED]
    });

    writeOpenAnswer(target, 'Because');
    expect(setAnswer).not.toHaveBeenCalled();
    rank(['a', 'b'], true);

    expect(setAnswer).toHaveBeenLastCalledWith(RANKED.id, { value: ['a', 'b'], info: 'Because' });
    storeOnSave(RANKED);
    await pressSave(target);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('stores the open answer of a stored, unchanged ranking as it is typed: added, changed and emptied', () => {
    saveAnswers.mockReturnValue(new Promise(() => undefined));
    const stored = { value: ['a', 'b'] };
    const target = renderRanked({ answers: { [RANKED.id]: stored }, savedAnswers: { [RANKED.id]: stored } });
    const comment = commentOf(target);

    for (const text of ['Because', 'Because of this', '']) {
      comment.value = text;
      comment.dispatchEvent(new Event('change', { bubbles: true }));
      flushSync();
      expect(setAnswer).toHaveBeenLastCalledWith(RANKED.id, { value: ['a', 'b'], info: text });
    }
    expect(saveAnswers).toHaveBeenCalledWith([RANKED.id]);
    expect(target.querySelector('[data-testid="contestant-autosave-status"]')).not.toBeNull();
  });

  it('keeps Save disabled for a ranking its bounds do not accept, says so beside it, and a press of it focuses the first enabled button of the answer', async () => {
    answerInput.markup = '<button disabled>Removed</button><button>Ranked first</button><button>Pool</button>';
    const target = renderRanked();

    rank(['a'], false);

    expect(saveOf(target).getAttribute('aria-disabled')).toBe('true');
    expect(target.querySelector(SAVE_REASON)?.textContent?.trim()).toBe('contestantApp.questions.selectionOutOfLimits');
    saveOf(target).click();
    await settle();
    expect(save).not.toHaveBeenCalled();
    expect(document.activeElement?.textContent).toBe('Ranked first');
  });

  it('focuses the checked input of the answer, not a button, on a press of the disabled Save when the answer holds inputs', async () => {
    answerInput.markup =
      '<button>Other</button><input type="radio" name="o" value="1" /><input type="radio" name="o" value="2" checked />';
    const target = renderRanked();

    rank(['a'], false);
    saveOf(target).click();
    await settle();

    expect((document.activeElement as HTMLInputElement | null)?.value).toBe('2');
  });
});

/**
 * The questions page of the Contestant App, mounted for real against a fake contestant context, with the real `MainContent`, `Button`, `AutosaveStatus` and autosave below it. The answer input and the open-answer field are stubs that record the props the page hands them, through which a case chooses an answer or types an open answer.
 *
 * What this file holds:
 *
 * 1. **Answering on the page.** Every question has an answering input, with the warning colour of its constraint asked for, and no button to edit an answer or to answer every question on one page. Each heading leads to the question's own page.
 * 2. **A chosen answer is stored at once,** over the answer the store holds, keeping its open answer, through one write of that question alone; a multiple-choice selection outside its limits, or a non-empty ranking its bounds do not accept, is not stored. An emptied ranking deletes the stored answer, holding its open answer.
 * 3. **The open answer.** It is stored as it is reported while the question has an answer, held while it has none and stored with the answer once one is chosen. Leaving while the page holds one asks first.
 * 4. **A refused write.** One refused because the entity changed elsewhere says so in the question's status line; one that is not stored while answers turn out to be locked shows the lock and takes the inputs away.
 * 5. **Answers locked.** The answers are shown without inputs.
 * 6. **Tracking.** Each stored write sends `contestantAnswer_saved` from the list; a write not stored sends nothing.
 * 7. **One by one or all at once.** The button that leads to the questions one by one is followed by a divider offering to answer them all on the page, and neither is shown when nothing is left to answer. A question's info is shown between its answer and its open answer.
 *
 * Messages are their keys, and a route is its name.
 */

import { log } from '@openvaa/app-shared';
import {
  DataRoot,
  MultipleChoiceCategoricalQuestion,
  OBJECT_TYPE,
  PreferenceOrderQuestion,
  QUESTION_TYPE
} from '@openvaa/data';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MIN_SAVING_MS } from '#contestant/components/autosaveStatus/index.ts';
import { fakeContestantContext } from '#lib/contexts/contestant/contestantContext.testUtils.svelte.ts';
import type { LocalizedAnswer } from '@openvaa/app-shared';

type FakeCategory = { id: string; name: string };
type FakeQuestion = {
  id: string;
  text: string;
  objectType: string;
  category: FakeCategory;
  customData: Record<string, unknown>;
  choices?: Array<{ id: string; label: string }>;
  ensureAnswer: (answer: unknown) => unknown;
  isAnswered?: (answer: { value: unknown }) => boolean;
  minSelections?: number | null;
  maxSelections?: number | null;
  effectiveMinSelections?: number;
  effectiveMaxSelections?: number;
};

type Box = {
  answersLocked: boolean;
  locale: string;
  answers: Record<string, LocalizedAnswer | null>;
  saved: Record<string, LocalizedAnswer>;
  blocks: Array<Array<FakeQuestion>>;
  unansweredOpinionQuestions: Array<FakeQuestion>;
  /** Whether the questions task leads on to a question to answer. */
  resume?: boolean;
};

const ECONOMY: FakeCategory = { id: 'qc-a', name: 'Economy' };
const ENVIRONMENT: FakeCategory = { id: 'qc-b', name: 'Environment' };

function question(id: string, category: FakeCategory, extra: Partial<FakeQuestion> = {}): FakeQuestion {
  return {
    id,
    text: `Question ${id}`,
    objectType: OBJECT_TYPE.SingleChoiceOrdinalQuestion,
    category,
    customData: { allowOpen: true },
    ensureAnswer: (answer) => answer,
    ...extra
  };
}

const A1 = question('a-1', ECONOMY);
const A2 = question('a-2', ECONOMY, { customData: {} });
const B1 = question('b-1', ENVIRONMENT);
/** The data model of B2, whose `isAnswered` and selection bounds the stub answers with. */
const B2_MODEL = new MultipleChoiceCategoricalQuestion({
  data: {
    id: 'b-2',
    type: QUESTION_TYPE.MultipleChoiceCategorical,
    name: 'Question b-2',
    categoryId: ENVIRONMENT.id,
    choices: ['p', 'q', 'r', 's'].map((id) => ({ id, label: id })),
    minSelections: 2,
    maxSelections: 3
  },
  root: new DataRoot()
});
/** A multiple-choice question that takes two or three of its four choices. */
const B2 = question('b-2', ENVIRONMENT, {
  objectType: OBJECT_TYPE.MultipleChoiceCategoricalQuestion,
  customData: {},
  choices: B2_MODEL.choices.map(({ id, label }) => ({ id, label })),
  isAnswered: (answer) => B2_MODEL.isAnswered(answer),
  minSelections: B2_MODEL.minSelections,
  maxSelections: B2_MODEL.maxSelections,
  effectiveMinSelections: B2_MODEL.effectiveMinSelections,
  effectiveMaxSelections: B2_MODEL.effectiveMaxSelections
});

const EMPTY_BOX: Box = {
  answersLocked: false,
  locale: 'en',
  answers: {},
  saved: {},
  blocks: [[A1, A2], [B1, B2], []],
  unansweredOpinionQuestions: [A1, A2, B1, B2]
};

const { writes, refreshAll, readAnswersLocked, track } = vi.hoisted(() => ({
  track: vi.fn(),
  writes: new Array<{ ids: ReadonlyArray<string>; resolve: (result: unknown) => void; reject: (e: unknown) => void }>(),
  refreshAll: vi.fn(),
  readAnswersLocked: vi.fn()
}));

const { context, box } = fakeContestantContext(EMPTY_BOX, (held) => ({
  track,
  translate: (value: unknown) => (typeof value === 'string' ? value : ''),
  appSettings: {
    contestantApp: { questions: { hideVideo: false } },
    elections: { showElectionTags: false },
    entities: {}
  },
  selectedElections: [],
  get taskState() {
    return {
      tasks: held.current.resume
        ? [{ id: 'questions', resume: { route: 'ContestantAppQuestion', questionId: 'a-1' } }]
        : [],
      allComplete: false
    };
  },
  unansweredRequiredInfoQuestions: [],
  get questionBlocks() {
    return { blocks: held.current.blocks };
  },
  get opinionQuestions() {
    return held.current.blocks.flat();
  },
  get unansweredOpinionQuestions() {
    return held.current.unansweredOpinionQuestions;
  },
  userData: {
    get current() {
      return { entity: { answers: held.current.answers } };
    },
    get savedEntityData() {
      return { answers: held.current.saved };
    },
    get unsavedQuestionIds() {
      return Object.keys(held.current.answers).filter(
        (id) => JSON.stringify(held.current.answers[id]) !== JSON.stringify(held.current.saved[id])
      );
    },
    setAnswer: vi.fn((id: string, answer: LocalizedAnswer | null) => {
      held.set({ answers: { ...held.current.answers, [id]: answer } });
    }),
    resetAnswer: vi.fn((id: string) => {
      const { [id]: _dropped, ...answers } = held.current.answers;
      held.set({ answers });
    }),
    answerSaver: () => (ids: ReadonlyArray<string>) =>
      new Promise((resolve, reject) => {
        writes.push({ ids, resolve, reject });
      })
  }
}));

vi.mock('#lib/contexts/contestant/index.ts', () => ({ getContestantContext: () => context }));
vi.mock('#lib/contexts/app/index.ts', async () => {
  const { getContestantContext } = await import('#lib/contexts/contestant/index.ts');
  const { asContestantAppContext } = await import('#lib/contexts/app/contestantAppContext.testUtils.ts');
  return { getAppContext: () => asContestantAppContext(getContestantContext()) };
});
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    locale: 'en',
    locales: ['en'],
    t: (key: string) => key,
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));
vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({
    video: { hasContent: false },
    setRouteTitle: () => undefined,
    pageStyles: { use: () => undefined }
  })
}));
vi.mock('$app/navigation', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  refreshAll
}));
vi.mock('#lib/contestant/utils/readAnswersLocked.ts', () => ({ readAnswersLocked }));

/** The props the page handed each answer input, by its question's id. */
type InputProps = {
  question: FakeQuestion;
  mode: string;
  answer: unknown;
  warnUnmetConstraint?: boolean;
  onChange?: (change: { value: unknown; question: unknown }) => void;
};
/** The props the page handed each open-answer field, by its id. */
type FieldProps = { id: string; label: string; value: unknown; onChange: (value: unknown) => void };
const { inputs, fields } = vi.hoisted(() => ({
  inputs: new Map<string, InputProps>(),
  fields: new Map<string, FieldProps>()
}));
vi.mock('#lib/components/questions/index.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  OpinionQuestionInput: (_anchor: unknown, props: InputProps) => {
    inputs.set(props.question.id, props);
  }
}));
/** The leave guard's `active` the page last handed `PreventNavigation`. */
const guard = vi.hoisted(() => ({ active: (() => false) as () => boolean }));
vi.mock('#lib/components/preventNavigation/index.ts', () => ({
  PreventNavigation: (_anchor: unknown, props: { active: () => boolean }) => {
    guard.active = props.active;
  }
}));
vi.mock('#contestant/components/openAnswerField/index.ts', () => ({
  OpenAnswerField: (_anchor: unknown, props: FieldProps) => {
    fields.set(props.id.replace('contestant-questions-comment-', ''), props);
  }
}));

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

const CARD = '[data-testid="contestant-questions-card"]';
const LOCKED = '[data-testid="contestant-answers-locked-warning"]';

let teardown: Array<() => void> = [];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  vi.spyOn(log, 'error').mockImplementation(() => undefined);
  readAnswersLocked.mockResolvedValue(false);
  refreshAll.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  inputs.clear();
  fields.clear();
  writes.length = 0;
  box.current = EMPTY_BOX;
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

function render(state: Partial<Box> = {}): HTMLElement {
  box.current = { ...EMPTY_BOX, ...state };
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

async function settle(): Promise<void> {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
  flushSync();
}

/** Let the status lines' least time of "Saving…" run out, so that they show the state that followed. */
function afterSavingShown(): void {
  vi.advanceTimersByTime(MIN_SAVING_MS);
  flushSync();
}

/** The text of the status line of a question's card. */
function statusOf(target: HTMLElement, questionId: string): HTMLElement {
  const card = [...target.querySelectorAll<HTMLElement>(CARD)].find(
    (c) => c.querySelector('h3')?.textContent?.trim() === `Question ${questionId}`
  )!;
  return card.querySelector<HTMLElement>('[data-testid="contestant-autosave-status"]')!;
}

describe('the questions page', () => {
  it('shows every question with an answering input and a heading leading to its own page, and no edit or answer-all button', () => {
    const target = render({ unansweredOpinionQuestions: [A2, B1] });
    const cards = [...target.querySelectorAll<HTMLElement>(CARD)];
    expect(cards.map((card) => card.querySelector('h3')?.textContent?.trim())).toEqual([
      'Question a-1',
      'Question a-2',
      'Question b-1',
      'Question b-2'
    ]);
    expect(cards[0].querySelector('h3 a')?.getAttribute('href')).toBe('/route/ContestantAppQuestion');
    expect([...inputs.keys()]).toEqual(['a-1', 'a-2', 'b-1', 'b-2']);
    expect([...inputs.values()].every((props) => props.mode === 'answer' && props.warnUnmetConstraint)).toBe(true);
    expect(target.querySelector('[data-testid="contestant-questions-card-action"]')).toBeNull();
    expect(target.querySelector('[data-testid="contestant-questions-answer-all"]')).toBeNull();
  });

  it('renders the list also while no question is answered, with an always rendered status line per question', () => {
    const target = render();
    expect(target.querySelectorAll(CARD)).toHaveLength(4);
    for (const id of ['a-1', 'a-2', 'b-1', 'b-2']) {
      const line = statusOf(target, id);
      expect(line.getAttribute('role')).toBe('status');
      expect(line.textContent?.trim()).toBe('');
    }
  });

  it('stores a chosen answer at once over the answer the store holds, keeping its open answer, in a write of that question alone', async () => {
    const stored = { value: '1', info: { en: 'Why' } } as LocalizedAnswer;
    const target = render({ answers: { 'a-1': stored }, saved: { 'a-1': stored } });
    inputs.get('a-1')!.onChange!({ value: '4', question: A1 });
    flushSync();
    expect(context.userData.setAnswer).toHaveBeenCalledWith('a-1', { value: '4', info: { en: 'Why' } });
    expect(writes.map((w) => w.ids)).toEqual([['a-1']]);
    expect(statusOf(target, 'a-1').dataset.status).toBe('saving');
    writes[0].resolve({ type: 'success' });
    await settle();
    expect(statusOf(target, 'a-1').dataset.status).toBe('saving');
    afterSavingShown();
    expect(statusOf(target, 'a-1').dataset.status).toBe('saved');
  });

  it('does not store a multiple-choice selection outside its limits, and stores it once inside them', () => {
    render();
    inputs.get('b-2')!.onChange!({ value: ['p'], question: B2 });
    expect(writes).toHaveLength(0);
    inputs.get('b-2')!.onChange!({ value: ['p', 'q', 'r', 's'], question: B2 });
    expect(writes).toHaveLength(0);
    inputs.get('b-2')!.onChange!({ value: ['p', 'q'], question: B2 });
    expect(context.userData.setAnswer).toHaveBeenCalledWith('b-2', { value: ['p', 'q'] });
    expect(writes.map((w) => w.ids)).toEqual([['b-2']]);
  });

  describe('a ranking', () => {
    /** The ranking card the page shows, a stub like every other question. */
    const R1 = question('r-1', ENVIRONMENT);
    /** A ranking question as its input reports it, taking two or three of its four choices. */
    function rankingQuestion(customData: Record<string, unknown>): PreferenceOrderQuestion {
      return new PreferenceOrderQuestion({
        data: {
          id: 'r-1',
          type: QUESTION_TYPE.PreferenceOrder,
          name: 'Ranking',
          categoryId: ENVIRONMENT.id,
          choices: ['p', 'q', 'r', 's'].map((id) => ({ id, label: id })),
          minSelections: 2,
          maxSelections: 3,
          customData
        },
        root: new DataRoot()
      });
    }
    const ranking = rankingQuestion({ allowOpen: true });
    const STORED = { value: ['p', 'q'], info: 'why' } as unknown as LocalizedAnswer;

    function renderRanking(state: Partial<Box> = {}): HTMLElement {
      return render({ blocks: [[R1]], unansweredOpinionQuestions: [R1], ...state });
    }

    function rank(value: Array<string>, question: PreferenceOrderQuestion = ranking): void {
      inputs.get('r-1')!.onChange!({ value, question });
      flushSync();
    }

    it('does not store a non-empty ranking its bounds do not accept, and stores it once they do', () => {
      renderRanking();
      rank(['p']);
      rank(['p', 'q', 'r', 's']);
      expect(writes).toHaveLength(0);
      expect(guard.active()).toBe(true);
      rank(['q', 'p']);
      expect(context.userData.setAnswer).toHaveBeenCalledWith('r-1', { value: ['q', 'p'] });
      expect(writes.map((w) => w.ids)).toEqual([['r-1']]);
      expect(guard.active()).toBe(false);
    });

    it('deletes the stored answer once the ranking is emptied, in a write of that question alone, and holds its open answer', () => {
      const target = renderRanking({ answers: { 'r-1': STORED }, saved: { 'r-1': STORED } });
      rank(['p']);
      rank([]);
      expect(context.userData.setAnswer).toHaveBeenLastCalledWith('r-1', null);
      expect(writes.map((w) => w.ids)).toEqual([['r-1']]);
      expect(statusOf(target, 'r-1').dataset.status).toBe('saving');
      expect(fields.get('r-1')!.value).toBe('why');
      expect(guard.active()).toBe(true);
    });

    it('holds nothing once a stored ranking without an open answer is emptied, an earlier out-of-bounds one included', () => {
      const stored = { value: ['p', 'q'] } as unknown as LocalizedAnswer;
      renderRanking({ answers: { 'r-1': stored }, saved: { 'r-1': stored } });
      rank(['p']);
      expect(guard.active()).toBe(true);
      rank([]);
      expect(writes.map((w) => w.ids)).toEqual([['r-1']]);
      expect(guard.active()).toBe(false);
    });

    it('stores the held open answer with the next valid ranking after a deletion', () => {
      renderRanking({ answers: { 'r-1': STORED }, saved: { 'r-1': STORED } });
      rank([]);
      expect(writes.map((w) => w.ids)).toEqual([['r-1']]);
      rank(['q', 'r']);
      expect(context.userData.setAnswer).toHaveBeenLastCalledWith('r-1', { value: ['q', 'r'], info: 'why' });
      expect(guard.active()).toBe(false);
    });

    it('drops the draft and writes nothing when an emptied ranking has no stored answer and no write staged', () => {
      renderRanking();
      rank(['p']);
      rank([]);
      expect(context.userData.resetAnswer).toHaveBeenCalledWith('r-1');
      expect(context.userData.setAnswer).not.toHaveBeenCalled();
      expect(writes).toHaveLength(0);
      expect(guard.active()).toBe(false);
    });

    it('holds no open answer of an emptied ranking that takes none, and stores the next ranking without it', () => {
      const closed = rankingQuestion({});
      renderRanking({ blocks: [[{ ...R1, customData: {} }]], answers: { 'r-1': STORED }, saved: { 'r-1': STORED } });
      rank([], closed);
      expect(writes.map((w) => w.ids)).toEqual([['r-1']]);
      expect(guard.active()).toBe(false);
      rank(['q', 'r'], closed);
      expect(context.userData.setAnswer).toHaveBeenLastCalledWith('r-1', { value: ['q', 'r'] });
    });

    it('stages the deletion when a ranking is emptied while its first write is still running', async () => {
      renderRanking();
      rank(['q', 'p']);
      rank([]);
      expect(context.userData.setAnswer).toHaveBeenLastCalledWith('r-1', null);
      expect(context.userData.resetAnswer).not.toHaveBeenCalled();
      writes[0].resolve({ type: 'success' });
      await settle();
      expect(writes.map((w) => w.ids)).toEqual([['r-1'], ['r-1']]);
    });
  });

  describe('the open answer of a ranking', () => {
    const R1 = question('r-1', ENVIRONMENT);
    const ranking = new PreferenceOrderQuestion({
      data: {
        id: 'r-1',
        type: QUESTION_TYPE.PreferenceOrder,
        name: 'Ranking',
        categoryId: ENVIRONMENT.id,
        choices: ['p', 'q', 'r', 's'].map((id) => ({ id, label: id })),
        minSelections: 2,
        maxSelections: 3
      },
      root: new DataRoot()
    });

    it('holds an open answer written before a ranking, and stores it with the first valid ranking', () => {
      render({ blocks: [[R1]], unansweredOpinionQuestions: [R1] });
      fields.get('r-1')!.onChange('why');
      flushSync();
      inputs.get('r-1')!.onChange!({ value: ['p'], question: ranking });
      flushSync();
      expect(writes).toHaveLength(0);
      expect(fields.get('r-1')!.value).toBe('why');
      inputs.get('r-1')!.onChange!({ value: ['q', 'p'], question: ranking });
      expect(context.userData.setAnswer).toHaveBeenCalledExactlyOnceWith('r-1', { value: ['q', 'p'], info: 'why' });
      expect(writes.map((w) => w.ids)).toEqual([['r-1']]);
      expect(guard.active()).toBe(false);
    });
  });

  it('does not store an emptied multiple-choice selection, and holds it as outside its limits', () => {
    render();
    inputs.get('b-2')!.onChange!({ value: [], question: B2 });
    flushSync();
    expect(writes).toHaveLength(0);
    expect(context.userData.setAnswer).not.toHaveBeenCalled();
    expect(guard.active()).toBe(true);
  });

  it('offers an open-answer field only for a question that takes one, labelled with the open answer prompt', () => {
    render();
    expect([...fields.keys()]).toEqual(['a-1', 'b-1']);
    expect(fields.get('a-1')!.label).toBe('contestantApp.questions.openAnswerPrompt');
  });

  it('stores an open answer as it is reported while the question has an answer', () => {
    const stored = { value: '1' } as LocalizedAnswer;
    render({ answers: { 'a-1': stored }, saved: { 'a-1': stored } });
    fields.get('a-1')!.onChange({ en: 'Because' });
    expect(context.userData.setAnswer).toHaveBeenCalledWith('a-1', { value: '1', info: { en: 'Because' } });
    expect(writes.map((w) => w.ids)).toEqual([['a-1']]);
  });

  it('holds an open answer written before an answer is chosen, and stores it with the answer', () => {
    render();
    fields.get('a-1')!.onChange({ en: 'Because' });
    flushSync();
    expect(writes).toHaveLength(0);
    expect(fields.get('a-1')!.value).toEqual({ en: 'Because' });
    inputs.get('a-1')!.onChange!({ value: '2', question: A1 });
    expect(context.userData.setAnswer).toHaveBeenCalledWith('a-1', { value: '2', info: { en: 'Because' } });
    expect(writes.map((w) => w.ids)).toEqual([['a-1']]);
  });

  it('says that the data changed elsewhere in the status line when a write is refused as changed, with a button that saves again', async () => {
    const target = render();
    inputs.get('a-1')!.onChange!({ value: '3', question: A1 });
    writes[0].resolve({ type: 'changed' });
    await settle();
    afterSavingShown();
    expect(statusOf(target, 'a-1').textContent).toContain('contestantApp.common.autosave.changed');
    expect(readAnswersLocked).not.toHaveBeenCalled();
    target.querySelector<HTMLButtonElement>('[data-testid="contestant-autosave-save-again"]')!.click();
    await settle();
    expect(writes.map((w) => w.ids)).toEqual([['a-1'], ['a-1']]);
  });

  it('says that an answer is outside its limit in the status line, without a button that saves again', async () => {
    const target = render();
    inputs.get('a-1')!.onChange!({ value: '3', question: A1 });
    writes[0].resolve({ type: 'answerOutsideLimit', questionId: 'a-1' });
    await settle();
    afterSavingShown();
    expect(statusOf(target, 'a-1').textContent).toContain('contestantApp.common.answerOutsideLimit');
    expect(target.querySelector('[data-testid="contestant-autosave-save-again"]')).toBeNull();
    expect(readAnswersLocked).not.toHaveBeenCalled();
    expect(writes).toHaveLength(1);
  });

  it('sends contestantAnswer_saved from the list for each stored write, and nothing for a write not stored', async () => {
    const stored = { value: '1' } as LocalizedAnswer;
    render({ answers: { 'a-1': stored }, saved: { 'a-1': stored } });
    inputs.get('a-1')!.onChange!({ value: '4', question: A1 });
    writes[0].resolve({ type: 'success' });
    await settle();
    expect(track.mock.calls).toEqual([['contestantAnswer_saved', { from: 'list' }]]);

    fields.get('a-1')!.onChange({ en: 'Because' });
    writes[1].resolve({ type: 'failure' });
    await settle();
    inputs.get('b-1')!.onChange!({ value: '2', question: B1 });
    writes[2].resolve({ type: 'changed' });
    await settle();
    expect(track).toHaveBeenCalledTimes(1);
  });

  it('says a failed write failed while answers are not locked', async () => {
    const target = render();
    inputs.get('a-1')!.onChange!({ value: '3', question: A1 });
    writes[0].resolve({ type: 'failure' });
    await settle();
    afterSavingShown();
    expect(readAnswersLocked).toHaveBeenCalledTimes(1);
    expect(statusOf(target, 'a-1').textContent).toContain('contestantApp.common.autosave.failed');
    expect(target.querySelector(LOCKED)).toBeNull();
  });

  it('shows the lock and takes the inputs away when a write is not stored and answers turn out to be locked', async () => {
    readAnswersLocked.mockResolvedValue(true);
    const target = render();
    inputs.get('a-1')!.onChange!({ value: '3', question: A1 });
    inputs.clear();
    writes[0].resolve({ type: 'failure' });
    await settle();
    await settle();
    expect(refreshAll).toHaveBeenCalled();
    expect(target.querySelector(LOCKED)).not.toBeNull();
    expect(target.querySelector('[data-testid="contestant-autosave-status"]')).toBeNull();
  });

  it('shows the saved answers without inputs while answers are locked', () => {
    const target = render({
      answersLocked: true,
      saved: { 'a-1': { value: '1', info: 'Because' } as unknown as LocalizedAnswer },
      unansweredOpinionQuestions: [A2, B1, B2]
    });
    expect([...inputs.values()].map((props) => [props.question.id, props.mode])).toEqual([['a-1', 'display']]);
    expect(fields.size).toBe(0);
    expect(target.querySelector(LOCKED)).not.toBeNull();
    expect(target.textContent).toContain('Because');
  });

  it('offers answering one by one, followed by the divider, while a question is left to answer', () => {
    const cases: Array<[Partial<Box>, string]> = [
      [{ resume: true }, 'contestant-questions-start'],
      [{ resume: true, unansweredOpinionQuestions: [A2, B1] }, 'contestant-questions-continue']
    ];
    for (const [state, button] of cases) {
      const target = render(state);
      const intro = target.querySelector<HTMLElement>('[data-testid="contestant-questions-intro"]')!;
      const shown = intro.querySelector(`[data-testid="${button}"]`);
      const divider = intro.querySelector('[data-testid="contestant-questions-or"]');
      expect(shown).not.toBeNull();
      expect(divider?.textContent?.trim()).toBe('contestantApp.questions.orAnswerAllInOneGo');
      expect(shown!.compareDocumentPosition(divider!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it('shows no divider when nothing is left to answer', () => {
    const target = render({ resume: false, unansweredOpinionQuestions: [] });
    expect(target.querySelector('[data-testid="contestant-questions-or"]')).toBeNull();
  });

  it('shows a question’s info, and none for a question without info', () => {
    const withInfo = question('c-1', ECONOMY, { info: 'Some background' } as Partial<FakeQuestion>);
    const target = render({ blocks: [[withInfo, A2]], unansweredOpinionQuestions: [withInfo, A2] });
    const cards = [...target.querySelectorAll<HTMLElement>(CARD)];
    expect(cards[0].textContent).toContain('common.readMore');
    expect(cards[1].textContent).not.toContain('common.readMore');
  });
});

/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { followForwards, showsAsked } from '#lib/flow/index.ts';
import { availability, categoriesChosen, placeResults, resolve, steps, suggest } from './controller';
import { ASKABLE_VIEWS, isAnsweringView, isLocatedView } from './views';
import type { QuestionFact, ResultsFact, StepFact, VoterFacts, VoterSettings } from './facts';
import type { AskableView, Intent } from './views';

const SETTINGS: VoterSettings = {
  closed: false,
  skipIntro: false,
  asksSavingBeforeQuestions: false,
  showQuestionsIntro: true,
  showCategoryIntros: false,
  allowCategorySkip: false,
  minimumAnswers: 1,
  bookmarks: true,
  comparison: true,
  showAllNominations: true
};

function q(id: string, categoryId: string, answered = false): QuestionFact {
  return { id, categoryId, answered };
}

/** Two categories of two questions, all chosen. */
const BLOCKS = [
  [q('a1', 'a'), q('a2', 'a')],
  [q('b1', 'b'), q('b2', 'b')]
];

/** A voter whose selection is made and whose data is read. */
function located(over: Omit<Partial<VoterFacts>, 'settings'> & { settings?: Partial<VoterSettings> } = {}): VoterFacts {
  return {
    selection: { first: 'elections', elections: 'chosen', constituencies: 'chosen' },
    visit: 'admitted',
    data: 'ready',
    savingChosen: false,
    questions: { all: BLOCKS.flat(), blocks: BLOCKS, chosenCategories: 2 },
    resultsAvailable: false,
    bookmarkCount: 0,
    ...over,
    settings: { ...SETTINGS, ...over.settings }
  };
}

function shownFor(facts: VoterFacts, intent: Intent) {
  const { view, unmet, forwarded, pending, via } = resolve(facts, intent);
  return { view, unmet, forwarded, pending, via };
}

describe('a closed project', () => {
  it('shows the maintenance page in place of every view', () => {
    for (const view of ASKABLE_VIEWS)
      expect(resolve(located({ settings: { closed: true } }), { view })).toMatchObject({
        view: 'maintenance',
        unmet: 'projectOpen',
        forwarded: false
      });
  });
});

describe('a view the project does not offer', () => {
  it('leads to the front page for the list of all nominations', () => {
    expect(resolve(located({ settings: { showAllNominations: false } }), { view: 'nominations' })).toMatchObject({
      view: 'home',
      unmet: 'nominationsOn',
      via: { view: 'home' }
    });
  });

  it('leads to the results for the saved list and the comparison', () => {
    const off = located({ settings: { bookmarks: false } });
    expect(resolve(off, { view: 'bookmarks' })).toMatchObject({ view: 'results', unmet: 'bookmarksOn' });
    expect(resolve(off, { view: 'comparison' })).toMatchObject({ view: 'results', unmet: 'bookmarksOn' });
    expect(resolve(located({ settings: { comparison: false } }), { view: 'comparison' })).toMatchObject({
      view: 'results',
      unmet: 'comparisonOn'
    });
  });
});

describe('a step of the selection', () => {
  it.each<[StepFact, ReturnType<typeof shownFor>]>([
    ['show', { view: 'elections', unmet: undefined, forwarded: false, pending: undefined, via: undefined }],
    [
      'other',
      {
        view: 'constituencies',
        unmet: 'stepInOrder',
        forwarded: true,
        pending: 'steps',
        via: { view: 'constituencies' }
      }
    ]
  ])('does what the order of the selection says: %s', (step, expected) => {
    expect(shownFor(located({ steps: { elections: step } }), { view: 'elections' })).toEqual(expected);
  });

  it('leads to the questions when nothing is left to choose', () => {
    expect(resolve(located({ steps: { constituencies: 'done' } }), { view: 'constituencies' })).toMatchObject({
      view: 'questionsIntro',
      unmet: 'choiceLeft',
      via: { view: 'questionsIntro' }
    });
  });

  it('waits for its outcome', () => {
    expect(resolve(located(), { view: 'elections' })).toMatchObject({ view: 'elections', pending: 'steps' });
  });
});

describe('a view that needs the selection', () => {
  const views = ASKABLE_VIEWS.filter(isLocatedView);

  it('shows the step that is needed in its place, the first step first', () => {
    for (const view of views) {
      const both = { elections: 'needed', constituencies: 'needed' } as const;
      expect(resolve(located({ selection: { first: 'elections', ...both } }), { view })).toMatchObject({
        view: 'elections',
        unmet: 'electionsSettled',
        forwarded: false
      });
      expect(resolve(located({ selection: { first: 'constituencies', ...both } }), { view })).toMatchObject({
        view: 'constituencies',
        unmet: 'constituenciesSettled'
      });
      expect(
        resolve(located({ selection: { first: 'elections', elections: 'implied', constituencies: 'needed' } }), {
          view
        })
      ).toMatchObject({ view: 'constituencies', unmet: 'constituenciesSettled' });
    }
  });

  it('waits while the selection, the visit or the data is not read', () => {
    expect(resolve(located({ selection: undefined }), { view: 'results' }).pending).toBe('selection');
    expect(resolve(located({ visit: undefined }), { view: 'results' }).pending).toBe('visit');
    expect(resolve(located({ data: undefined }), { view: 'results' }).pending).toBe('data');
  });

  it('says that the project is full, or that the data could not be read, before anything else is known', () => {
    expect(resolve(located({ visit: 'full', data: undefined }), { view: 'results' })).toMatchObject({
      view: 'full',
      unmet: 'visitAdmitted'
    });
    expect(resolve(located({ visit: undefined, data: 'error' }), { view: 'bookmarks' })).toMatchObject({
      view: 'loadError',
      unmet: 'dataReady'
    });
  });
});

describe('the views of answering', () => {
  const views = ASKABLE_VIEWS.filter(isAnsweringView);

  it('say that there are no questions', () => {
    const none = located({ questions: { all: [], blocks: [], chosenCategories: 0 } });
    for (const view of views) expect(resolve(none, { view })).toMatchObject({ view: 'noQuestions' });
    // Asked where to keep answers only when there is something to answer.
    expect(
      resolve({ ...none, settings: { ...SETTINGS, asksSavingBeforeQuestions: true } }, { view: 'question' }).view
    ).toBe('noQuestions');
  });

  it('ask where the answers are kept first, where the project asks before the questions', () => {
    const asks = located({ settings: { asksSavingBeforeQuestions: true } });
    for (const view of views)
      expect(resolve(asks, { view })).toMatchObject({ view: 'answerSaving', unmet: 'savingDecided', forwarded: false });
    expect(resolve({ ...asks, savingChosen: true }, { view: 'questionsIntro' }).view).toBe('questionsIntro');
    expect(resolve(asks, { view: 'results' }).view).toBe('results');
  });

  it('lead from an introduction the project does not show to where the answering starts', () => {
    expect(resolve(located({ settings: { showQuestionsIntro: false } }), { view: 'questionsIntro' })).toMatchObject({
      view: 'question',
      questionId: 'a1',
      unmet: 'introShown',
      via: { view: 'question' }
    });
    expect(
      resolve(located({ settings: { showQuestionsIntro: false, showCategoryIntros: true } }), {
        view: 'questionsIntro'
      })
    ).toMatchObject({ view: 'categoryIntro', categoryId: 'a', via: { view: 'categoryIntro', categoryId: 'a' } });
    expect(resolve(located(), { view: 'categoryIntro', categoryId: 'b' })).toMatchObject({
      view: 'question',
      questionId: 'b1',
      unmet: 'categoryIntrosShown'
    });
  });

  it('show the first question for a question asked without an id', () => {
    expect(resolve(located(), { view: 'question' })).toMatchObject({ view: 'question', questionId: 'a1' });
  });

  it('say that a question does not exist, and lead from one outside the chosen categories to the introduction', () => {
    expect(resolve(located(), { view: 'question', questionId: 'zz' })).toMatchObject({
      view: 'notFound',
      unmet: 'questionKnown'
    });
    const onlyA = located({ questions: { all: BLOCKS.flat(), blocks: [BLOCKS[0]], chosenCategories: 1 } });
    expect(resolve(onlyA, { view: 'question', questionId: 'b1' })).toMatchObject({
      view: 'questionsIntro',
      unmet: 'questionChosen'
    });
  });
});

describe('the place within the results', () => {
  const E1 = { id: 'e1', listed: true, tabs: ['candidate', 'organization'] } as const;
  const E2 = { id: 'e2', listed: true, tabs: ['organization'] } as const;
  const EMPTY = { id: 'e3', listed: false, tabs: [] } as const;

  function placed(intent: Intent | undefined, results: ResultsFact | undefined) {
    return placeResults(intent, results);
  }

  it('is the election the address names and its list, the first list where the address names none', () => {
    const results = { chosen: ['e1', 'e2'], elections: [E1, E2] };
    expect(placed({ view: 'results', electionId: 'e1' }, results)).toEqual({
      place: { electionId: 'e1', tab: 'candidate' }
    });
    expect(placed({ view: 'results', electionId: 'e1', tab: 'organization' }, results).place.tab).toBe('organization');
    expect(placed({ view: 'results', electionId: 'e2', tab: 'candidate' }, results).place.tab).toBe('organization');
  });

  it('is the only election with a list where the address names none, and no election where several have one', () => {
    expect(placed({ view: 'results' }, { chosen: [], elections: [E1, EMPTY] }).place).toEqual({
      electionId: 'e1',
      tab: 'candidate'
    });
    expect(placed({ view: 'results' }, { chosen: ['e1', 'e2'], elections: [E1, E2] })).toEqual({ place: {} });
    expect(placed({ view: 'results' }, { chosen: ['e3'], elections: [EMPTY] }).place).toEqual({});
  });

  it('is the place the results would open at, at any other view and before anything is read', () => {
    expect(placed({ view: 'question' }, { chosen: [], elections: [E1] }).place).toEqual({
      electionId: 'e1',
      tab: 'candidate'
    });
    expect(placed(undefined, undefined)).toEqual({ place: {} });
    expect(placed({ view: 'results', electionId: 'e1', tab: 'candidate' }, undefined)).toEqual({
      place: { electionId: 'e1', tab: undefined }
    });
  });

  it('corrects an address that names an election the voter did not choose, and adds the only chosen one', () => {
    expect(
      placed({ view: 'results', electionId: 'stale' }, { chosen: ['e1', 'e2'], elections: [E1, E2] }).corrected
    ).toEqual({ view: 'results' });
    expect(placed({ view: 'results' }, { chosen: ['e1'], elections: [E1] }).corrected).toEqual({
      view: 'results',
      electionId: 'e1'
    });
    // The corrected address is corrected no further.
    expect(
      placed({ view: 'results', electionId: 'e1' }, { chosen: ['e1'], elections: [E1] }).corrected
    ).toBeUndefined();
    // With no election chosen, the only one is implied and stays out of the address.
    expect(placed({ view: 'results' }, { chosen: [], elections: [E1] }).corrected).toBeUndefined();
    expect(placed({ view: 'results', electionId: 'other' }, { chosen: [], elections: [E1] }).corrected).toBeUndefined();
  });

  it('leaves an address with open details as it is, and keeps the election it names', () => {
    const entity = { type: 'candidate', id: 'x' } as const;
    expect(placed({ view: 'results', electionId: 'stale', entity }, { chosen: ['e1'], elections: [E1] })).toEqual({
      place: { electionId: 'stale', tab: undefined, entity }
    });
    expect(placed({ view: 'results', entity }, { chosen: ['e1'], elections: [E1] }).corrected).toBeUndefined();
  });

  it('takes half-named details out of the address, and never adds a list', () => {
    expect(
      placed(
        { view: 'results', electionId: 'e1', tab: 'candidate', malformed: 'details' },
        { chosen: ['e1'], elections: [E1] }
      ).corrected
    ).toEqual({ view: 'results', electionId: 'e1', tab: 'candidate' });
    expect(
      placed({ view: 'results', electionId: 'e1', malformed: 'details' }, { chosen: ['e1'], elections: [E1] }).corrected
    ).toEqual({ view: 'results', electionId: 'e1' });
  });

  it('shows that the address is not found for a last segment that names nothing', () => {
    expect(shownFor(located(), { view: 'results', electionId: 'e1', malformed: 'segment' })).toMatchObject({
      view: 'notFound',
      unmet: 'addressKnown'
    });
    expect(
      placed({ view: 'results', malformed: 'segment' }, { chosen: ['e1'], elections: [E1] }).corrected
    ).toBeUndefined();
  });
});

describe('the steps', () => {
  it('start from the front page at the introduction, or at the first step of the selection', () => {
    expect(steps(located(), { view: 'home' }).next).toEqual({ intent: { view: 'intro' }, label: 'start' });
    expect(steps(located({ settings: { skipIntro: true } }), { view: 'home' }).next?.intent).toEqual({
      view: 'elections'
    });
    const constituenciesFirst = located({
      selection: { first: 'constituencies', elections: 'needed', constituencies: 'needed' }
    });
    expect(steps(constituenciesFirst, { view: 'intro' }).next).toEqual({
      intent: { view: 'constituencies' },
      label: 'continue'
    });
  });

  it('lead from one step of the selection to the other, and on to the questions once it is made', () => {
    const open = { elections: 'show', constituencies: 'show' } as const;
    const none = { first: 'elections', elections: 'needed', constituencies: 'needed' } as const;
    expect(steps(located({ selection: none, steps: open }), { view: 'elections' }).next).toEqual({
      intent: { view: 'constituencies' },
      label: 'continue',
      blockedBy: 'electionsSettled'
    });
    const half = located({ selection: { ...none, elections: 'chosen' }, steps: open });
    expect(steps(half, { view: 'elections' }).next).toEqual({ intent: { view: 'constituencies' }, label: 'continue' });
    expect(steps(half, { view: 'constituencies' }).next?.blockedBy).toBe('constituenciesSettled');
    expect(steps(located({ steps: open }), { view: 'constituencies' }).next).toEqual({
      intent: { view: 'questionsIntro' },
      label: 'continue'
    });
    const implied = located({ steps: { ...open, constituencies: 'done' } });
    expect(steps(implied, { view: 'elections' }).next?.intent).toEqual({ view: 'questionsIntro' });
  });

  it('start the answering once enough categories are chosen', () => {
    expect(steps(located(), { view: 'questionsIntro' }).next).toEqual({ intent: { view: 'question' }, label: 'start' });
    const few = located({
      settings: { minimumAnswers: 3 },
      questions: { all: BLOCKS.flat(), blocks: [BLOCKS[0]], chosenCategories: 1 }
    });
    expect(categoriesChosen(few)).toBe(false);
    expect(steps(few, { view: 'questionsIntro' }).next?.blockedBy).toBe('categoriesChosen');
    const none = located({ questions: { all: BLOCKS.flat(), blocks: BLOCKS, chosenCategories: 0 } });
    expect(steps(none, { view: 'questionsIntro' }).next?.blockedBy).toBe('categoriesChosen');
  });

  it('lead through the questions, with a category’s introduction on the way forward only', () => {
    const intros = located({ settings: { showCategoryIntros: true } });
    expect(steps(intros, { view: 'question', questionId: 'a1' })).toEqual({
      next: { intent: { view: 'question', questionId: 'a2' }, label: 'skip' },
      previous: { intent: { view: 'questionsIntro' }, label: 'back' }
    });
    expect(steps(intros, { view: 'question', questionId: 'a2' }).next?.intent).toEqual({
      view: 'categoryIntro',
      categoryId: 'b'
    });
    expect(steps(intros, { view: 'question', questionId: 'b1' }).previous).toEqual({
      intent: { view: 'question', questionId: 'a2' },
      label: 'previous'
    });
    expect(steps(located(), { view: 'question', questionId: 'a2' }).next?.intent).toEqual({
      view: 'question',
      questionId: 'b1'
    });
  });

  it('end at the results, and say so once the last question is answered', () => {
    expect(steps(located(), { view: 'question', questionId: 'b2' }).next).toEqual({
      intent: { view: 'results' },
      label: 'skip'
    });
    const answered = [[q('a1', 'a', true)]];
    const facts = located({ questions: { all: answered.flat(), blocks: answered, chosenCategories: 1 } });
    expect(steps(facts, { view: 'question' }).next).toEqual({ intent: { view: 'results' }, label: 'results' });
  });

  it('lead back from the first question to what came before the questions', () => {
    function back(settings: Partial<VoterSettings>) {
      return steps(located({ settings }), { view: 'question', questionId: 'a1' }).previous?.intent.view;
    }
    expect(back({})).toBe('questionsIntro');
    expect(back({ showQuestionsIntro: false })).toBe('intro');
    expect(back({ showQuestionsIntro: false, skipIntro: true })).toBe('home');
  });

  it('lead from a category’s introduction to its first question, and past it where the project allows', () => {
    const skips = located({ settings: { showCategoryIntros: true, allowCategorySkip: true } });
    expect(steps(skips, { view: 'categoryIntro', categoryId: 'a' })).toEqual({
      next: { intent: { view: 'question', questionId: 'a1' }, label: 'continue' },
      skip: { intent: { view: 'categoryIntro', categoryId: 'b' }, label: 'skipCategory' }
    });
    expect(steps(skips, { view: 'categoryIntro', categoryId: 'b' }).skip).toEqual({
      intent: { view: 'results' },
      label: 'skipToResults'
    });
    expect(steps(located(), { view: 'categoryIntro', categoryId: 'a' }).skip).toBeUndefined();
  });
});

describe('what can be opened', () => {
  function open(facts: VoterFacts): Array<AskableView> {
    return availability(facts)
      .filter(({ available }) => available)
      .map(({ view }) => view);
  }

  it('is everything that needs no selection, until the selection is made', () => {
    const facts = located({ selection: { first: 'elections', elections: 'needed', constituencies: 'needed' } });
    expect(open(facts)).toEqual(['home', 'intro', 'info', 'about', 'privacy', 'nominations']);
    expect(availability(facts).find(({ view }) => view === 'results')?.unmet).toBe('electionsSettled');
  });

  it('is every located view once the selection is made and the data read', () => {
    expect(open(located())).toEqual(expect.arrayContaining(['questionsIntro', 'results', 'bookmarks', 'comparison']));
  });
});

describe('the next thing to do', () => {
  it('is the step of the selection that is needed', () => {
    const facts = located({ selection: { first: 'elections', elections: 'implied', constituencies: 'needed' } });
    expect(suggest(facts)).toEqual([{ intent: { view: 'constituencies' }, reason: 'chooseConstituencies' }]);
  });

  it('is to start answering, then to go on, then to see the results', () => {
    expect(suggest(located()).map(({ reason }) => reason)).toEqual(['startAnswering', 'browseResults']);
    const some = [[q('a1', 'a', true), q('a2', 'a')]];
    const begun = located({ questions: { all: some.flat(), blocks: some, chosenCategories: 1 } });
    expect(suggest(begun)[0]).toEqual({
      intent: { view: 'question', questionId: 'a2' },
      reason: 'continueAnswering'
    });
    expect(suggest({ ...begun, resultsAvailable: true, bookmarkCount: 2 }).map(({ reason }) => reason)).toEqual([
      'seeResults',
      'continueAnswering',
      'compareBookmarks'
    ]);
  });

  it('is nothing in a closed or a full project', () => {
    expect(suggest(located({ settings: { closed: true } }))).toEqual([]);
    expect(suggest(located({ visit: 'full' }))).toEqual([]);
  });
});

describe('facts that contradict each other', () => {
  it('fail, and do not go round for ever', () => {
    const facts = located({ steps: { elections: 'other', constituencies: 'other' } });
    expect(() => resolve(facts, { view: 'elections' })).toThrow(/circle/);
  });
});

describe('every state', () => {
  const flags = [false, true];
  const selections = ['needed', 'chosen', 'implied'] as const;
  const stepFacts = [undefined, 'show', 'other', 'done'] as const;
  const questionSets: Array<VoterFacts['questions']> = [
    undefined,
    { all: [], blocks: [], chosenCategories: 0 },
    { all: BLOCKS.flat(), blocks: [BLOCKS[0]], chosenCategories: 1 },
    { all: BLOCKS.flat(), blocks: BLOCKS, chosenCategories: 2 }
  ];
  const intents: Array<Intent> = [
    ...ASKABLE_VIEWS.map((view) => ({ view })),
    { view: 'question', questionId: 'a1' },
    { view: 'question', questionId: 'b1' },
    { view: 'question', questionId: 'zz' },
    { view: 'categoryIntro', categoryId: 'a' },
    { view: 'categoryIntro', categoryId: 'b' }
  ];

  /** Every state but the outcomes of the selection's steps, which only the steps' own addresses read. */
  function* states(): Generator<VoterFacts> {
    for (const closed of flags)
      for (const asksSavingBeforeQuestions of flags)
        for (const showQuestionsIntro of flags)
          for (const showCategoryIntros of flags)
            for (const tools of flags)
              for (const first of ['elections', 'constituencies'] as const)
                for (const elections of selections)
                  for (const constituencies of selections)
                    for (const visit of [undefined, 'admitted', 'full'] as const)
                      for (const data of [undefined, 'ready', 'error'] as const)
                        for (const savingChosen of flags)
                          for (const questions of questionSets)
                            yield {
                              settings: {
                                ...SETTINGS,
                                closed,
                                asksSavingBeforeQuestions,
                                showQuestionsIntro,
                                showCategoryIntros,
                                bookmarks: tools,
                                comparison: tools,
                                showAllNominations: tools
                              },
                              selection: { first, elections, constituencies },
                              visit,
                              data,
                              savingChosen,
                              questions
                            };
  }

  /** The outcomes of the steps, over a made and an unmade selection and every set of questions. */
  function* stepStates(): Generator<VoterFacts> {
    for (const electionsStep of stepFacts)
      for (const constituenciesStep of stepFacts)
        // The order of the selection never sends each step to the other.
        if (electionsStep === 'other' && constituenciesStep === 'other') continue;
        else
          for (const showQuestionsIntro of flags)
            for (const showCategoryIntros of flags)
              for (const elections of selections)
                for (const questions of questionSets)
                  yield located({
                    settings: { showQuestionsIntro, showCategoryIntros },
                    selection: { first: 'elections', elections, constituencies: 'chosen' },
                    steps: { elections: electionsStep, constituencies: constituenciesStep },
                    questions
                  });
  }

  function check(facts: VoterFacts, intent: Intent): void {
    // Throws on a loop.
    const passed = followForwards((asked) => resolve(facts, asked), intent);
    const resolution = resolve(facts, intent);
    if (!resolution.forwarded) {
      if (passed.length !== 1) throw new Error(`${JSON.stringify(intent)} has a first hop and is not forwarded`);
      return;
    }
    // Where a forward ends, the address of that end decides the same.
    const end = passed[passed.length - 1];
    const again = resolve(facts, end);
    if (again.view !== resolution.view || again.pending !== resolution.pending)
      throw new Error(`${JSON.stringify(intent)} ends at ${resolution.view}, its address at ${again.view}`);
    if (!again.pending && !again.unmet && !showsAsked(again, end))
      throw new Error(`${JSON.stringify(end)} is not shown by its own address`);
  }

  it('is decided without a circle, and where a forward ends, the address of that end decides the same', () => {
    let decisions = 0;
    for (const facts of states())
      for (const intent of intents) {
        check(facts, intent);
        decisions++;
      }
    for (const facts of stepStates())
      for (const view of ['elections', 'constituencies'] as const) {
        check(facts, { view });
        decisions++;
      }
    expect(decisions).toBeGreaterThan(500_000);
  }, 60_000);
});

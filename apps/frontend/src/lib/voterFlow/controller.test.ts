import { describe, expect, it } from 'vitest';
import { availability, explain, notices, placeResults, resolve, steps, suggest } from './controller';
import { GATES, VIEW_GATES } from './views';
import type { QuestionFact, VoterFacts } from './facts';
import type { GateViewId, Intent, OpenViewId } from './views';

function questions(answered: Array<boolean>, perCategory = 2): Array<QuestionFact> {
  return answered.map((a, i) => ({ id: `q${i}`, categoryId: `c${Math.floor(i / perCategory)}`, answered: a }));
}

/** A voter who has chosen everything and answered nothing, in a project with the default settings. */
function facts(
  over: Partial<Omit<VoterFacts, 'settings'>> & { settings?: Partial<VoterFacts['settings']> } = {}
): VoterFacts {
  const all = over.questions?.all ?? questions([false, false, false, false]);
  return {
    base: 'ready',
    visit: 'admitted',
    selection: { elections: 'chosen', constituencies: 'chosen' },
    data: 'ready',
    answerSavingChosen: true,
    bookmarkCount: 0,
    linked: 'none',
    results: [],
    ...over,
    questions: { all, selected: over.questions?.selected ?? all },
    settings: {
      projectClosed: false,
      skipIntro: false,
      selectionOrder: 'electionsFirst',
      answerSavingPrompt: 'beforeQuestions',
      showQuestionsIntro: true,
      allowCategorySelection: false,
      showCategoryIntros: false,
      allowCategorySkip: false,
      minimumAnswers: 2,
      bookmarks: true,
      comparison: true,
      showAllNominations: false,
      ...over.settings
    }
  };
}

const none = { elections: 'needed', constituencies: 'needed' } as const;

describe('resolve: a gated view is replaced by the view that meets its condition', () => {
  it('asks for the election, then the constituency, then loads, before the results', () => {
    const want: Intent = { view: 'results' };
    expect(resolve(want, facts({ selection: none }))).toMatchObject({ kind: 'gated', view: 'elections', intent: want });
    expect(resolve(want, facts({ selection: { elections: 'chosen', constituencies: 'needed' } })).view).toBe(
      'constituencies'
    );
    expect(resolve(want, facts({ data: 'loading' })).view).toBe('loading');
    expect(resolve(want, facts())).toMatchObject({ kind: 'shown', view: 'results' });
  });

  it('asks for the constituency first where the project starts from a constituency group', () => {
    const f = facts({ selection: none, settings: { selectionOrder: 'constituenciesFirst' } });
    expect(resolve({ view: 'question' }, f).view).toBe('constituencies');
    expect(resolve({ view: 'elections' }, f).view).toBe('constituencies');
  });

  it('passes a step of the selection that is implied', () => {
    const f = facts({ selection: { elections: 'implied', constituencies: 'needed' } });
    expect(resolve({ view: 'question' }, f).view).toBe('constituencies');
    expect(resolve({ view: 'elections' }, f)).toMatchObject({ forwarded: true, view: 'constituencies' });
  });

  it('asks where to keep the answers before any page of the questions, and not before the results', () => {
    const f = facts({ answerSavingChosen: false });
    for (const view of ['questionsIntro', 'question'] as const) expect(resolve({ view }, f).view).toBe('answerSaving');
    expect(resolve({ view: 'results' }, f).view).toBe('results');
    expect(
      resolve({ view: 'question' }, facts({ answerSavingChosen: false, settings: { answerSavingPrompt: 'popup' } }))
        .view
    ).toBe('question');
  });

  it('says so when the selection has no questions, without asking about saving', () => {
    const f = facts({ answerSavingChosen: false, questions: { all: [], selected: [] } });
    expect(resolve({ view: 'questionsIntro' }, f).view).toBe('noQuestions');
  });

  it('shows the maintenance page in place of every view of a closed project', () => {
    const f = facts({ settings: { projectClosed: true } });
    for (const view of Object.keys(VIEW_GATES) as Array<OpenViewId>)
      expect(resolve({ view }, f).view).toBe('maintenance');
  });

  it('shows that the project is full in place of the located views only', () => {
    const f = facts({ visit: 'full' });
    expect(resolve({ view: 'results' }, f).view).toBe('full');
    expect(resolve({ view: 'home' }, f).view).toBe('home');
  });

  it('leads a switched-off tool to the results', () => {
    expect(resolve({ view: 'comparison' }, facts({ settings: { comparison: false } }))).toMatchObject({
      forwarded: true,
      view: 'results'
    });
    expect(resolve({ view: 'nominations' }, facts())).toMatchObject({ forwarded: true, view: 'home' });
  });
});

describe('resolve: intros that the project does not show lead on', () => {
  it('starts from the first question, or its category intro', () => {
    expect(resolve({ view: 'questionsIntro' }, facts({ settings: { showQuestionsIntro: false } }))).toMatchObject({
      forwarded: true,
      view: 'question',
      intent: { questionId: 'q0' }
    });
    expect(
      resolve({ view: 'questionsIntro' }, facts({ settings: { showQuestionsIntro: false, showCategoryIntros: true } }))
    ).toMatchObject({ view: 'categoryIntro', intent: { categoryId: 'c0' } });
  });

  it('leads a category intro to the category’s first question', () => {
    expect(resolve({ view: 'categoryIntro', categoryId: 'c1' }, facts())).toMatchObject({
      view: 'question',
      intent: { questionId: 'q2' }
    });
  });

  it('leads a question outside the chosen categories to the questions intro, and an unknown one nowhere', () => {
    const all = questions([false, false, false, false]);
    const f = facts({ questions: { all, selected: all.slice(0, 2) } });
    expect(resolve({ view: 'question', questionId: 'q3' }, f)).toMatchObject({
      forwarded: true,
      view: 'questionsIntro'
    });
    expect(resolve({ view: 'question', questionId: 'nope' }, f).view).toBe('notFound');
  });

  it('sends the voter to choose categories while too few are chosen', () => {
    const all = questions([false, false, false, false]);
    const f = facts({
      questions: { all, selected: all.slice(0, 1) },
      settings: { allowCategorySelection: true }
    });
    expect(resolve({ view: 'question' }, f)).toMatchObject({
      kind: 'gated',
      view: 'questionsIntro',
      gate: 'categoriesChosen'
    });
    expect(steps({ view: 'questionsIntro' }, f).next?.blockedBy).toBe('categoriesChosen');
  });
});

describe('steps: the same moves as the pages make today', () => {
  it('goes from the front page to the intro, or past it', () => {
    expect(steps({ view: 'home' }, facts()).next?.intent.view).toBe('intro');
    expect(steps({ view: 'home' }, facts({ settings: { skipIntro: true } })).next?.intent.view).toBe('questionsIntro');
  });

  it('moves between questions, with a category intro only on the way forward', () => {
    const f = facts({
      settings: { showCategoryIntros: true },
      questions: { all: questions([true, true, false, false]), selected: questions([true, true, false, false]) }
    });
    expect(steps({ view: 'question', questionId: 'q0' }, f).next).toEqual({
      intent: { view: 'question', questionId: 'q1' },
      label: 'next'
    });
    expect(steps({ view: 'question', questionId: 'q1' }, f).next?.intent).toEqual({
      view: 'categoryIntro',
      categoryId: 'c1'
    });
    expect(steps({ view: 'question', questionId: 'q2' }, f).previous?.intent).toEqual({
      view: 'question',
      questionId: 'q1'
    });
    expect(steps({ view: 'question', questionId: 'q2' }, f).next?.label).toBe('skip');
  });

  it('ends in the results, named so once the last question is answered', () => {
    const all = questions([false, false, false, true]);
    expect(steps({ view: 'question', questionId: 'q3' }, facts({ questions: { all, selected: all } })).next).toEqual({
      intent: { view: 'results' },
      label: 'results'
    });
  });

  it('goes back from the first question to the questions intro, the intro or the front page', () => {
    function back(settings: Partial<VoterFacts['settings']>): string | undefined {
      return steps({ view: 'question', questionId: 'q0' }, facts({ settings })).previous?.intent.view;
    }
    expect(back({})).toBe('questionsIntro');
    expect(back({ showQuestionsIntro: false })).toBe('intro');
    expect(back({ showQuestionsIntro: false, skipIntro: true })).toBe('home');
  });

  it('lets a category be skipped to the next one, and the last one to the results', () => {
    const f = facts({ settings: { showCategoryIntros: true, allowCategorySkip: true } });
    expect(steps({ view: 'categoryIntro', categoryId: 'c0' }, f).skip).toEqual({
      intent: { view: 'categoryIntro', categoryId: 'c1' },
      label: 'skipCategory'
    });
    expect(steps({ view: 'categoryIntro', categoryId: 'c1' }, f).skip?.label).toBe('skipToResults');
  });
});

describe('availability: what the menu shows', () => {
  it('gates the questions, results and bookmarks behind the selection', () => {
    const a = availability(facts({ selection: none }));
    expect(a.questionsIntro).toEqual({ status: 'gated', gate: 'electionsSettled' });
    expect(a.results.status).toBe('gated');
    expect(a.bookmarks.status).toBe('gated');
    expect(a.constituencies).toEqual({ status: 'gated', gate: 'electionsSettled' });
    expect(a.elections.status).toBe('open');
  });

  it('leaves out a step with nothing to choose and a tool that is off', () => {
    const a = availability(
      facts({ selection: { elections: 'implied', constituencies: 'chosen' }, settings: { bookmarks: false } })
    );
    expect(a.elections.status).toBe('off');
    expect(a.bookmarks.status).toBe('off');
    expect(a.comparison.status).toBe('off');
    expect(a.nominations.status).toBe('off');
    expect(a.results.status).toBe('open');
  });
});

describe('suggest: the next logical step', () => {
  function reasons(f: VoterFacts): Array<string> {
    return suggest(f).map((s) => s.reason);
  }
  it('follows the voter’s progress', () => {
    expect(reasons(facts({ selection: none }))).toEqual(['chooseElections']);
    expect(reasons(facts({ selection: none, settings: { selectionOrder: 'constituenciesFirst' } }))).toEqual([
      'chooseConstituencies'
    ]);
    expect(reasons(facts())).toEqual(['startAnswering', 'browseResults']);
    const one = questions([true, false, false, false]);
    expect(suggest(facts({ questions: { all: one, selected: one } }))[0]).toEqual({
      intent: { view: 'question', questionId: 'q1' },
      reason: 'continueAnswering'
    });
    const two = questions([true, true, false, false]);
    expect(reasons(facts({ questions: { all: two, selected: two } }))).toEqual(['seeResults', 'continueAnswering']);
    const done = questions([true, true, true, true]);
    expect(reasons(facts({ questions: { all: done, selected: done }, bookmarkCount: 2 }))).toEqual([
      'seeResults',
      'compareBookmarks'
    ]);
  });
});

/** Every combination of the settings and of the voter's state the controller reads, with four shapes of questions. */
function* everyFacts(): Generator<VoterFacts> {
  const bools = [false, true];
  const shapes: Array<VoterFacts['questions']> = [
    { all: [], selected: [] },
    (() => {
      const all = questions([false, false, false, false]);
      return { all, selected: all };
    })(),
    (() => {
      const all = questions([true, false, true, false]);
      return { all, selected: all.slice(0, 1) };
    })(),
    (() => {
      const all = questions([true, true, true, true]);
      return { all, selected: all.slice(2) };
    })()
  ];
  for (const projectClosed of bools)
    for (const skipIntro of bools)
      for (const selectionOrder of ['electionsFirst', 'constituenciesFirst'] as const)
        for (const answerSavingPrompt of ['beforeQuestions', 'never'] as const)
          for (const showQuestionsIntro of bools)
            for (const allowCategorySelection of bools)
              for (const showCategoryIntros of bools)
                for (const tools of bools)
                  for (const visit of ['pending', 'admitted', 'full'] as const)
                    for (const elections of ['needed', 'chosen', 'implied'] as const)
                      for (const constituencies of ['needed', 'chosen', 'implied'] as const)
                        for (const data of ['loading', 'ready', 'error'] as const)
                          for (const answerSavingChosen of bools)
                            for (const qs of shapes)
                              for (const base of ['loading', 'ready'] as const)
                                yield facts({
                                  base,
                                  visit,
                                  data,
                                  answerSavingChosen,
                                  selection: { elections, constituencies },
                                  questions: qs,
                                  settings: {
                                    projectClosed,
                                    skipIntro,
                                    selectionOrder,
                                    answerSavingPrompt,
                                    showQuestionsIntro,
                                    allowCategorySelection,
                                    showCategoryIntros,
                                    allowCategorySkip: showCategoryIntros,
                                    bookmarks: tools,
                                    comparison: tools,
                                    showAllNominations: tools
                                  }
                                });
}

const INTENTS: Array<Intent> = [
  ...(Object.keys(VIEW_GATES) as Array<OpenViewId>).map((view) => ({ view })),
  { view: 'question', questionId: 'q0' },
  { view: 'question', questionId: 'q3' },
  { view: 'categoryIntro', categoryId: 'c0' },
  { view: 'categoryIntro', categoryId: 'c1' }
];

/** What the voter, or the app, does on a view shown as a gate. `undefined` where nothing can be done. */
function meet(view: GateViewId | OpenViewId, f: VoterFacts): VoterFacts | undefined {
  switch (view) {
    case 'elections':
      return { ...f, selection: { ...f.selection, elections: 'chosen' } };
    case 'constituencies':
      return { ...f, selection: { ...f.selection, constituencies: 'chosen' } };
    case 'loading':
      if (f.base === 'loading') return { ...f, base: 'ready' };
      return f.visit === 'pending' ? { ...f, visit: 'admitted' } : { ...f, data: 'ready' };
    case 'answerSaving':
      return { ...f, answerSavingChosen: true };
    case 'questionsIntro':
      return { ...f, questions: { ...f.questions, selected: f.questions.all } };
    default:
      return undefined;
  }
}

describe('every state', () => {
  it('resolves every wanted view without a circle, to a view whose own conditions are met', () => {
    let count = 0;
    for (const f of everyFacts())
      for (const intent of INTENTS) {
        count++;
        const r = resolve(intent, f);
        if (r.kind === 'gated') continue;
        const unmet = ['projectOpen' as const, ...VIEW_GATES[r.intent.view](f)].filter((id) => !GATES[id].met(f));
        if (unmet.length) expect.fail(JSON.stringify({ intent, r, unmet }));
      }
    expect(count).toBeGreaterThan(1_000_000);
  }, 30_000);

  it('reaches the wanted view, or a dead end that says why, once each condition in the way is met', () => {
    const deadEnds = new Set(['maintenance', 'full', 'loadError', 'noQuestions', 'notFound']);
    for (const start of everyFacts())
      for (const intent of INTENTS) {
        let f = start;
        let r = resolve(intent, f);
        for (let i = 0; r.kind === 'gated' && !deadEnds.has(r.view); i++) {
          const met = meet(r.view, f);
          if (i > 8 || !met) expect.fail(JSON.stringify({ intent, r }));
          f = met;
          r = resolve(intent, f);
        }
      }
  }, 30_000);

  it('walks from the front page to the results by the next step alone, and back by the previous one', () => {
    for (const start of everyFacts()) {
      if (
        start.settings.projectClosed ||
        start.visit === 'full' ||
        start.data === 'error' ||
        !start.questions.all.length
      )
        continue;
      let f = start;
      let at: Intent = { view: 'home' };
      const seen: Array<string> = [];
      for (let i = 0; ; i++) {
        if (i > 30) expect.fail(seen.join(' > '));
        const r = resolve(at, f);
        if (r.kind === 'gated') {
          f = meet(r.view, f)!;
          continue;
        }
        at = r.intent;
        seen.push(r.view);
        if (r.view === 'results') break;
        if (r.view === 'question')
          f = {
            ...f,
            questions: {
              all: f.questions.all.map((q) => (q.id === at.questionId ? { ...q, answered: true } : q)),
              selected: f.questions.selected.map((q) => (q.id === at.questionId ? { ...q, answered: true } : q))
            }
          };
        const next = steps(at, f).next;
        if (!next) expect.fail(`no next step from ${r.view}`);
        at = next.intent;
      }
      if (seen.filter((v) => v === 'question').length !== f.questions.selected.length) expect.fail(seen.join(' > '));
      // And back from the last question to where the answering began.
      at = { view: 'question', questionId: f.questions.selected.at(-1)!.id };
      for (let i = 0; resolve(at, f).view === 'question'; i++) {
        if (i > 10) expect.fail('no way back');
        at = steps(resolve(at, f).intent, f).previous!.intent;
      }
    }
  });
});

describe('explain', () => {
  it('lists each view’s conditions in the order resolve checks them', () => {
    let wrong = 0;
    for (const f of everyFacts())
      for (const [view, conditions] of Object.entries(explain(f))) {
        const unmet = conditions.find((c) => !c.met);
        const r = resolve({ view: view as OpenViewId }, f);
        if (unmet?.resolvedBy) {
          if (r.kind !== 'gated' || r.gate !== unmet.gate || r.view !== unmet.resolvedBy) wrong++;
        } else if (!unmet && r.gate !== undefined && !r.forwarded) wrong++;
      }
    expect(wrong).toBe(0);
  }, 30_000);
});

describe('notices: a candidate the address names against the voter’s selection', () => {
  const entity = { type: 'candidate', id: 'c1' } as const;
  function noticesOf(overrides: Parameters<typeof facts>[0]) {
    const f = facts(overrides);
    return notices(resolve({ view: 'results', entity }, f), f);
  }

  it('says nothing while the candidate is in the selection, or not yet known', () => {
    expect(noticesOf({ linked: 'present' })).toEqual([]);
    expect(noticesOf({ linked: 'checking' })).toEqual([]);
  });

  it('warns in the results when the candidate is nominated elsewhere, or nowhere', () => {
    expect(noticesOf({ linked: 'placed' })).toEqual(['linkedEntityElsewhere']);
    expect(noticesOf({ linked: 'missing' })).toEqual(['linkedEntityMissing']);
  });

  it('offers the candidate’s constituency over the picker, before anything is chosen', () => {
    const needed = { elections: 'implied', constituencies: 'needed' } as const;
    expect(noticesOf({ linked: 'placed', selection: needed })).toEqual(['linkedEntitySuggestsSelection']);
    expect(noticesOf({ linked: 'missing', selection: needed })).toEqual([]);
  });

  it('says nothing while the data of a new selection is read', () => {
    expect(noticesOf({ linked: 'placed', data: 'loading' })).toEqual([]);
  });
});

describe('placeResults: the election and the list within the results', () => {
  const one = [{ electionId: 'e1', tabs: ['candidate', 'organization'] }];
  const two = [...one, { electionId: 'e2', tabs: ['organization'] }];

  it('implies the only election and its first list, and leaves the address alone', () => {
    expect(placeResults({ view: 'results' }, facts({ results: one }))).toEqual({
      place: { electionId: 'e1', tab: 'candidate', entity: undefined, pickElection: false }
    });
  });

  it('lets the voter choose between several elections', () => {
    const { place, corrected } = placeResults({ view: 'results' }, facts({ results: two }));
    expect(place).toMatchObject({ electionId: undefined, pickElection: true });
    expect(corrected).toBeUndefined();
  });

  it('shows the list that is asked for', () => {
    const { place, corrected } = placeResults(
      { view: 'results', electionId: 'e1', tab: 'organization' },
      facts({ results: two })
    );
    expect(place).toMatchObject({ electionId: 'e1', tab: 'organization' });
    expect(corrected).toBeUndefined();
  });

  it('drops an election without a list, and a list its election does not have', () => {
    expect(placeResults({ view: 'results', electionId: 'gone' }, facts({ results: two })).corrected).toEqual({
      view: 'results'
    });
    expect(
      placeResults({ view: 'results', electionId: 'e2', tab: 'candidate' }, facts({ results: two })).corrected
    ).toEqual({ view: 'results', electionId: 'e2' });
  });

  it('keeps open details through a correction, and forwards the address', () => {
    const entity = { type: 'candidate', id: 'c1' } as const;
    const resolution = resolve({ view: 'results', electionId: 'gone', entity }, facts({ results: one }));
    expect(resolution).toMatchObject({ view: 'results', forwarded: true, intent: { view: 'results', entity } });
  });

  it('corrects nothing before the data is read', () => {
    expect(
      placeResults({ view: 'results', electionId: 'gone' }, facts({ results: [], data: 'loading' })).corrected
    ).toBeUndefined();
  });
});

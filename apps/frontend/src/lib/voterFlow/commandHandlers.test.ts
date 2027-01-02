/**
 * The handlers of the Voter App's Commands over real data, a real view controller and recording states: what each does, and when it refuses.
 */

import { DataRoot, QUESTION_TYPE } from '@openvaa/data';
import { ObjectFilter, TextPropertyFilter } from '@openvaa/filters';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { VOTER_APP_COMMANDS, VOTER_VIEWS } from '#lib/commands/voter/index.ts';
import { ASKABLE_VIEWS } from './views';
import { withFlow } from './voterFlow.testUtils.svelte';
import type { Bookmark } from '#lib/contexts/voter/index.ts';

vi.mock('$app/navigation', () => ({ goto: vi.fn(), afterNavigate: vi.fn(), beforeNavigate: vi.fn() }));

const choices = ['a', 'b', 'c'].map((id) => ({ id, label: id }));
const root = new DataRoot();
root.provideElectionData([{ id: 'e', name: 'Election', constituencyGroupIds: ['g'] }] as never);
root.provideConstituencyData({
  groups: [{ id: 'g', name: 'Group', constituencyIds: ['k'] }],
  constituencies: [{ id: 'k', name: 'Constituency' }]
} as never);
root.provideQuestionData({
  categories: [
    { id: 'views', name: 'Views', type: 'opinion' },
    { id: 'facts', name: 'Facts', type: 'info' }
  ],
  questions: [
    { id: 'tax', name: 'tax', type: QUESTION_TYPE.Boolean, categoryId: 'views' },
    {
      id: 'two',
      name: 'two',
      type: QUESTION_TYPE.MultipleChoiceCategorical,
      categoryId: 'views',
      choices,
      minSelections: 0,
      maxSelections: 2
    },
    { id: 'age', name: 'age', type: QUESTION_TYPE.Number, categoryId: 'facts' }
  ]
} as never);
root.provideEntityData([{ type: 'candidate', id: 'ada', firstName: 'Ada', lastName: 'Alpha' }] as never);
const PLACE = { entityType: 'candidate', entityId: 'ada', electionId: 'e', constituencyId: 'k' } as const;
root.provideNominationData([{ id: 'n', ...PLACE }] as never);

function refusal(type: string) {
  return { type: 'failure', status: 409, data: { type } };
}
const DONE = { type: 'success', data: {} };

function setup() {
  const box = { answers: {} as Record<string, unknown>, items: [] as Array<Bookmark>, pinned: false };
  const states = {
    answers: {
      get answers() {
        return box.answers;
      },
      setAnswer: vi.fn(),
      deleteAnswer: vi.fn(),
      reset: vi.fn()
    },
    answerSaving: { choose: vi.fn() },
    bookmarks: {
      enabled: true,
      get items() {
        return box.items;
      },
      toggle: vi.fn(),
      remove: vi.fn()
    },
    pinnedQuestions: { enabled: true, isPinned: () => box.pinned, toggle: vi.fn() },
    questionWeights: { enabled: true, options: [{ weight: 1 }, { weight: 2 }], setWeight: vi.fn() },
    keepSelection: vi.fn(),
    selectCategories: vi.fn(),
    setFirstQuestion: vi.fn(),
    setQuestionOrder: vi.fn(),
    setResultsPreviewOpen: vi.fn(),
    clear: vi.fn()
  };
  const filterContext = {
    filterGroup: undefined as unknown,
    searchFilter: undefined as unknown,
    setFilter: vi.fn(() => true),
    resetFilters: vi.fn()
  };
  const context = {
    dataRoot: root,
    filterContext,
    opinionQuestionCategories: root.questionCategories!.filter((c) => c.type === 'opinion'),
    resultsPreview: undefined as unknown,
    chosenSelection: { electionId: [] as ReadonlyArray<string>, constituencyId: [] as ReadonlyArray<string> },
    track: vi.fn()
  };
  const ctx = withFlow(context, states as never);
  return { box, states, ctx, filterContext, commands: ctx.commands };
}

let t: ReturnType<typeof setup>;
beforeEach(() => void (t = setup()));

it('lets every view be asked for that the controller lets be', () => {
  expect([...VOTER_VIEWS].sort()).toEqual([...ASKABLE_VIEWS].sort());
});

it('describes every Command', () => {
  for (const { description } of Object.values(VOTER_APP_COMMANDS)) expect(description).toMatch(/\.$/);
});

describe('the selection', () => {
  it('is kept when what it names exists, and may be emptied', async () => {
    expect(await t.commands.chooseSelection({ electionId: ['e'], constituencyId: ['k'] })).toMatchObject(DONE);
    expect(await t.commands.chooseSelection({ constituencyId: [] })).toMatchObject(DONE);
    expect(t.states.keepSelection.mock.calls).toEqual([
      [{ electionId: ['e'], constituencyId: ['k'] }],
      [{ constituencyId: [] }]
    ]);
  });

  it('has the data of a selection that changed read for the view on the screen, and of no other', async () => {
    const readAnew = vi.spyOn(t.ctx.flow, 'readSelectionAnew').mockResolvedValue();
    await t.commands.chooseSelection({ electionId: [] });
    await t.commands.clearAnswers({ keepBookmarks: false });
    expect(readAnew).not.toHaveBeenCalled();
    t.states.keepSelection.mockImplementation(
      () => void (t.ctx.chosenSelection = { electionId: ['e'], constituencyId: [] })
    );
    await t.commands.chooseSelection({ electionId: ['e'] });
    expect(readAnew).toHaveBeenCalledOnce();
    t.states.clear.mockImplementation(() => void (t.ctx.chosenSelection = { electionId: [], constituencyId: [] }));
    await t.commands.clearAnswers({ keepBookmarks: false });
    expect(readAnew).toHaveBeenCalledTimes(2);
  });

  it('is refused when it names what does not exist', async () => {
    expect(await t.commands.chooseSelection({ electionId: ['other'] })).toMatchObject(refusal('unknown'));
    expect(await t.commands.chooseSelection({ constituencyId: ['other'] })).toMatchObject(refusal('unknown'));
    expect(await t.commands.chooseCategories({ categoryIds: ['facts'] })).toMatchObject(refusal('unknown'));
    expect(t.states.keepSelection).not.toHaveBeenCalled();
    expect(t.states.selectCategories).not.toHaveBeenCalled();
  });

  it('begins from a question with every category, or from the first one again', async () => {
    const go = vi.spyOn(t.ctx.flow, 'go').mockResolvedValue(undefined as never);
    expect(await t.commands.startFromQuestion({ questionId: 'two' })).toMatchObject(DONE);
    expect(t.states.selectCategories).toHaveBeenCalledExactlyOnceWith(['views']);
    expect(t.states.setFirstQuestion).toHaveBeenLastCalledWith('two');
    expect(t.ctx.track).toHaveBeenCalledExactlyOnceWith('question_startFrom', { questionId: 'two' });
    expect(go).toHaveBeenCalledExactlyOnceWith({ view: 'question', questionId: 'two' }, { reset: false });
    await t.commands.startFromQuestion({ questionId: null });
    expect(t.states.setFirstQuestion).toHaveBeenLastCalledWith(null);
    expect(await t.commands.startFromQuestion({ questionId: 'age' })).toMatchObject(refusal('unknown'));
  });
});

describe('an answer', () => {
  it('is stored in the form its question takes', async () => {
    expect(await t.commands.answerQuestion({ questionId: 'tax', value: false })).toMatchObject(DONE);
    await t.commands.answerQuestion({ questionId: 'two', value: ['a', 'b'] });
    expect(t.states.answers.setAnswer.mock.calls).toEqual([
      ['tax', false],
      ['two', ['a', 'b']]
    ]);
  });

  it.each([
    ['tax', 'perhaps', 'invalidValue'],
    ['two', [], 'invalidValue'],
    ['two', ['a', 'b', 'c'], 'invalidValue'],
    ['two', ['z'], 'invalidValue'],
    ['age', 20, 'unknown'],
    ['none', true, 'unknown']
  ])('to %s of %j is refused', async (questionId, value, type) => {
    expect(await t.commands.answerQuestion({ questionId, value })).toMatchObject(refusal(type));
    expect(t.states.answers.setAnswer).not.toHaveBeenCalled();
  });

  it('must have a value', async () => {
    expect(await t.commands.answerQuestion({ questionId: 'tax', value: null })).toMatchObject({ status: 400 });
  });

  it('is removed once', async () => {
    await t.commands.deleteAnswer({ questionId: 'tax' });
    expect(t.states.answers.deleteAnswer).not.toHaveBeenCalled();
    t.box.answers = { tax: { value: true } };
    await t.commands.deleteAnswer({ questionId: 'tax' });
    expect(t.states.answers.deleteAnswer).toHaveBeenCalledExactlyOnceWith('tax');
  });

  it('gets one of the weights on offer', async () => {
    expect(await t.commands.setImportance({ questionId: 'tax', weight: 2 })).toMatchObject(DONE);
    expect(t.states.questionWeights.setWeight).toHaveBeenCalledExactlyOnceWith('tax', 2);
    expect(await t.commands.setImportance({ questionId: 'tax', weight: 5 })).toMatchObject(refusal('invalidValue'));
    t.states.questionWeights.enabled = false;
    expect(await t.commands.setImportance({ questionId: 'tax', weight: 2 })).toMatchObject(refusal('notOffered'));
  });

  it('is pinned only when it is not yet', async () => {
    await t.commands.pinQuestion({ questionId: 'tax', pinned: false });
    expect(t.states.pinnedQuestions.toggle).not.toHaveBeenCalled();
    await t.commands.pinQuestion({ questionId: 'tax', pinned: true });
    expect(t.states.pinnedQuestions.toggle).toHaveBeenCalledExactlyOnceWith('tax');
  });
});

it('chooses where the answers are kept, from the menu unless told otherwise, and clears them', async () => {
  await t.commands.chooseAnswerSaving({ keep: 'session' });
  expect(t.states.answerSaving.choose).toHaveBeenCalledExactlyOnceWith('session', 'menu');
  await t.commands.clearAnswers({ keepBookmarks: true });
  expect(t.states.clear).toHaveBeenCalledExactlyOnceWith({ keepBookmarks: true });
});

describe('the saved list', () => {
  it('takes one nominated, once', async () => {
    expect(await t.commands.saveEntity({ ...PLACE, saved: true })).toMatchObject(DONE);
    expect(t.states.bookmarks.toggle).toHaveBeenCalledExactlyOnceWith(root.candidateNominations![0]);
    t.box.items = [PLACE];
    await t.commands.saveEntity({ ...PLACE, saved: true });
    expect(t.states.bookmarks.toggle).toHaveBeenCalledOnce();
  });

  it('refuses one not nominated there, and lets a stale one go', async () => {
    const stale = { ...PLACE, electionId: 'past' };
    expect(await t.commands.saveEntity({ ...stale, saved: true })).toMatchObject(refusal('unknown'));
    t.box.items = [stale];
    expect(await t.commands.saveEntity({ ...stale, saved: false })).toMatchObject(DONE);
    expect(t.states.bookmarks.remove).toHaveBeenCalledExactlyOnceWith([stale]);
  });

  it('is refused where the project has none', async () => {
    t.states.bookmarks.enabled = false;
    expect(await t.commands.saveEntity({ ...PLACE, saved: true })).toMatchObject(refusal('notOffered'));
    expect(await t.commands.removeSaved({})).toMatchObject(refusal('notOffered'));
  });
});

describe('a list', () => {
  it('is filtered and searched only while it is shown', async () => {
    expect(await t.commands.setFilter({ filter: 'party' })).toMatchObject(refusal('notShown'));
    expect(await t.commands.resetFilters({})).toMatchObject(refusal('notShown'));
    expect(await t.commands.searchList({ text: 'a' })).toMatchObject(refusal('notShown'));

    const filter = new ObjectFilter(
      { id: 'party', property: 'party', name: 'Party', objects: [] } as never,
      {} as never
    );
    const search = new TextPropertyFilter({ property: 'name', name: 'Name' } as never, 'en');
    Object.assign(t.filterContext, { filterGroup: { filters: [filter] }, searchFilter: search });
    expect(await t.commands.setFilter({ filter: 'party', values: ['x', null] })).toMatchObject(DONE);
    expect(t.filterContext.setFilter).toHaveBeenCalledExactlyOnceWith('party', { values: ['x', null] });
    expect(await t.commands.setFilter({ filter: 'other' })).toMatchObject(refusal('unknown'));
    t.filterContext.setFilter.mockReturnValue(false);
    expect(await t.commands.setFilter({ filter: 'party', text: 'x' })).toMatchObject(refusal('invalidValue'));
    await t.commands.searchList({ text: 'ada' });
    expect(search.include).toBe('ada');
    await t.commands.resetFilters({});
    expect(t.filterContext.resetFilters).toHaveBeenCalledOnce();
  });

  it('previews the results only where they are on offer', async () => {
    expect(await t.commands.openResultsPreview({ open: true })).toMatchObject(refusal('notOffered'));
    Object.assign(t.ctx, { resultsPreview: {} });
    await t.commands.openResultsPreview({ open: true });
    expect(t.states.setResultsPreviewOpen).toHaveBeenCalledExactlyOnceWith(true);
  });
});

it('refuses a step the view does not offer', async () => {
  expect(await t.commands.takeStep({ step: 'skip' })).toMatchObject(refusal('noStep'));
});

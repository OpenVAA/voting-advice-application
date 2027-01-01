/**
 * The tabs of `EntityDetails`, with and without its `excludeTabs` prop.
 *
 * The component is the voter app's entity detail and the Contestant App's preview, so the first group pins what it renders when the prop is not passed: the tabs the `entityDetails.contents` setting names for the entity's type, in the setting's order. The second group holds the prop to its contract: it filters that list, a single tab left renders no tab bar, and nothing left renders the `info` and `opinions` tabs. A group of its own pins `linkParent`: the info tab names the nominating party, as a link to its results page unless the prop is `false`.
 *
 * The third group pins how a ranking question reads: on the opinions tab, through the opinion question input like every other question, the Contestant App's preview shows the candidate's own ranking, and the voter app the candidate's ranking beside the voter's as a table, or the one ranking there is, headed by whose it is, under the notice naming the missing side; on the info tab a ranking is an ordered list in a vertical info item.
 *
 * The fourth group pins the voter's weights on the opinions tab: in the voter app with weights on, a question the voter has given a non-default weight shows that weight, labelled and explained, under its heading; nothing shows with weights off or in the Contestant App's preview.
 *
 * The component is mounted for real, with the real card, tab bar and tab contents below it, against a fake app and voter context and a data root that holds one organization and one candidate with no answers, one candidate who answers an info and two opinion questions, and one nominated candidate who answers one opinion question. An entity shown without a nomination lists only the questions it has answered, so the candidate who has not ranked is shown through its nomination. A message is its key, except the weight messages, which fill in their weight.
 */

import { getQuestionWeightOptions } from '@openvaa/app-shared';
import { DataRoot, QUESTION_TYPE } from '@openvaa/data';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TYPING_ANNOUNCEMENT_DELAY_MS } from '#lib/components/input/liveAnnouncer.svelte.ts';
import { endAnimationsAtOnce } from '#lib/dynamic-components/opinionQuestions/endAnimations.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { installResizeObserver } from '#lib/testing/resizeObserver.ts';

/** A tab as the setting names it. */
type TabName = 'info' | 'opinions' | 'children';

/** The `entityDetails.contents` setting the faked app context answers with; replaced per test. */
const fake = vi.hoisted(() => ({
  contents: {} as Partial<Record<'candidate' | 'organization', Array<'info' | 'opinions' | 'children'>>>,
  /** The app the component is rendered in: the Contestant App's preview, or the voter app with `voterAnswers`. */
  appType: 'contestant' as 'contestant' | 'voter',
  /** The voter's answers, by question id, that the faked voter context answers with in the voter app. */
  voterAnswers: {} as Record<string, { value: unknown }>,
  /** The voter's non-default question weights, by question id, and whether weights are on, for the faked voter context. */
  voterWeights: {} as Record<string, number>,
  weightsEnabled: false,
  /** Whether the voter can edit answers and pin questions here. */
  editing: false,
  pinning: false,
  /** The order of the opinions the faked voter context holds. */
  pickedQuestionOrder: 'category' as 'category' | 'distance' | 'weight',
  /** The `questions.showCategoryTags` setting the faked app context answers with. */
  showCategoryTags: false,
  /** The `results.sections` setting the faked app context answers with. */
  sections: [] as Array<string>
}));

const dataRoot = new DataRoot();
const RANKING_CHOICES = ['a', 'b', 'c', 'd'].map((id) => ({ id, label: id.toUpperCase() }));
dataRoot.provideQuestionData({
  categories: [
    { id: 'category-opinion', name: 'Opinions', type: 'opinion' },
    { id: 'category-info', name: 'Info', type: 'info' }
  ],
  questions: [
    {
      id: 'question-ranking',
      type: QUESTION_TYPE.PreferenceOrder,
      name: 'Rank the priorities',
      categoryId: 'category-opinion',
      choices: RANKING_CHOICES,
      // A partial ranking answers the question
      minSelections: 1,
      order: 1
    },
    {
      id: 'question-likert',
      type: QUESTION_TYPE.SingleChoiceOrdinal,
      name: 'Agree?',
      categoryId: 'category-opinion',
      choices: [
        { id: 'no', label: 'No', normalizableValue: 0 },
        { id: 'yes', label: 'Yes', normalizableValue: 1 }
      ],
      order: 2
    },
    {
      id: 'question-info-ranking',
      type: QUESTION_TYPE.PreferenceOrder,
      name: 'Rank the hobbies',
      categoryId: 'category-info',
      choices: RANKING_CHOICES,
      minSelections: 1
    }
  ]
});
dataRoot.provideEntityData([
  { type: 'organization', id: 'organization-1', name: 'Test Party', shortName: 'TP' },
  { type: 'candidate', id: 'candidate-1', firstName: 'Ada', lastName: 'Alpha' },
  {
    type: 'candidate',
    id: 'candidate-ranked',
    firstName: 'Bea',
    lastName: 'Beta',
    answers: {
      'question-ranking': { value: ['b', 'a'] },
      'question-likert': { value: 'yes' },
      'question-info-ranking': { value: ['c', 'a'] }
    }
  },
  {
    type: 'candidate',
    id: 'candidate-unranked',
    firstName: 'Cid',
    lastName: 'Gamma',
    // A ranking of no current choice is stored but ensures to no answer, so the candidate has not answered it
    answers: { 'question-ranking': { value: ['gone'] }, 'question-likert': { value: 'yes' } }
  }
]);
dataRoot.provideElectionData([{ id: 'election-1', name: 'Election', constituencyGroupIds: ['group-1'] }]);
dataRoot.provideConstituencyData({
  groups: [{ id: 'group-1', constituencyIds: ['constituency-1'] }],
  constituencies: [{ id: 'constituency-1', name: 'Constituency' }]
});
dataRoot.provideNominationData([
  {
    entityType: 'candidate',
    entityId: 'candidate-unranked',
    electionId: 'election-1',
    constituencyId: 'constituency-1'
  },
  {
    entityType: 'organization',
    entityId: 'organization-1',
    electionId: 'election-1',
    constituencyId: 'constituency-1',
    candidates: [{ entityId: 'candidate-1' }]
  }
]);

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    appType: {
      get current() {
        return fake.appType;
      }
    },
    getRoute: { current: () => '/results/somewhere' },
    track: () => undefined,
    locale: 'en',
    t: (key: string) => key,
    get appSettings() {
      return {
        entityDetails: {
          contents: fake.contents,
          showMissingElectionSymbol: { candidate: false, organization: false },
          showMissingAnswers: { candidate: false, organization: false }
        },
        results: { cardContents: { candidate: [], organization: [] }, sections: fake.sections },
        questions: { showCategoryTags: fake.showCategoryTags },
        matching: { distanceMetric: 'manhattan' }
      };
    },
    get dataRoot() {
      return dataRoot;
    }
  })
}));

vi.mock('#lib/contexts/voter/index.ts', () => ({
  getVoterContext: () =>
    fake.appType === 'voter'
      ? {
          answers: { answers: fake.voterAnswers },
          bookmarks: { canBookmark: () => false },
          matches: undefined,
          get pickedQuestionOrder() {
            return fake.pickedQuestionOrder;
          },
          set pickedQuestionOrder(order) {
            fake.pickedQuestionOrder = order;
          },
          pinnedQuestions: { enabled: fake.pinning, ids: [], isPinned: () => false, toggle: () => undefined },
          voterTools: { editInEntityDetails: fake.editing },
          questionWeights: {
            get enabled() {
              return fake.weightsEnabled;
            },
            get options() {
              return fake.weightsEnabled ? getQuestionWeightOptions('half-normal-double') : [];
            },
            getWeight: (id: string) => (fake.weightsEnabled ? (fake.voterWeights[id] ?? 1) : 1)
          }
        }
      : undefined
}));

/** The weight messages, with their `weight` parameter filled in; every other message is its key. */
const { WEIGHT_MESSAGES } = vi.hoisted(() => ({
  WEIGHT_MESSAGES: {
    'questions.weights.label': (weight: string) => `${weight}×`,
    'questions.weights.yourWeight': (weight: string) => `Your importance: ${weight}`,
    'questions.weights.description': (weight: string) => `Weight ${weight}`
  } as Record<string, (weight: string) => string>
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    locale: 'en',
    locales: ['en'],
    t: (key: string, params?: { weight?: string }) => WEIGHT_MESSAGES[key]?.(params?.weight ?? '') ?? key,
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

installResizeObserver();

const { default: EntityDetails } = await import('./EntityDetails.svelte');

/** The setting as it is shipped. */
const SHIPPED_CONTENTS = {
  candidate: ['info', 'opinions'],
  organization: ['info', 'children', 'opinions']
} satisfies typeof fake.contents;

const TAB = '[role="tab"]';
/** The element that holds the content of each tab. */
const CONTENT: Record<TabName, string> = {
  info: '[data-testid="voter-entity-detail-info"]',
  opinions: '[data-testid="voter-entity-detail-opinions"]',
  children: '[data-testid="voter-entity-detail-children"]'
};

let teardown: Array<() => void> = [];

afterEach(() => {
  vi.useRealTimers();
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  fake.contents = {};
  fake.appType = 'contestant';
  fake.voterAnswers = {};
  fake.voterWeights = {};
  fake.weightsEnabled = false;
  fake.sections = [];
  fake.showCategoryTags = false;
  fake.editing = false;
  fake.pinning = false;
  fake.pickedQuestionOrder = 'category';
});

/** Mount the details of an entity of the data root under a setting, and return the element they were mounted into. */
function render({
  type,
  contents,
  excludeTabs
}: {
  type: 'candidate' | 'organization';
  contents: typeof fake.contents;
  excludeTabs?: Array<TabName>;
}): HTMLElement {
  fake.contents = contents;
  const target = document.createElement('div');
  document.body.appendChild(target);
  teardown.push(() => target.remove());
  const props = { entity: dataRoot.getEntity(type, `${type}-1`), ...(excludeTabs ? { excludeTabs } : {}) };
  const component = mount(EntityDetails, { target, props: props as never });
  flushSync();
  teardown.push(() => unmount(component));
  return target;
}

/** The tabs of the tab bar, in order, by the name the setting gives each. No tab bar is an empty list. */
function tabsOf(target: HTMLElement): Array<string> {
  return [...target.querySelectorAll(TAB)].map((tab) =>
    (tab.textContent ?? '').trim().replace('entityDetails.tabs.', '')
  );
}

/** The tabs whose content is in the markup. */
function shownContentsOf(target: HTMLElement): Array<TabName> {
  return (Object.keys(CONTENT) as Array<TabName>).filter((name) => target.querySelector(CONTENT[name]) !== null);
}

describe('EntityDetails without excludeTabs', () => {
  it("renders the three tabs of an organization under the shipped setting, in the setting's order", () => {
    const target = render({ type: 'organization', contents: SHIPPED_CONTENTS });

    expect(tabsOf(target)).toEqual(['info', 'children', 'opinions']);
    expect(shownContentsOf(target)).toEqual(['info']);
  });

  it("renders a candidate's tabs as the setting orders them", () => {
    const target = render({ type: 'candidate', contents: { candidate: ['opinions', 'info'] } });

    expect(tabsOf(target)).toEqual(['opinions', 'info']);
    expect(shownContentsOf(target)).toEqual(['opinions']);
  });

  it('renders the same tabs for an empty exclusion', () => {
    const target = render({ type: 'organization', contents: SHIPPED_CONTENTS, excludeTabs: [] });

    expect(tabsOf(target)).toEqual(['info', 'children', 'opinions']);
  });
});

describe('EntityDetails with excludeTabs', () => {
  it("leaves the named tab out of an organization's tabs and keeps the setting's order", () => {
    const target = render({ type: 'organization', contents: SHIPPED_CONTENTS, excludeTabs: ['children'] });

    expect(tabsOf(target)).toEqual(['info', 'opinions']);
    expect(shownContentsOf(target)).toEqual(['info']);
  });

  it('renders no tab bar, and the content of the one tab that is left', () => {
    const target = render({
      type: 'organization',
      contents: { organization: ['children', 'opinions'] },
      excludeTabs: ['children']
    });

    expect(tabsOf(target)).toEqual([]);
    expect(shownContentsOf(target)).toEqual(['opinions']);
  });

  it('renders the info and opinions tabs when every configured tab is excluded', () => {
    const target = render({
      type: 'organization',
      contents: { organization: ['children'] },
      excludeTabs: ['children']
    });

    expect(tabsOf(target)).toEqual(['info', 'opinions']);
    expect(shownContentsOf(target)).toEqual(['info']);
  });

  it('filters the tabs an entity type has under an empty setting', () => {
    const target = render({ type: 'candidate', contents: {}, excludeTabs: ['info'] });

    expect(tabsOf(target)).toEqual([]);
    expect(shownContentsOf(target)).toEqual(['opinions']);
  });
});

describe('EntityDetails with a nominating party', () => {
  /** Mount the info tab of the candidate the party nominates, with organizations among the results sections. */
  function renderNominated(linkParent?: boolean): HTMLElement {
    fake.contents = { candidate: ['info'] };
    fake.sections = ['candidate', 'organization'];
    const target = document.createElement('div');
    document.body.appendChild(target);
    teardown.push(() => target.remove());
    const entity = dataRoot.findNominations({ entityType: 'candidate', entityId: 'candidate-1' })[0];
    const props = { entity, ...(linkParent === undefined ? {} : { linkParent }) };
    const component = mount(EntityDetails, { target, props: props as never });
    flushSync();
    teardown.push(() => unmount(component));
    return target.querySelector<HTMLElement>(CONTENT.info)!;
  }

  it('links the party to its results page', () => {
    const link = renderNominated().querySelector('a');
    expect(link?.getAttribute('href')).toBe('/results/somewhere');
    expect(link?.textContent).toContain('Test Party');
  });

  it('names the party without a link when linkParent is false', () => {
    const info = renderNominated(false);
    expect(info.textContent).toContain('Test Party');
    expect(info.querySelector('a')).toBeNull();
  });
});

describe('EntityDetails with ranking questions', () => {
  /** Mount a candidate's details on one tab in one app, with the voter's answers in the voter app. The candidate who has not ranked is mounted through its nomination, which lists the questions it has not answered. */
  function renderCandidate({
    id,
    tab,
    appType,
    voterAnswers = {}
  }: {
    id: string;
    tab: 'info' | 'opinions';
    appType: 'contestant' | 'voter';
    voterAnswers?: Record<string, { value: unknown }>;
  }): HTMLElement {
    fake.contents = { candidate: [tab] };
    fake.appType = appType;
    fake.voterAnswers = voterAnswers;
    const target = document.createElement('div');
    document.body.appendChild(target);
    teardown.push(() => target.remove());
    const entity =
      id === 'candidate-unranked'
        ? dataRoot.findNominations({ entityType: 'candidate', entityId: id })[0]
        : dataRoot.getEntity('candidate', id);
    const component = mount(EntityDetails, { target, props: { entity } as never });
    flushSync();
    teardown.push(() => unmount(component));
    return target;
  }

  /** The opinions tab's block of the question whose heading is `text`. */
  function opinionBlock(target: HTMLElement, text: string): HTMLElement {
    const block = [...target.querySelectorAll<HTMLElement>('[data-testid="opinion-question"]')].find(
      (element) => element.querySelector('h3')?.textContent?.trim() === text
    );
    expect(block, `the block of "${text}"`).toBeDefined();
    return block!;
  }

  function displayedLabels(element: Element): Array<string | undefined> {
    return [...element.querySelectorAll('[data-testid="ranking-display-label"]')].map((label) =>
      label.textContent?.trim()
    );
  }

  const RANKING = 'Rank the priorities';
  const LIKERT = 'Agree?';

  it("shows the candidate's own ranking in the Contestant App's preview", () => {
    const target = renderCandidate({ id: 'candidate-ranked', tab: 'opinions', appType: 'contestant' });
    const block = opinionBlock(target, RANKING);
    expect(block.querySelector('[data-testid="ranking-display"]')).not.toBeNull();
    expect(displayedLabels(block)).toEqual(['B', 'A']);
    expect(block.querySelector('[data-testid="ranking-compare"]')).toBeNull();
    expect(block.querySelector('[data-testid="opinion-question-input"]')).not.toBeNull();
    expect(opinionBlock(target, LIKERT).querySelector('[data-testid="opinion-question-input"]')).not.toBeNull();
  });

  it("shows the candidate's ranking beside the voter's when both have ranked", () => {
    const target = renderCandidate({
      id: 'candidate-ranked',
      tab: 'opinions',
      appType: 'voter',
      voterAnswers: { 'question-ranking': { value: ['a', 'b', 'c'] }, 'question-likert': { value: 'no' } }
    });
    const block = opinionBlock(target, RANKING);
    const table = block.querySelector<HTMLTableElement>('[data-testid="ranking-compare"]')!;
    expect(table).not.toBeNull();
    expect(table.caption?.textContent?.trim()).toBe(RANKING);
    const headings = [...table.querySelectorAll('thead th[scope="col"]')].map((th) => th.textContent?.trim());
    expect(headings.slice(1)).toEqual([
      dataRoot.getEntity('candidate', 'candidate-ranked').shortName,
      'questions.answers.yourAnswer'
    ]);
    expect(block.querySelector('[data-testid="ranking-display"]')).toBeNull();
    expect(block.querySelector('[data-testid="opinion-question-input"]')).not.toBeNull();
    expect(block.querySelector('[data-testid="opinion-ranking-heading"]')).toBeNull();
    expect(block.querySelector('[data-testid="opinion-question-missing-notice"]')).toBeNull();
    expect(opinionBlock(target, LIKERT).querySelector('[data-testid="opinion-question-input"]')).not.toBeNull();
  });

  it("shows the voter's ranking under the notice when the candidate has not ranked", () => {
    const target = renderCandidate({
      id: 'candidate-unranked',
      tab: 'opinions',
      appType: 'voter',
      voterAnswers: { 'question-ranking': { value: ['d', 'c'] } }
    });
    const block = opinionBlock(target, RANKING);
    expect(block.querySelector('[data-testid="opinion-question-missing-notice"]')?.textContent?.trim()).toBe(
      'questions.answers.entityHasntAnswered'
    );
    expect(block.querySelector('[data-testid="opinion-ranking-heading"]')?.textContent?.trim()).toBe(
      'questions.answers.yourAnswer'
    );
    expect(displayedLabels(block)).toEqual(['D', 'C']);
    expect(block.querySelector('[data-testid="ranking-compare"]')).toBeNull();
  });

  it("shows the candidate's ranking under the notice when the voter has not ranked", () => {
    const target = renderCandidate({ id: 'candidate-ranked', tab: 'opinions', appType: 'voter' });
    const block = opinionBlock(target, RANKING);
    expect(block.querySelector('[data-testid="opinion-question-missing-notice"]')?.textContent?.trim()).toBe(
      'questions.answers.youHaventAnswered'
    );
    expect(block.querySelector('[data-testid="opinion-ranking-heading"]')?.textContent?.trim()).toBe(
      dataRoot.getEntity('candidate', 'candidate-ranked').shortName
    );
    expect(displayedLabels(block)).toEqual(['B', 'A']);
    expect(block.querySelector('[data-testid="ranking-compare"]')).toBeNull();
  });

  it("shows the candidate's ranking under the notice when the voter's stored ranking holds no current choice", () => {
    const target = renderCandidate({
      id: 'candidate-ranked',
      tab: 'opinions',
      appType: 'voter',
      voterAnswers: { 'question-ranking': { value: ['gone'] } }
    });
    const block = opinionBlock(target, RANKING);
    expect(block.querySelector('[data-testid="opinion-question-missing-notice"]')?.textContent?.trim()).toBe(
      'questions.answers.youHaventAnswered'
    );
    expect(displayedLabels(block)).toEqual(['B', 'A']);
    expect(block.querySelector('[data-testid="ranking-compare"]')).toBeNull();
  });

  it('shows only the notice when neither has ranked', () => {
    const target = renderCandidate({ id: 'candidate-unranked', tab: 'opinions', appType: 'voter' });
    const block = opinionBlock(target, RANKING);
    expect(block.querySelector('[data-testid="opinion-question-missing-notice"]')?.textContent?.trim()).toBe(
      'questions.answers.bothHaventAnswered'
    );
    expect(block.querySelector('[data-testid="ranking-display"]')).toBeNull();
    expect(block.querySelector('[data-testid="ranking-compare"]')).toBeNull();
  });

  it('shows an info ranking as an ordered list with its unranked choices in a vertical info item', () => {
    const target = renderCandidate({ id: 'candidate-ranked', tab: 'info', appType: 'voter' });
    const display = target.querySelector('[data-testid="voter-entity-detail-info"] [data-testid="ranking-display"]');
    expect(display).not.toBeNull();
    expect(displayedLabels(display!)).toEqual(['C', 'A']);
    expect(target.querySelector('[data-testid="ranking-display-unranked"]')).not.toBeNull();
    const item = display!.closest('[data-testid="info-item"]');
    // A vertical info item stacks its label above its content
    expect(item?.classList.contains('grid-flow-row')).toBe(true);
  });

  it('has no WCAG 2.1 A or AA violation on the opinions tab with both rankings', async () => {
    const target = renderCandidate({
      id: 'candidate-ranked',
      tab: 'opinions',
      appType: 'voter',
      voterAnswers: { 'question-ranking': { value: ['a', 'b', 'c'] }, 'question-likert': { value: 'no' } }
    });
    await expectNoAxeViolations(target.querySelector('[data-testid="voter-entity-detail-opinions"]')!);
  });
});

describe('EntityDetails with question weights', () => {
  /** Mount the ranked candidate's opinions tab in one app, with weights on or off and the voter's weights. */
  function renderOpinions({
    appType,
    weightsEnabled,
    voterWeights = {}
  }: {
    appType: 'contestant' | 'voter';
    weightsEnabled: boolean;
    voterWeights?: Record<string, number>;
  }): HTMLElement {
    fake.contents = { candidate: ['opinions'] };
    fake.appType = appType;
    fake.weightsEnabled = weightsEnabled;
    fake.voterWeights = voterWeights;
    fake.voterAnswers = { 'question-likert': { value: 'no' } };
    const target = document.createElement('div');
    document.body.appendChild(target);
    teardown.push(() => target.remove());
    const component = mount(EntityDetails, {
      target,
      props: { entity: dataRoot.getEntity('candidate', 'candidate-ranked') } as never
    });
    flushSync();
    teardown.push(() => unmount(component));
    return target;
  }

  const WEIGHT = '[data-testid="opinion-question-weight"]';

  it("shows the voter's non-default weight under that question's heading only", () => {
    const target = renderOpinions({ appType: 'voter', weightsEnabled: true, voterWeights: { 'question-likert': 2 } });
    const lines = target.querySelectorAll<HTMLElement>(WEIGHT);
    expect(lines).toHaveLength(1);
    const block = lines[0].closest('[data-testid="opinion-question"]')!;
    expect(block.querySelector('h3')?.textContent?.trim()).toBe('Agree?');
    expect(lines[0].textContent).toContain('2×');
    const described = lines[0].querySelector<HTMLElement>('[aria-describedby]')!;
    const description = document.getElementById(described.getAttribute('aria-describedby')!);
    expect(description?.textContent?.trim()).toBe('Weight 2');
  });

  it('shows no weight line while weights are off', () => {
    const target = renderOpinions({ appType: 'voter', weightsEnabled: false, voterWeights: { 'question-likert': 2 } });
    expect(target.querySelector(WEIGHT)).toBeNull();
  });

  it("shows no weight line in the Contestant App's preview", () => {
    const target = renderOpinions({ appType: 'contestant', weightsEnabled: true });
    expect(target.querySelector(WEIGHT)).toBeNull();
  });

  it('has no WCAG 2.1 A or AA violation on the opinions tab with a weight line', async () => {
    const target = renderOpinions({ appType: 'voter', weightsEnabled: true, voterWeights: { 'question-likert': 2 } });
    await expectNoAxeViolations(target.querySelector('[data-testid="voter-entity-detail-opinions"]')!);
  });
});

describe('EntityDetails with editing', () => {
  function renderOpinions(
    appType: 'contestant' | 'voter',
    voterAnswers: typeof fake.voterAnswers = { 'question-likert': { value: 'no' } }
  ): HTMLElement {
    fake.contents = { candidate: ['opinions'] };
    fake.appType = appType;
    fake.voterAnswers = voterAnswers;
    const target = document.createElement('div');
    document.body.appendChild(target);
    teardown.push(() => target.remove());
    const component = mount(EntityDetails, {
      target,
      props: { entity: dataRoot.getEntity('candidate', 'candidate-ranked') } as never
    });
    flushSync();
    teardown.push(() => unmount(component));
    return target.querySelector<HTMLElement>('[data-testid="voter-entity-detail-opinions"]')!;
  }

  it('offers editing and pinning in the voter app when the project does', () => {
    fake.editing = true;
    fake.pinning = true;
    const opinions = renderOpinions('voter');
    expect(opinions.querySelectorAll('[data-testid="opinion-question-edit"]')).toHaveLength(2);
    expect(opinions.querySelectorAll('[data-testid="opinion-question-pin"]')).toHaveLength(2);
  });

  it('has no button on a question when the project offers neither', () => {
    expect(renderOpinions('voter').querySelector('[data-testid="opinion-question"] button')).toBeNull();
  });

  it("has no button and no notice about the voter in the Contestant App's preview", () => {
    fake.editing = true;
    fake.pinning = true;
    const opinions = renderOpinions('contestant');
    expect(opinions.querySelector('button')).toBeNull();
    expect(opinions.querySelector('[data-testid="opinion-question-missing-notice"]')).toBeNull();
    expect(opinions.querySelector('input[type="search"], input[type="text"]')).toBeNull();
  });

  /** The questions listed, which are told apart by their headings. */
  function listed(opinions: HTMLElement): Array<string | undefined> {
    return [...opinions.querySelectorAll('[data-testid="opinion-question"]')].map(
      (question) => question.textContent?.match(/Rank the priorities|Agree\?/)?.[0]
    );
  }

  function search(opinions: HTMLElement, text: string): void {
    const input = opinions.querySelector('input')!;
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
  }

  it('lists the questions that hold the searched text, and says when none does', () => {
    const opinions = renderOpinions('voter');
    function status(): string | null | undefined {
      return opinions.querySelector('[data-testid="entity-opinions-status"]')?.textContent;
    }
    expect(status()).toBeUndefined();
    search(opinions, 'agree');
    expect(listed(opinions)).toEqual(['Agree?']);
    expect(status()).toBe('entityList.controls.showingNumResults');
    vi.useFakeTimers();
    search(opinions, 'nothing of the kind');
    expect(listed(opinions)).toEqual([]);
    expect(status()).toBe('entityList.controls.noSearchResults');
    vi.advanceTimersByTime(TYPING_ANNOUNCEMENT_DELAY_MS);
    flushSync();
    expect(opinions.querySelector('[data-testid="text-filter-status"]')!.textContent!.trim()).toBe(
      'entityList.controls.noSearchResults'
    );
    search(opinions, '');
    expect(listed(opinions)).toHaveLength(2);
    expect(status()).toBeUndefined();
  });

  it('lists what the search finds in a folded category, which is folded again after it', async () => {
    teardown.push(endAnimationsAtOnce());
    fake.showCategoryTags = true;
    const opinions = renderOpinions('voter');
    function category(): HTMLElement | null {
      return opinions.querySelector<HTMLElement>('[data-testid="opinion-question-category"]');
    }
    category()!.click();
    flushSync();
    await vi.waitFor(() => expect(listed(opinions)).toEqual([]));
    search(opinions, 'agree');
    expect(listed(opinions)).toEqual(['Agree?']);
    expect(category()).toBeNull();
    search(opinions, '');
    expect(category()!.getAttribute('aria-expanded')).toBe('false');
    expect(listed(opinions)).toEqual([]);
  });

  it('offers no order by distance while there are no answers to compare', () => {
    const opinions = renderOpinions('voter', {});
    expect(listed(opinions)).toHaveLength(2);
    expect(opinions.querySelector('[data-testid="question-order"]')).toBeNull();
  });

  it('orders the questions as the voter has chosen, for the next entity too', () => {
    const opinions = renderOpinions('voter');
    expect(listed(opinions)).toEqual(['Rank the priorities', 'Agree?']);
    opinions.querySelector<HTMLElement>('[data-testid="question-order"]')!.click();
    flushSync();
    expect(opinions.querySelector('[data-testid="menu-item-difference"]')).toBeNull();
    opinions.querySelector<HTMLElement>('[data-testid="menu-item-distance"]')!.click();
    expect(fake.pickedQuestionOrder).toBe('distance');
    // The voter disagrees on the one question and has not answered the other.
    expect(listed(renderOpinions('voter'))).toEqual(['Agree?', 'Rank the priorities']);
  });
});

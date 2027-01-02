/**
 * The profile page of an entity of the Contestant App, mounted for real against a fake contestant context, with the real `MainContent`, `Input`, `QuestionInput` and `Button` below it.
 *
 * What this file holds:
 *
 * 1. **The identity section by entity type and name state.** Which name fields a profile has, whether they are locked, which sentence explains it and what a field is required for, for a candidate and for an organization in each of the three name states, and for a page whose selected entity is not known.
 * 2. **What is in the markup before the entity's data is in the store.** The fake store starts empty unless a case fills it, as the real one is on the server and on first paint.
 * 3. **The image and the colour.** The image's label per type, the Trash beside an image's thumbnail and what it hands the store, and the one colour field of an organization.
 * 4. **What an edit hands the store.** A name as a plain value by locale, a colour as an object holding `normal` alone, or `null`.
 * 5. **Nothing of the entity's nominations.** The page has no section, heading or field for them whatever the store holds, and looks nothing up on the data root.
 * 6. **The three outcomes of a save.** A stored save navigates, after the list of the user's entities is read again when it shows a stored property. A refused name and a failed save stay on the page, each with its own sentence in the one message region, and with focus on the Save button. A failed save reads the answers lock alone, and runs no load again unless that read finds answers locked: then the page's data is read again and the page shows the answers-locked note and no failure, with focus on the Return button. While the lock is read as open, or cannot be read, the page stays as it is, with its edits, and says that the save failed. The store's `save`, the lock's reader and the navigation module's `goto` and `refreshAll` are spies.
 * 7. **A field that holds an entry it refused.** While a web address field or the colour field holds an entry that is not one, or a ranking holds one its bounds do not accept, Save stores nothing: it stays focusable, is described by the sentence naming the field, and a press moves focus to the field, for a ranking to its first unranked choice. The sentence about the required fields describes Save while one is unanswered. An emptied ranking drafts the deletion of its stored answer, or drops its draft when none is stored.
 * 8. **The Save button's label and where a stored save leads.** The label follows the saved data with the draft, and the target follows the entity's task state as the save leaves it. The fake context's task state is the real `taskStateOf` over the box's saved facts, and a fake save rewrites the box before it resolves, so a case can tell a target read after the save from one computed before it.
 *
 * The fake context is the shared `fakeContestantContext`: its members are reactive behind getters over one raw state box, as the real accessors are. The box is raw so that the user data a case puts in it reaches an `Input` as the plain object the real store hands out. Messages are their keys, except the two locked name sentences, which are their keys followed by the support link's placeholder.
 */

import { log } from '@openvaa/app-shared';
import { DataRoot, PreferenceOrderQuestion, QUESTION_TYPE } from '@openvaa/data';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { hasActiveNavigationGuard } from '#lib/components/preventNavigation/navigationGuards.ts';
import { hasNomination, taskStateOf } from '#lib/contestant/tasks/taskState.ts';
import { fakeContestantContext } from '#lib/contexts/contestant/contestantContext.testUtils.svelte.ts';
import type { EntityNomination, EntityUserData, UserEntity } from '#lib/api/base/dataWriter.type.ts';
import type { ActAsState } from '#lib/auth/index.ts';
import type { TaskStateInput } from '#lib/contestant/tasks/taskState.ts';
import type { TaskStateOverrides } from '#lib/contexts/contestant/index.ts';

/** A question as the page and `QuestionInput` read one. */
type FakeQuestion = {
  id: string;
  name: string;
  info: string;
  type: 'text';
  /** A text question's subtype: `link` makes its field take a web address. */
  subtype?: 'link' | 'email';
  required: boolean;
  customData: { locked?: boolean; longText?: boolean };
  /** The question's category, which the grouping cases set. */
  category?: FakeCategory;
  isAnswered: (answer?: { value?: unknown } | null) => boolean;
};

/** A category as the page reads one. */
type FakeCategory = { id: string; name: string };

/** A fake question's `isAnswered`: any saved value answers it. */
function answeredByAnyValue(answer?: { value?: unknown } | null): boolean {
  return answer?.value != null && answer.value !== '';
}

/** Everything the page reads from the contestant context. */
type Box = {
  /** The administrator's act-as state, while one acts as the entity. */
  actAs: ActAsState | undefined;
  selectedEntity: UserEntity | undefined;
  answersLocked: boolean;
  current: EntityUserData<true> | undefined;
  hasUnsaved: boolean;
  /** The ids of the drafted answers. */
  unsavedQuestionIds: Array<string>;
  /** The saved answers by question id, without the draft. Unset, the current data's answers stand for them. */
  savedAnswers?: Record<string, unknown>;
  /** The staged properties. Unset, a case that is unsaved with no drafted answer stands for one staged property. */
  unsavedProperties?: Array<string>;
  infoQuestions: Array<FakeQuestion>;
  infoQuestionCategories: Array<FakeCategory>;
  unansweredRequiredInfoQuestions: Array<FakeQuestion>;
  opinionQuestions: Array<FakeQuestion>;
  unansweredOpinionQuestions: Array<FakeQuestion>;
  questionsReady: boolean;
  /** The nominations the page data holds for the entity, or nothing when it holds no entity. */
  nominations: Array<EntityNomination> | undefined;
};

const EMPTY_BOX: Box = {
  actAs: undefined,
  selectedEntity: undefined,
  answersLocked: false,
  current: undefined,
  hasUnsaved: false,
  unsavedQuestionIds: [],
  infoQuestions: [],
  infoQuestionCategories: [],
  unansweredRequiredInfoQuestions: [],
  opinionQuestions: [],
  unansweredOpinionQuestions: [],
  questionsReady: false,
  nominations: undefined
};

const {
  setProperty,
  resetProperty,
  setAnswer,
  resetAnswer,
  deleteAnswer,
  save,
  saveAnswers,
  resetUnsaved,
  goto,
  refreshAll,
  readAnswersLocked,
  getElection,
  getConstituency
} = vi.hoisted(() => ({
  readAnswersLocked: vi.fn(),
  getElection: vi.fn(),
  getConstituency: vi.fn(),
  setProperty: vi.fn(),
  resetProperty: vi.fn(),
  setAnswer: vi.fn(),
  resetAnswer: vi.fn(),
  deleteAnswer: vi.fn(),
  save: vi.fn(),
  saveAnswers: vi.fn(),
  resetUnsaved: vi.fn(),
  goto: vi.fn(),
  refreshAll: vi.fn()
}));

/** The published support address of the fake settings. */
const SUPPORT_EMAIL = 'support@example.org';

/** The sentences that hold a placeholder, each its key followed by the placeholder. Every other key translates to itself. */
const SENTENCES: Record<string, string> = {
  ...Object.fromEntries(
    [
      'dynamic.contestantAppBasicInfo.identity.name.locked.candidate',
      'dynamic.contestantAppBasicInfo.identity.name.locked.organization'
    ].map((key) => [key, `${key} {contactSupportLink}`])
  ),
  'contestantApp.common.answerOutsideLimit': 'contestantApp.common.answerOutsideLimit: {question}',
  'contestantApp.error.fileTooLarge': 'contestantApp.error.fileTooLarge: {maxFilesize}'
};

const { context, box } = fakeContestantContext(EMPTY_BOX, (held) => {
  /** The input of the entity's task state over the box's saved facts. */
  function inputOf(facts: typeof held.current): TaskStateInput {
    return {
      entityKnown: !!facts.selectedEntity && !!facts.nominations,
      hasNomination: hasNomination(facts.nominations),
      nominationEntryOffered: true,
      questionsReady: facts.questionsReady,
      unansweredRequiredInfoCount: facts.unansweredRequiredInfoQuestions.length,
      requiredNameMissing: false,
      opinionCount: facts.opinionQuestions.length,
      unansweredOpinionCount: facts.unansweredOpinionQuestions.length,
      firstUnansweredOpinionId: facts.unansweredOpinionQuestions[0]?.id
    };
  }
  return {
    appSettings: {
      admin: { email: SUPPORT_EMAIL },
      entities: { hideIfMissingAnswers: { candidate: false, organization: false } }
    },
    t: (key: string, params: Record<string, unknown> = {}) =>
      (SENTENCES[key] ?? key).replace(/\{(\w+)\}/g, (match, name: string) =>
        name in params ? String(params[name]) : match
      ),
    dataRoot: {
      get questions() {
        return held.current.infoQuestions;
      },
      getElection,
      getConstituency,
      formatCandidateName: ({ object }: { object: { firstName: string; lastName: string } }) =>
        `${object.firstName} ${object.lastName}`
    },
    userData: {
      get current() {
        return held.current.current;
      },
      get hasUnsaved() {
        return held.current.hasUnsaved;
      },
      get unsavedQuestionIds() {
        return held.current.unsavedQuestionIds;
      },
      get savedEntityData() {
        return { answers: held.current.savedAnswers ?? held.current.current?.entity.answers ?? {} };
      },
      get unsavedProperties() {
        const facts = held.current;
        return facts.unsavedProperties ?? (facts.hasUnsaved && facts.unsavedQuestionIds.length === 0 ? ['image'] : []);
      },
      setProperty,
      resetProperty,
      setAnswer,
      resetAnswer,
      deleteAnswer,
      save,
      saveAnswers,
      /** Every saver writes through `saveAnswers`, so a case reads the autosave's writes there. */
      answerSaver: () => saveAnswers,
      resetUnsaved
    },
    get infoQuestionCategories() {
      return held.current.infoQuestionCategories;
    },
    get requiredInfoQuestions() {
      return held.current.infoQuestions.filter((question) => question.required);
    },
    get nominationEntryOffered() {
      return true;
    },
    /** The entity's task state over the box's saved facts. It is not known while the box holds no entity or no list of nominations. */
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
    video: { hasContent: false },
    setRouteTitle: () => undefined,
    pageStyles: { use: () => undefined }
  })
}));

// The other members stay the resolvable stubs: components the page reaches import them too.
vi.mock('$app/navigation', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  goto,
  refreshAll
}));

vi.mock('#lib/contestant/utils/readAnswersLocked.ts', () => ({ readAnswersLocked }));

// jsdom draws no canvas: a turn gets a drawn file, and the rest of the image module is its own.
vi.mock('#lib/components/input/imageEditor/imageEdits.ts', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadImage: async () => new Image(),
  renderImage: async () => ({ blob: new Blob(['drawn'], { type: 'image/png' }), type: 'image/png' })
}));

const { getNotices, requestNameChange, dismissNotice } = vi.hoisted(() => ({
  getNotices: vi.fn(),
  requestNameChange: vi.fn(),
  dismissNotice: vi.fn()
}));

// The name request's notices and the request itself go through a writer of their own.
vi.mock('#lib/contexts/utils/prepareDataWriter.ts', () => ({
  prepareDataWriter: () => ({ getNotices, requestNameChange, dismissNotice })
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

const IDENTITY = '[data-testid="contestant-profile-identity"]';
const LOCKED_NOTE = '[data-testid="contestant-answers-locked-warning"]';
const SUPPORT_BUTTON = '[data-testid="contestant-contact-support"]';
const NAME_NOTE = '[data-testid="contestant-profile-name-note"]';
const NAME_NOTE_ID = 'profile-name-note';
const FIRST_NAME = '[data-testid="profile-first-name"]';
const LAST_NAME = '[data-testid="profile-last-name"]';
const NAME = '[data-testid="profile-name"]';
const SHORT_NAME = '[data-testid="profile-short-name"]';
const COLOR = '[data-testid="profile-color"]';
const COLOR_HEX = '[data-testid="profile-color-hex"]';
const IMAGE = '[data-testid="profile-image-upload"]';
const IMAGE_REMOVE = '[data-testid="profile-image-remove"]';
const IMAGE_UPLOAD = '[data-testid="input-image-upload"]';
const SUBMIT = '[data-testid="profile-submit"]';
const RETURN = '[data-testid="profile-return"]';
const TOGGLE = '[data-testid="multilingual-toggle"]';
const SAVE_MESSAGE = '[data-testid="profile-save-message"]';

/** The key of the badge's screen-reader text. */
const REQUIRED = 'common.required';
const LOCKED_INFO_SENTENCE = 'dynamic.contestantAppBasicInfo.identity.lockedInfo';

/** The key of the sentence that says answers can no longer be edited. */
const LOCKED_SENTENCE = 'contestantApp.common.editingNotAllowed';

/** The key of the sentence that says the entity is hidden from voters. */
const HIDDEN_SENTENCE = 'contestantApp.common.isHiddenBecauseMissing';

const ENTITY_ID = '11111111-1111-4111-8111-111111111111';

const CANDIDATE: UserEntity = {
  type: 'candidate',
  id: ENTITY_ID,
  firstName: 'Ada',
  lastName: 'Alpha',
  confirmed: false
};
const PARTY: UserEntity = { type: 'organization', id: ENTITY_ID, name: 'Esimerkkipuolue', confirmed: false };

/** The user data of a candidate, as the store hands it out. */
function candidateData(names: { firstName: string; lastName: string } = CANDIDATE_NAMES): EntityUserData<true> {
  return {
    entity: { type: 'candidate', id: ENTITY_ID, ...names, answers: {} },
    nominations: []
  } as unknown as EntityUserData<true>;
}
const CANDIDATE_NAMES = { firstName: 'Ada', lastName: 'Alpha' };

/** The user data of an organization, as the store hands it out: its names by locale beside the entity. */
function partyData({
  name = { fi: 'Esimerkkipuolue' },
  shortName = null,
  color
}: {
  name?: Record<string, string> | null;
  shortName?: Record<string, string> | null;
  color?: { normal: string; dark?: string };
} = {}): EntityUserData<true> {
  return {
    entity: { type: 'organization', id: ENTITY_ID, name: 'Esimerkkipuolue', answers: {}, ...(color && { color }) },
    localizedNames: { name, shortName },
    nominations: []
  } as unknown as EntityUserData<true>;
}

/** A nomination of the entity, as the store hands one out. */
const NOMINATION: EntityNomination = {
  id: '22222222-2222-4222-8222-222222222222',
  electionId: '33333333-3333-4333-8333-333333333333',
  electionName: 'Vaalit',
  constituencyId: '44444444-4444-4444-8444-444444444444',
  constituencyName: 'Vaalipiiri',
  electionRound: 1,
  electionSymbol: '77',
  confirmed: true,
  confirmedUnder: 0,
  customData: null,
  updatedAt: '2026-10-01T12:00:00+00:00',
  writable: true
};

const NOMINATIONS_SECTION = '[data-testid="contestant-profile-nominations"]';
const NOMINATION_FIELDS = '[data-testid="nomination-constituency"], [data-testid="nomination-election-symbol"]';

/** An info question that its custom data locks. */
const LOCKED_QUESTION: FakeQuestion = {
  id: 'q-locked',
  name: 'Locked question',
  info: '',
  type: 'text',
  isAnswered: answeredByAnyValue,
  required: false,
  customData: { locked: true }
};

let teardown: Array<() => void> = [];

beforeEach(() => {
  vi.spyOn(log, 'error').mockImplementation(() => undefined);
  // A data root that holds no election and no constituency: a lookup throws.
  getElection.mockImplementation((id: string) => {
    throw new Error(`Child in collection elections with id ${id} not found`);
  });
  getConstituency.mockImplementation((id: string) => {
    throw new Error(`Child in collection constituencies with id ${id} not found`);
  });
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  box.current = EMPTY_BOX;
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

/** Mount the page for a state of the context. */
function render(state: Partial<Box>): HTMLElement {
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

function identityOf(target: HTMLElement): HTMLElement {
  const section = target.querySelector<HTMLElement>(IDENTITY);
  expect(section, 'the identity section should be rendered').not.toBeNull();
  return section!;
}

function inputOf(target: HTMLElement, selector: string): HTMLInputElement {
  const input = target.querySelector<HTMLInputElement>(selector);
  expect(input, `${selector} should be rendered`).not.toBeNull();
  return input!;
}

/** Every text field of a multilingual field's container. */
function fieldsOf(target: HTMLElement, container: string): Array<HTMLInputElement> {
  const element = target.querySelector(container);
  expect(element, `${container} should be rendered`).not.toBeNull();
  return [...element!.querySelectorAll<HTMLInputElement>('input[type="text"]')];
}

/** The box of a single-line input's label, with its badges. */
function labelBoxOf(input: HTMLInputElement): HTMLElement {
  const box = input.labels?.[0].parentElement;
  expect(box, 'the input should have a label').toBeTruthy();
  return box!;
}

/** Assert that a name note is the start-aligned locked sentence of a key, with one button in place of its placeholder that opens the support form, and no email link. */
function expectLockedSentence(note: Element | null, key: string): void {
  expect(note?.tagName).toBe('P');
  expect(note?.textContent).toBe(`${key} contestantApp.common.contactSupportLink`);
  expect(note?.classList.contains('mx-md')).toBe(true);
  expect(note?.classList.contains('text-start')).toBe(true);
  expect(note?.classList.contains('text-center')).toBe(false);
  expect(note?.querySelectorAll('a')).toHaveLength(0);
  const controls = note?.querySelectorAll('button') ?? [];
  expect(controls).toHaveLength(1);
  expect(controls[0].getAttribute('type')).toBe('button');
  expect(controls[0].textContent).toBe('contestantApp.common.contactSupportLink');
}

function submitOf(target: HTMLElement): HTMLButtonElement {
  const submit = target.querySelector<HTMLButtonElement>(SUBMIT);
  expect(submit, 'the Save button should be rendered').not.toBeNull();
  return submit!;
}

function saveMessageOf(target: HTMLElement): HTMLElement {
  const region = target.querySelector<HTMLElement>(SAVE_MESSAGE);
  expect(region, 'the message region should be rendered').not.toBeNull();
  return region!;
}

/** Let the submit handler's awaited calls settle, then apply the state they wrote. */
async function settle(): Promise<void> {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
  flushSync();
}

/** Press Save and let the handler run as far as it can. */
async function pressSave(target: HTMLElement): Promise<void> {
  submitOf(target).click();
  await settle();
}

/** A promise a case settles by hand, for a call that is still in flight. */
function deferred(): { promise: Promise<void>; resolve: () => void; reject: (reason: unknown) => void } {
  let resolve!: () => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Commit a value to a field, as leaving the field does. */
function commit(field: HTMLInputElement, value: string): void {
  field.value = value;
  field.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
}

describe('profile page — a candidate', () => {
  it('renders both name inputs locked for a confirmed candidate before the store holds its data', () => {
    const target = render({ selectedEntity: { ...CANDIDATE, confirmed: true } });

    const identity = identityOf(target);
    expect(identity.dataset.entityType).toBe('candidate');
    expect(identity.dataset.nameState).toBe('locked-confirmed');

    const firstName = inputOf(identity, FIRST_NAME);
    const lastName = inputOf(identity, LAST_NAME);
    expect(firstName.disabled).toBe(true);
    expect(lastName.disabled).toBe(true);
    expect(firstName.value).toBe('Ada');
    expect(lastName.value).toBe('Alpha');
    expect(firstName.getAttribute('autocomplete')).toBe('given-name');
    expect(lastName.getAttribute('autocomplete')).toBe('family-name');
    expect(firstName.compareDocumentPosition(lastName) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(labelBoxOf(firstName).textContent).not.toContain(REQUIRED);

    const note = identity.querySelector(NAME_NOTE);
    expect(note?.id).toBe(NAME_NOTE_ID);
    expectLockedSentence(note, 'dynamic.contestantAppBasicInfo.identity.name.locked.candidate');
    expect(firstName.getAttribute('aria-describedby')).toContain(NAME_NOTE_ID);

    expect(target.querySelector(NAME)).toBeNull();
    expect(target.querySelector(COLOR)).toBeNull();
  });

  it('renders both name inputs enabled and required for an unconfirmed candidate', () => {
    const target = render({ selectedEntity: CANDIDATE, current: candidateData() });

    const identity = identityOf(target);
    expect(identity.dataset.entityType).toBe('candidate');
    expect(identity.dataset.nameState).toBe('editable');
    for (const selector of [FIRST_NAME, LAST_NAME]) {
      const input = inputOf(identity, selector);
      expect(input.disabled).toBe(false);
      expect(input.getAttribute('aria-required')).toBe('true');
      expect(labelBoxOf(input).textContent).not.toContain(REQUIRED);
    }
    expect(inputOf(identity, FIRST_NAME).getAttribute('autocomplete')).toBe('given-name');
    expect(inputOf(identity, LAST_NAME).getAttribute('autocomplete')).toBe('family-name');
    expect(identity.querySelector(NAME_NOTE)?.textContent).toBe(
      'dynamic.contestantAppBasicInfo.identity.name.editable.candidate'
    );
    expect(identity.querySelector(`${NAME_NOTE} a`)).toBeNull();
  });

  it('shows the required badge on a blank first name of an unconfirmed candidate', () => {
    const target = render({
      selectedEntity: CANDIDATE,
      current: candidateData({ firstName: '', lastName: 'Alpha' })
    });

    expect(labelBoxOf(inputOf(target, FIRST_NAME)).textContent).toContain(REQUIRED);
    expect(labelBoxOf(inputOf(target, LAST_NAME)).textContent).not.toContain(REQUIRED);
    expect(inputOf(target, SUBMIT).hasAttribute('disabled')).toBe(false);
  });

  it('labels the image as a candidate’s', () => {
    const target = render({ selectedEntity: CANDIDATE, current: candidateData() });

    expect(target.querySelector(`${IMAGE} label`)?.textContent).toBe('common.entityImage.candidate');
  });
});

describe('profile page — whether the entity’s data is loaded', () => {
  it.each([
    ['a candidate', CANDIDATE, candidateData],
    ['an organization', PARTY, partyData]
  ])('says on the identity section that the data of %s is loaded only once the store holds it', (_, entity, data) => {
    const target = render({ selectedEntity: entity });
    const identity = identityOf(target);
    expect(identity.dataset.entityLoaded).toBe('false');

    box.set({ current: data() });
    flushSync();
    expect(identityOf(target)).toBe(identity);
    expect(identity.dataset.entityLoaded).toBe('true');

    box.set({ current: undefined });
    flushSync();
    expect(identity.dataset.entityLoaded).toBe('false');
  });
});

describe('profile page — nothing of the entity’s nominations', () => {
  const CASES: Array<[string, UserEntity, EntityUserData<true>, string]> = [
    [
      'a candidate with a nomination',
      CANDIDATE,
      { ...candidateData(), nominations: [NOMINATION] },
      'dynamic.contestantAppBasicInfo.identity.title.candidate'
    ],
    ['a candidate with none', CANDIDATE, candidateData(), 'dynamic.contestantAppBasicInfo.identity.title.candidate'],
    [
      'an organization with a nomination',
      PARTY,
      { ...partyData(), nominations: [NOMINATION] },
      'dynamic.contestantAppBasicInfo.identity.title.organization'
    ],
    ['an organization with none', PARTY, partyData(), 'dynamic.contestantAppBasicInfo.identity.title.organization']
  ];

  it.each(CASES)(
    'renders no nominations section, heading or field for %s',
    (_, selectedEntity, current, identityTitle) => {
      const target = render({ selectedEntity, current });

      expect(target.querySelector(NOMINATIONS_SECTION)).toBeNull();
      expect(target.querySelectorAll(NOMINATION_FIELDS)).toHaveLength(0);
      expect([...target.querySelectorAll('h2')].map((heading) => heading.textContent)).toEqual([
        identityTitle,
        'contestantApp.basicInfo.editableInfos.title'
      ]);
    }
  );

  it.each(CASES.filter(([, , current]) => current.nominations.length > 0))(
    'looks nothing up on a data root that holds no election, and logs nothing, for %s',
    (_, selectedEntity, current) => {
      render({ selectedEntity, current });

      expect(getElection).not.toHaveBeenCalled();
      expect(getConstituency).not.toHaveBeenCalled();
      expect(log.error).not.toHaveBeenCalled();
    }
  );
});

describe('profile page — an organization', () => {
  it('renders an editable name that requires the default locale, an optional short name and one colour field', () => {
    const target = render({ selectedEntity: PARTY, current: partyData() });

    const identity = identityOf(target);
    expect(identity.dataset.entityType).toBe('organization');
    expect(identity.dataset.nameState).toBe('editable');
    expect(identity.querySelector(NAME_NOTE)?.textContent).toBe(
      'dynamic.contestantAppBasicInfo.identity.name.editable.organization'
    );
    expect(identity.querySelector(`${NAME_NOTE} a`)).toBeNull();

    // The name: the required locale's field is shown with the translations hidden, and the value has no entry in it.
    const nameFields = fieldsOf(identity, NAME);
    expect(nameFields.map((field) => field.lang)).toEqual(['en']);
    expect(nameFields[0].disabled).toBe(false);
    expect(nameFields[0].getAttribute('aria-required')).toBe('true');
    expect(nameFields[0].getAttribute('aria-describedby')).toContain(NAME_NOTE_ID);
    expect(identity.querySelector(NAME)?.textContent).toContain(REQUIRED);
    expect(identity.querySelector(NAME)?.textContent).toContain('components.input.requiredLocaleInfo');

    // The short name: never required, with its own help line.
    const shortNameFields = fieldsOf(identity, SHORT_NAME);
    expect(shortNameFields).toHaveLength(1);
    expect(shortNameFields[0].disabled).toBe(false);
    expect(shortNameFields[0].hasAttribute('aria-required')).toBe(false);
    expect(identity.querySelector(SHORT_NAME)?.textContent).not.toContain(REQUIRED);
    expect(identity.querySelector(SHORT_NAME)?.textContent).toContain('contestantApp.basicInfo.shortNameInfo');

    expect(identity.querySelector(FIRST_NAME)).toBeNull();
    expect(identity.querySelector(LAST_NAME)).toBeNull();
    expect(target.querySelectorAll(COLOR)).toHaveLength(1);
    expect(target.querySelector(`${IMAGE} label`)?.textContent).toBe('common.entityImage.organization');
    expect(target.querySelector(IMAGE)?.textContent).toContain('contestantApp.basicInfo.logoInfo');
  });

  it('shows no required badge once the default locale holds a name', () => {
    const target = render({
      selectedEntity: PARTY,
      current: partyData({ name: { en: 'Example Party', fi: 'Esimerkkipuolue' } })
    });

    expect(target.querySelector(NAME)?.textContent).not.toContain(REQUIRED);
    expect(fieldsOf(target, NAME)[0].value).toBe('Example Party');
  });

  it('renders both fields locked with no badge for a confirmed organization, and its colour editable', () => {
    const target = render({
      selectedEntity: { ...PARTY, confirmed: true },
      current: partyData({ shortName: { fi: 'EP' }, color: { normal: '#2546a8' } })
    });

    const identity = identityOf(target);
    expect(identity.dataset.nameState).toBe('locked-confirmed');
    const note = identity.querySelector(NAME_NOTE);
    expect(note?.id).toBe(NAME_NOTE_ID);
    expectLockedSentence(note, 'dynamic.contestantAppBasicInfo.identity.name.locked.organization');
    for (const container of [NAME, SHORT_NAME]) {
      const fields = fieldsOf(identity, container);
      expect(fields.length).toBeGreaterThan(0);
      for (const field of fields) {
        expect(field.disabled).toBe(true);
        expect(field.hasAttribute('aria-required')).toBe(false);
        expect(field.getAttribute('aria-describedby')).toContain(NAME_NOTE_ID);
      }
      expect(identity.querySelector(container)?.textContent).not.toContain(REQUIRED);
      expect(identity.querySelector(container)?.textContent).toContain('common.locked');
    }
    expect(identity.querySelector(NAME)?.textContent).not.toContain('components.input.requiredLocaleInfo');
    expect(identity.querySelector(SHORT_NAME)?.textContent).not.toContain('contestantApp.basicInfo.shortNameInfo');

    const hex = inputOf(target, COLOR_HEX);
    expect(hex.disabled).toBe(false);
    expect(hex.value).toBe('#2546a8');
  });

  it('locks the names, the colour and the image without a name sentence while answers are locked', () => {
    const target = render({
      selectedEntity: PARTY,
      answersLocked: true,
      current: partyData({ color: { normal: '#2546a8' } })
    });

    const identity = identityOf(target);
    expect(identity.dataset.entityType).toBe('organization');
    expect(identity.dataset.nameState).toBe('locked-answers');
    expect(identity.querySelector(NAME_NOTE)).toBeNull();
    for (const container of [NAME, SHORT_NAME]) {
      for (const field of fieldsOf(identity, container)) {
        expect(field.disabled).toBe(true);
        expect(field.getAttribute('aria-describedby') ?? '').not.toContain(NAME_NOTE_ID);
      }
      expect(identity.querySelector(container)?.textContent).not.toContain(REQUIRED);
    }
    expect(target.querySelector(`[aria-describedby~="${NAME_NOTE_ID}"]`)).toBeNull();

    expect(inputOf(target, COLOR_HEX).disabled).toBe(true);
    expect(target.querySelector(`${IMAGE} ${IMAGE_UPLOAD}`)).toBeNull();
    expect(target.querySelector(SUBMIT)).toBeNull();
    expect(target.querySelector(RETURN)).not.toBeNull();
  });
});

describe('profile page — an administrator acting as the entity', () => {
  it.each([
    ['an unconfirmed candidate', CANDIDATE],
    ['a confirmed candidate', { ...CANDIDATE, confirmed: true }]
  ] as const)('locks the names of %s without a name sentence', (_, entity) => {
    const target = render({
      actAs: { entityType: 'candidate', entityId: ENTITY_ID, contestantLock: 'open' },
      selectedEntity: entity,
      current: candidateData()
    });

    const identity = identityOf(target);
    expect(identity.dataset.nameState).toBe('locked-act-as');
    expect(inputOf(identity, FIRST_NAME).disabled).toBe(true);
    expect(inputOf(identity, LAST_NAME).disabled).toBe(true);
    expect(identity.querySelector(NAME_NOTE)).toBeNull();
  });
});

describe('profile page — a selected entity that is not known', () => {
  it('renders a candidate’s fields, every one locked, with no name sentence', () => {
    const target = render({ selectedEntity: undefined });

    const identity = identityOf(target);
    expect(identity.dataset.nameState).toBe('locked-answers');
    expect(identity.hasAttribute('data-entity-type')).toBe(false);
    expect(inputOf(identity, FIRST_NAME).disabled).toBe(true);
    expect(inputOf(identity, LAST_NAME).disabled).toBe(true);
    expect(identity.querySelector(NAME_NOTE)).toBeNull();
    expect(target.querySelector(NAME)).toBeNull();
    expect(target.querySelector(COLOR)).toBeNull();
  });
});

describe('profile page — the locked info questions', () => {
  it('renders neither the locked-info sentence nor a locked field when no locked info question is listed', () => {
    const target = render({ selectedEntity: PARTY, current: partyData() });

    const identity = identityOf(target);
    expect(identity.textContent).not.toContain(LOCKED_INFO_SENTENCE);
    expect(identity.querySelector('[placeholder*="emptyPlaceholder"]')).toBeNull();
  });

  it('renders the sentence and the locked field when one is listed, with the placeholder of the entity’s type', () => {
    const target = render({ selectedEntity: PARTY, current: partyData(), infoQuestions: [LOCKED_QUESTION] });

    const identity = identityOf(target);
    expect(identity.textContent).toContain(LOCKED_INFO_SENTENCE);
    const input = [...identity.querySelectorAll('input')].at(-1);
    expect(input?.disabled).toBe(true);
    expect(input?.placeholder).toBe('dynamic.contestantAppBasicInfo.identity.emptyPlaceholder.organization');
  });

  it('keeps a candidate’s names before the locked info questions', () => {
    const target = render({
      selectedEntity: { ...CANDIDATE, confirmed: true },
      current: candidateData(),
      infoQuestions: [LOCKED_QUESTION]
    });

    const inputs = [...identityOf(target).querySelectorAll('input')];
    expect(inputs.map((input) => input.dataset.testid)).toEqual(['profile-first-name', 'profile-last-name', undefined]);
    expect(inputs[2].placeholder).toBe('dynamic.contestantAppBasicInfo.identity.emptyPlaceholder.candidate');
  });
});

describe('profile page — removing the image', () => {
  /** An image as the store hands out a stored one. */
  const STORED_IMAGE = { url: 'https://example.test/portrait.png' };

  /** The user data of a candidate whose portrait is stored. */
  function candidateWithImage(): EntityUserData<true> {
    const data = candidateData();
    return { ...data, entity: { ...data.entity, image: STORED_IMAGE } } as unknown as EntityUserData<true>;
  }

  function removeOf(target: HTMLElement): HTMLButtonElement {
    const remove = target.querySelector<HTMLButtonElement>(`${IMAGE} ${IMAGE_REMOVE}`);
    expect(remove, 'the Trash should be rendered inside the image field').not.toBeNull();
    return remove!;
  }

  it('offers the Trash inside the field of a candidate’s portrait, named for the portrait, and stages no image when pressed', async () => {
    const target = render({ selectedEntity: CANDIDATE, current: candidateWithImage() });

    const remove = removeOf(target);
    expect(remove.getAttribute('aria-label')).toBe('contestantApp.basicInfo.removeImage.candidate');
    expect(remove.disabled).toBe(false);
    remove.click();
    await settle();

    expect(setProperty).toHaveBeenCalledTimes(1);
    expect(setProperty).toHaveBeenCalledWith('candidate', 'image', null);
    expect(resetProperty).not.toHaveBeenCalled();
  });

  it('moves focus to the upload button once the image has gone with the Trash', async () => {
    const target = render({ selectedEntity: CANDIDATE, current: candidateWithImage() });
    setProperty.mockImplementation((_type: string, _property: 'image', image: null) => {
      const current = box.current.current!;
      box.set({ current: { ...current, entity: { ...current.entity, image } } as EntityUserData<true> });
    });

    removeOf(target).click();
    await settle();

    expect(target.querySelector(IMAGE_REMOVE)).toBeNull();
    expect(target.querySelector(`${IMAGE} img`)).toBeNull();
    const upload = target.querySelector(`${IMAGE} ${IMAGE_UPLOAD}`);
    expect(upload, 'the upload button').not.toBeNull();
    expect(document.activeElement).toBe(upload);
  });

  it('offers the Trash inside the field of an organization’s logo, named for the logo, and stages no image when pressed', async () => {
    const data = partyData();
    const target = render({
      selectedEntity: PARTY,
      current: { ...data, entity: { ...data.entity, image: STORED_IMAGE } } as unknown as EntityUserData<true>
    });

    const remove = removeOf(target);
    expect(remove.getAttribute('aria-label')).toBe('contestantApp.basicInfo.removeImage.organization');
    remove.click();
    await settle();

    expect(setProperty).toHaveBeenCalledTimes(1);
    expect(setProperty).toHaveBeenCalledWith('organization', 'image', null);
  });

  it('stages nothing, and takes the staged image back, when a stored portrait is turned all the way round', async () => {
    const target = render({ selectedEntity: CANDIDATE, current: candidateWithImage() });

    for (let turns = 1; turns <= 3; turns++) {
      target.querySelector<HTMLButtonElement>(`${IMAGE} [data-testid="input-image-turn"]`)!.click();
      await vi.waitFor(() => expect(setProperty).toHaveBeenCalledTimes(turns));
      flushSync();
    }
    expect(setProperty.mock.calls.every(([, , image]) => image.file instanceof File)).toBe(true);
    expect(resetProperty).not.toHaveBeenCalled();

    target.querySelector<HTMLButtonElement>(`${IMAGE} [data-testid="input-image-turn"]`)!.click();
    await vi.waitFor(() => expect(resetProperty).toHaveBeenCalledWith('image'));
    expect(setProperty).toHaveBeenCalledTimes(3);
  });

  it('offers no Remove while the image field shows no image', () => {
    const target = render({ selectedEntity: CANDIDATE, current: candidateData() });

    expect(target.querySelector(IMAGE)).not.toBeNull();
    expect(target.querySelector(IMAGE_REMOVE)).toBeNull();
  });

  it('offers no Remove while answers are locked', () => {
    const target = render({ selectedEntity: CANDIDATE, current: candidateWithImage(), answersLocked: true });

    expect(target.querySelector(`${IMAGE} img`)).not.toBeNull();
    expect(target.querySelector(IMAGE_REMOVE)).toBeNull();
  });
});

describe('profile page — what an edit hands the store', () => {
  it('stages an edited name as a plain value by locale', () => {
    const target = render({ selectedEntity: PARTY, current: partyData() });

    commit(fieldsOf(target, NAME)[0], 'Example Party');

    expect(setProperty).toHaveBeenCalledTimes(1);
    const [type, property, value] = setProperty.mock.calls[0];
    expect(type).toBe('organization');
    expect(property).toBe('name');
    expect(() => structuredClone(value)).not.toThrow();
    expect(value).toEqual({ fi: 'Esimerkkipuolue', en: 'Example Party' });
  });

  it('stages an edited short name under its own property', () => {
    const target = render({ selectedEntity: PARTY, current: partyData() });

    commit(fieldsOf(target, SHORT_NAME)[0], 'EP');

    expect(setProperty).toHaveBeenCalledTimes(1);
    expect(setProperty.mock.calls[0][0]).toBe('organization');
    expect(setProperty.mock.calls[0][1]).toBe('shortName');
    expect(setProperty.mock.calls[0][2]).toEqual({ en: 'EP' });
  });

  it('stages nothing when the translations are expanded', () => {
    const target = render({ selectedEntity: PARTY, current: partyData() });

    target.querySelector<HTMLElement>(`${NAME} ${TOGGLE}`)!.click();
    flushSync();

    expect(fieldsOf(target, NAME).map((field) => field.lang)).toEqual(['en', 'fi', 'sv']);
    expect(setProperty).not.toHaveBeenCalled();
  });

  it('stages a candidate’s edited first name as a string', () => {
    const target = render({ selectedEntity: CANDIDATE, current: candidateData() });

    commit(inputOf(target, FIRST_NAME), 'Adah');

    expect(setProperty).toHaveBeenCalledTimes(1);
    expect(setProperty).toHaveBeenCalledWith('candidate', 'firstName', 'Adah');
  });

  it('stages a colour as an object holding the normal colour alone', () => {
    const target = render({ selectedEntity: PARTY, current: partyData() });

    commit(inputOf(target, COLOR_HEX), '#2546A8');

    expect(setProperty).toHaveBeenCalledTimes(1);
    expect(setProperty).toHaveBeenCalledWith('organization', 'color', { normal: '#2546a8' });
    expect(Object.keys(setProperty.mock.calls[0][2])).toEqual(['normal']);
  });

  it('stages null when the colour is emptied', () => {
    const target = render({
      selectedEntity: PARTY,
      current: partyData({ color: { normal: '#2546a8', dark: '#8899ff' } })
    });

    commit(inputOf(target, COLOR_HEX), '');

    expect(setProperty).toHaveBeenCalledTimes(1);
    expect(setProperty).toHaveBeenCalledWith('organization', 'color', null);
  });
});

describe('profile page — the instructions', () => {
  it('reads the standard instructions of the entity’s type while the question data is not loaded', () => {
    const target = render({ selectedEntity: PARTY, current: partyData(), questionsReady: false });

    expect(target.textContent).toContain('contestantApp.basicInfo.instructions.organization');
    expect(target.textContent).not.toContain('contestantApp.basicInfo.instructionsNoQuestions.organization');
  });

  it('reads the standard instructions when the entity has an opinion question to answer', () => {
    const target = render({
      selectedEntity: CANDIDATE,
      current: candidateData(),
      questionsReady: true,
      opinionQuestions: [{ ...LOCKED_QUESTION, id: 'q-opinion', customData: {} }]
    });

    expect(target.textContent).toContain('contestantApp.basicInfo.instructions.candidate');
    expect(target.textContent).not.toContain('contestantApp.basicInfo.instructionsNoQuestions.candidate');
  });

  it('reads the no-questions instructions of the entity’s type once the question data shows none', () => {
    const target = render({ selectedEntity: PARTY, current: partyData(), questionsReady: true, opinionQuestions: [] });

    expect(target.textContent).toContain('contestantApp.basicInfo.instructionsNoQuestions.organization');
  });
});

describe('profile page — the outcomes of a save', () => {
  /** What the database's refusal of a write reads like: it names the row. */
  const RAISED_TEXT = 'Entity name is immutable once confirmed: column public.organizations.name on row 11111111';

  beforeEach(() => {
    refreshAll.mockResolvedValue(undefined);
    goto.mockResolvedValue(undefined);
    readAnswersLocked.mockResolvedValue(false);
  });

  it('holds an empty alert region before any save', () => {
    const target = render({ selectedEntity: PARTY, current: partyData() });

    const region = saveMessageOf(target);
    expect(region.getAttribute('role')).toBe('alert');
    expect(region.hasAttribute('data-outcome')).toBe(false);
    expect(region.textContent?.trim()).toBe('');
  });

  it('navigates without reading the list again when no listed property was stored', async () => {
    save.mockResolvedValue({ type: 'success', listedPropertySaved: false });
    const target = render({ selectedEntity: PARTY, current: partyData() });

    await pressSave(target);

    expect(save).toHaveBeenCalledTimes(1);
    expect(refreshAll).not.toHaveBeenCalled();
    expect(goto).toHaveBeenCalledTimes(1);
    expect(goto).toHaveBeenCalledWith('/route/ContestantAppEntityHome');
    expect(saveMessageOf(target).hasAttribute('data-outcome')).toBe(false);
  });

  it('reads the list again before it navigates when a listed property was stored, and keeps saving until then', async () => {
    save.mockResolvedValue({ type: 'success', listedPropertySaved: true });
    const reread = deferred();
    refreshAll.mockReturnValue(reread.promise);
    const target = render({ selectedEntity: PARTY, current: partyData() });

    await pressSave(target);

    expect(refreshAll).toHaveBeenCalledTimes(1);
    expect(goto).not.toHaveBeenCalled();
    expect(submitOf(target).disabled).toBe(true);
    expect(submitOf(target).textContent).toContain('common.saving');
    // The fields stay as they are while the save is in flight.
    expect(fieldsOf(target, NAME)[0].disabled).toBe(false);

    reread.resolve();
    await settle();

    expect(goto).toHaveBeenCalledTimes(1);
    expect(saveMessageOf(target).hasAttribute('data-outcome')).toBe(false);
  });

  it('navigates and reports no failure when the list cannot be read again after a stored save', async () => {
    save.mockResolvedValue({ type: 'success', listedPropertySaved: true });
    refreshAll.mockRejectedValue(new Error('the load failed'));
    const target = render({ selectedEntity: PARTY, current: partyData() });

    await pressSave(target);

    expect(goto).toHaveBeenCalledTimes(1);
    expect(saveMessageOf(target).hasAttribute('data-outcome')).toBe(false);
    expect(saveMessageOf(target).textContent?.trim()).toBe('');
  });

  it('stays, says that the name was refused in the entity’s own sentence, and reads the list again', async () => {
    save.mockResolvedValue({ type: 'nameRefused', listedPropertySaved: true });
    const reread = deferred();
    // What the rerun loads bring: the entity is confirmed, and the store holds the stored names again.
    refreshAll.mockImplementation(() => {
      box.set({ selectedEntity: { ...PARTY, confirmed: true }, current: partyData() });
      return reread.promise;
    });
    const target = render({ selectedEntity: PARTY, current: partyData({ name: { en: 'Edited', fi: 'Muokattu' } }) });

    await pressSave(target);

    expect(goto).not.toHaveBeenCalled();
    expect(refreshAll).toHaveBeenCalledTimes(1);
    const region = saveMessageOf(target);
    expect(region.dataset.outcome).toBe('name-refused');
    expect(region.textContent).toContain('contestantApp.error.nameLocked.organization');

    reread.resolve();
    await settle();

    // The page is the one that was mounted: its message is still there, and its fields are locked with the stored names.
    expect(saveMessageOf(target)).toBe(region);
    expect(region.dataset.outcome).toBe('name-refused');
    expect(region.textContent).toContain('contestantApp.error.nameLocked.organization');
    expect(identityOf(target).dataset.nameState).toBe('locked-confirmed');
    for (const field of fieldsOf(target, NAME)) expect(field.disabled).toBe(true);
    expect(fieldsOf(target, NAME)[0].value).toBe('');
    expect(goto).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(submitOf(target));
  });

  it('stays, keeps the edits, runs no load again and says that the data changed elsewhere when the save is refused as changed, and the next save stores them', async () => {
    save.mockResolvedValueOnce({ type: 'changed' });
    const target = render({ selectedEntity: PARTY, current: partyData({ name: { en: 'Edited', fi: 'Muokattu' } }) });

    await pressSave(target);

    expect(goto).not.toHaveBeenCalled();
    expect(refreshAll).not.toHaveBeenCalled();
    expect(readAnswersLocked).not.toHaveBeenCalled();
    expect(resetUnsaved).not.toHaveBeenCalled();
    const region = saveMessageOf(target);
    expect(region.dataset.outcome).toBe('changed');
    expect(region.querySelector('[data-testid="contestant-save-changed"]')?.textContent).toContain(
      'contestantApp.common.changedElsewhere'
    );
    expect(identityOf(target).dataset.nameState).toBe('editable');
    expect(submitOf(target).disabled).toBe(false);
    expect(document.activeElement).toBe(submitOf(target));

    save.mockResolvedValueOnce({ type: 'success', listedPropertySaved: false });
    await pressSave(target);

    expect(save).toHaveBeenCalledTimes(2);
    expect(region.hasAttribute('data-outcome')).toBe(false);
    expect(goto).toHaveBeenCalledTimes(1);
  });

  it('stays, keeps the edits and names the question when the save is refused for an answer outside its limit', async () => {
    const question: FakeQuestion = { ...LOCKED_QUESTION, customData: {} };
    save.mockResolvedValueOnce({ type: 'answerOutsideLimit', questionId: question.id });
    const target = render({ selectedEntity: CANDIDATE, current: candidateData(), infoQuestions: [question] });

    await pressSave(target);

    expect(goto).not.toHaveBeenCalled();
    expect(readAnswersLocked).not.toHaveBeenCalled();
    expect(resetUnsaved).not.toHaveBeenCalled();
    const region = saveMessageOf(target);
    expect(region.dataset.outcome).toBe('answer-outside-limit');
    expect(region.textContent).toContain(`contestantApp.common.answerOutsideLimit: ${question.name}`);
    expect(submitOf(target).disabled).toBe(false);
    expect(document.activeElement).toBe(submitOf(target));
  });

  it('says a candidate’s refused name in the candidate’s sentence', async () => {
    save.mockResolvedValue({ type: 'nameRefused', listedPropertySaved: false });
    const target = render({ selectedEntity: CANDIDATE, current: candidateData() });

    await pressSave(target);

    const region = saveMessageOf(target);
    expect(region.dataset.outcome).toBe('name-refused');
    expect(region.textContent).toContain('contestantApp.error.nameLocked.candidate');
    expect(refreshAll).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(submitOf(target));
  });

  it('locks the name fields after a refused name even when the list cannot be read again', async () => {
    save.mockResolvedValue({ type: 'nameRefused', listedPropertySaved: false });
    refreshAll.mockRejectedValue(new Error('the load failed'));
    const target = render({ selectedEntity: PARTY, current: partyData() });

    await pressSave(target);

    expect(saveMessageOf(target).dataset.outcome).toBe('name-refused');
    expect(identityOf(target).dataset.nameState).toBe('locked-confirmed');
    for (const container of [NAME, SHORT_NAME]) {
      for (const field of fieldsOf(target, container)) expect(field.disabled).toBe(true);
    }
    expect(target.textContent).not.toContain('contestantApp.error.saveFailed');
  });

  it('stays, reads the lock alone, runs no load again and says that the save failed when the store reports a failure', async () => {
    save.mockResolvedValue({ type: 'failure' });
    const target = render({ selectedEntity: PARTY, current: partyData() });

    await pressSave(target);

    expect(goto).not.toHaveBeenCalled();
    expect(readAnswersLocked).toHaveBeenCalledTimes(1);
    expect(refreshAll).not.toHaveBeenCalled();
    expect(resetUnsaved).not.toHaveBeenCalled();
    expect(target.querySelector(LOCKED_NOTE)).toBeNull();
    const region = saveMessageOf(target);
    expect(region.dataset.outcome).toBe('failed');
    expect(region.textContent).toContain('contestantApp.error.saveFailed');
    expect(identityOf(target).dataset.nameState).toBe('editable');
    expect(document.activeElement).toBe(submitOf(target));
  });

  it('stays and says that there is no room for the image when the store answers so', async () => {
    save.mockResolvedValue({ type: 'storageFull' });
    const target = render({ selectedEntity: PARTY, current: partyData() });

    await pressSave(target);

    expect(goto).not.toHaveBeenCalled();
    expect(resetUnsaved).not.toHaveBeenCalled();
    const region = saveMessageOf(target);
    expect(region.dataset.outcome).toBe('storage-full');
    expect(region.textContent).toContain('contestantApp.error.storageFull');
    expect(document.activeElement).toBe(submitOf(target));
  });

  it('stays and names the limit in megabytes when the store answers that the image is too large', async () => {
    save.mockResolvedValue({ type: 'fileTooLarge', maxBytes: 2621440 });
    const target = render({ selectedEntity: PARTY, current: partyData() });

    await pressSave(target);

    expect(goto).not.toHaveBeenCalled();
    expect(resetUnsaved).not.toHaveBeenCalled();
    const region = saveMessageOf(target);
    expect(region.dataset.outcome).toBe('file-too-large');
    expect(region.textContent).toContain('contestantApp.error.fileTooLarge: 2.5');
    expect(document.activeElement).toBe(submitOf(target));
  });

  it('stays, runs no load again and says that the save failed when the save rejects, without the rejection’s text', async () => {
    save.mockRejectedValue(new Error(`updateEntityProperties: ${RAISED_TEXT}`));
    const target = render({ selectedEntity: PARTY, current: partyData() });

    await pressSave(target);

    expect(goto).not.toHaveBeenCalled();
    expect(refreshAll).not.toHaveBeenCalled();
    const region = saveMessageOf(target);
    expect(region.dataset.outcome).toBe('failed');
    expect(region.textContent).toContain('contestantApp.error.saveFailed');
    expect(target.textContent).not.toContain('immutable');
    expect(target.textContent).not.toContain('updateEntityProperties');
    expect(document.activeElement).toBe(submitOf(target));
  });

  it.each([
    ['rejects', () => save.mockRejectedValue(new Error('updateEntityProperties: no row was returned'))],
    ['reports a failure', () => save.mockResolvedValue({ type: 'failure' })]
  ])(
    'says that answers are locked, not that the save failed, when the save %s and the data read again finds answers locked',
    async (_name, failSave) => {
      failSave();
      readAnswersLocked.mockResolvedValue(true);
      refreshAll.mockImplementation(async () => {
        box.set({ answersLocked: true });
      });
      const target = render({ selectedEntity: PARTY, current: partyData() });
      expect(target.querySelector(LOCKED_NOTE)).toBeNull();

      await pressSave(target);

      expect(readAnswersLocked).toHaveBeenCalledTimes(1);
      expect(refreshAll).toHaveBeenCalledTimes(1);
      expect(goto).not.toHaveBeenCalled();
      const note = target.querySelector<HTMLElement>(LOCKED_NOTE);
      expect(note, 'the answers-locked note should be rendered').not.toBeNull();
      expect(note!.getAttribute('data-reason')).toBe('answersLocked');
      const region = saveMessageOf(target);
      expect(region.hasAttribute('data-outcome')).toBe(false);
      expect(target.textContent).not.toContain('contestantApp.error.saveFailed');
      expect(target.querySelector(SUBMIT)).toBeNull();
      expect(document.activeElement).toBe(target.querySelector(RETURN));
    }
  );

  it('runs no load again, keeps the edits and says that the save failed when the save rejects and the lock cannot be read', async () => {
    save.mockRejectedValue(new TypeError('Failed to fetch'));
    readAnswersLocked.mockResolvedValue(undefined);
    const target = render({ selectedEntity: PARTY, current: partyData() });

    await pressSave(target);

    expect(readAnswersLocked).toHaveBeenCalledTimes(1);
    expect(refreshAll).not.toHaveBeenCalled();
    expect(resetUnsaved).not.toHaveBeenCalled();
    expect(target.querySelector(LOCKED_NOTE)).toBeNull();
    expect(saveMessageOf(target).dataset.outcome).toBe('failed');
    expect(document.activeElement).toBe(submitOf(target));
  });

  it('empties the region when a second save starts', async () => {
    save.mockResolvedValueOnce({ type: 'failure' });
    const target = render({ selectedEntity: PARTY, current: partyData() });
    await pressSave(target);
    expect(saveMessageOf(target).dataset.outcome).toBe('failed');

    const second = deferred();
    save.mockReturnValueOnce(second.promise.then(() => ({ type: 'success', listedPropertySaved: false })));
    await pressSave(target);

    expect(save).toHaveBeenCalledTimes(2);
    expect(saveMessageOf(target).hasAttribute('data-outcome')).toBe(false);
    expect(saveMessageOf(target).textContent?.trim()).toBe('');
    expect(submitOf(target).disabled).toBe(true);

    second.resolve();
    await settle();
    expect(goto).toHaveBeenCalledTimes(1);
  });
});

describe('profile page — the label of the Save button and where a stored save leads', () => {
  const SAVE_AND_CONTINUE = 'common.saveAndContinue';
  const CONTINUE = 'common.continue';
  const SAVE_AND_RETURN = 'common.saveAndReturn';
  const RETURN_LABEL = 'common.return';

  const QUESTIONS_ROUTE = '/route/ContestantAppQuestions';
  const HOME_ROUTE = '/route/ContestantAppEntityHome';

  /** A required info question the entity can edit. */
  const REQUIRED_QUESTION: FakeQuestion = {
    id: 'q-required',
    name: 'Required question',
    info: '',
    type: 'text',
    isAnswered: answeredByAnyValue,
    required: true,
    customData: {}
  };

  /** An opinion question, of which the page reads only that it is there. */
  const OPINION_QUESTION: FakeQuestion = {
    id: 'q-opinion',
    name: 'Opinion question',
    info: '',
    type: 'text',
    isAnswered: answeredByAnyValue,
    required: true,
    customData: {}
  };

  /** A candidate with a nomination and loaded question lists: one required info question and one opinion question, neither with a saved answer. */
  const NOTHING_SAVED: Partial<Box> = {
    selectedEntity: CANDIDATE,
    nominations: [NOMINATION],
    questionsReady: true,
    infoQuestions: [REQUIRED_QUESTION],
    unansweredRequiredInfoQuestions: [REQUIRED_QUESTION],
    opinionQuestions: [OPINION_QUESTION],
    unansweredOpinionQuestions: [OPINION_QUESTION]
  };

  /** The candidate's data as the store hands it out, holding `answers`: the saved ones with the draft. */
  function candidateDataWith(answers: Record<string, { value: unknown }>): EntityUserData<true> {
    const data = candidateData();
    return { ...data, entity: { ...data.entity, answers } } as unknown as EntityUserData<true>;
  }

  /** The store's data once the draft holds an answer to the required info question. */
  const DRAFT_FILLS_REQUIRED = candidateDataWith({ [REQUIRED_QUESTION.id]: { value: 'An answer' } });

  /** Make the store's save a stored one that leaves the box as `after` describes before it resolves. */
  function storeOnSave(after: Partial<Box> = {}): void {
    save.mockImplementation(async () => {
      box.set({ hasUnsaved: false, ...after });
      return { type: 'success', listedPropertySaved: false };
    });
  }

  beforeEach(() => {
    refreshAll.mockResolvedValue(undefined);
    goto.mockResolvedValue(undefined);
  });

  it('reads "Save and Continue" as soon as the draft fills the last required field, before any save', () => {
    const target = render({ ...NOTHING_SAVED, current: DRAFT_FILLS_REQUIRED, hasUnsaved: true });

    expect(submitOf(target).textContent).toContain(SAVE_AND_CONTINUE);
    expect(save).not.toHaveBeenCalled();
  });

  it('leads to the questions list once the save has stored the draft that fills the last required field', async () => {
    storeOnSave({ unansweredRequiredInfoQuestions: [] });
    const target = render({ ...NOTHING_SAVED, current: DRAFT_FILLS_REQUIRED, hasUnsaved: true });

    await pressSave(target);

    expect(save).toHaveBeenCalledTimes(1);
    expect(goto).toHaveBeenCalledTimes(1);
    expect(goto).toHaveBeenCalledWith(QUESTIONS_ROUTE);
  });

  it('reads "Save and Return" while the draft leaves a required field empty, and a stored save leads home', async () => {
    storeOnSave();
    const target = render({ ...NOTHING_SAVED, current: candidateDataWith({}), hasUnsaved: true });
    expect(submitOf(target).textContent).toContain(SAVE_AND_RETURN);

    await pressSave(target);

    expect(goto).toHaveBeenCalledTimes(1);
    expect(goto).toHaveBeenCalledWith(HOME_ROUTE);
  });

  it('reads "Continue" with the required info saved, an opinion question unanswered and nothing unsaved', () => {
    const target = render({
      ...NOTHING_SAVED,
      unansweredRequiredInfoQuestions: [],
      current: DRAFT_FILLS_REQUIRED,
      hasUnsaved: false
    });

    expect(submitOf(target).textContent).toContain(CONTINUE);
    expect(submitOf(target).textContent).not.toContain(SAVE_AND_CONTINUE);
  });

  it('reads "Return" with everything answered and nothing unsaved, and leads home', async () => {
    storeOnSave();
    const target = render({
      ...NOTHING_SAVED,
      unansweredRequiredInfoQuestions: [],
      unansweredOpinionQuestions: [],
      current: DRAFT_FILLS_REQUIRED,
      hasUnsaved: false
    });
    expect(submitOf(target).textContent).toContain(RETURN_LABEL);
    expect(submitOf(target).textContent).not.toContain(SAVE_AND_RETURN);

    await pressSave(target);

    expect(goto).toHaveBeenCalledTimes(1);
    expect(goto).toHaveBeenCalledWith(HOME_ROUTE);
  });

  it('takes the target from the task state as the save leaves it: the questions list, although the draft the label was read from left a required field empty', async () => {
    storeOnSave({ unansweredRequiredInfoQuestions: [] });
    const target = render({ ...NOTHING_SAVED, current: candidateDataWith({}), hasUnsaved: true });
    expect(submitOf(target).textContent).toContain(SAVE_AND_RETURN);

    await pressSave(target);

    expect(goto).toHaveBeenCalledTimes(1);
    expect(goto).toHaveBeenCalledWith(QUESTIONS_ROUTE);
  });

  it('takes the target from the task state as the save leaves it: home, while the saved profile is still incomplete', async () => {
    storeOnSave();
    const target = render({ ...NOTHING_SAVED, current: DRAFT_FILLS_REQUIRED, hasUnsaved: true });
    expect(submitOf(target).textContent).toContain(SAVE_AND_CONTINUE);

    await pressSave(target);

    expect(goto).toHaveBeenCalledTimes(1);
    expect(goto).toHaveBeenCalledWith(HOME_ROUTE);
  });

  it('keeps its label and chooses no target when the store reports a failure', async () => {
    save.mockResolvedValue({ type: 'failure' });
    const target = render({ ...NOTHING_SAVED, current: DRAFT_FILLS_REQUIRED, hasUnsaved: true });

    await pressSave(target);

    expect(goto).not.toHaveBeenCalled();
    expect(saveMessageOf(target).dataset.outcome).toBe('failed');
    expect(submitOf(target).textContent).toContain(SAVE_AND_CONTINUE);
  });

  it('keeps its label and chooses no target when the save rejects', async () => {
    save.mockRejectedValue(new Error('the write was refused'));
    const target = render({ ...NOTHING_SAVED, current: DRAFT_FILLS_REQUIRED, hasUnsaved: true });

    await pressSave(target);

    expect(goto).not.toHaveBeenCalled();
    expect(saveMessageOf(target).dataset.outcome).toBe('failed');
    expect(submitOf(target).textContent).toContain(SAVE_AND_CONTINUE);
  });
});

describe('profile page — the note while answers are locked', () => {
  /** A required info question the entity has not answered. */
  const UNANSWERED_REQUIRED: FakeQuestion = {
    id: 'q-required',
    name: 'Required question',
    info: '',
    type: 'text',
    isAnswered: answeredByAnyValue,
    required: true,
    customData: {}
  };

  it('names the answers-locked reason, holds its sentence and offers one support button', () => {
    const target = render({ selectedEntity: PARTY, answersLocked: true, current: partyData() });

    const notes = target.querySelectorAll<HTMLElement>(LOCKED_NOTE);
    expect(notes).toHaveLength(1);
    expect(notes[0].getAttribute('data-reason')).toBe('answersLocked');
    expect(notes[0].textContent).toContain(LOCKED_SENTENCE);
    expect(notes[0].textContent).not.toContain(HIDDEN_SENTENCE);
    expect(notes[0].querySelectorAll(SUPPORT_BUTTON)).toHaveLength(1);
    expect(target.querySelectorAll(SUPPORT_BUTTON)).toHaveLength(1);
  });

  it('puts the hidden sentence after the sentence of the reason and before the support button', () => {
    const target = render({
      selectedEntity: PARTY,
      answersLocked: true,
      current: partyData(),
      infoQuestions: [UNANSWERED_REQUIRED],
      unansweredRequiredInfoQuestions: [UNANSWERED_REQUIRED]
    });

    const note = target.querySelector<HTMLElement>(LOCKED_NOTE);
    expect(note, 'the note should be rendered').not.toBeNull();
    const text = note!.textContent ?? '';
    expect(text.indexOf(LOCKED_SENTENCE)).toBeGreaterThanOrEqual(0);
    expect(text.indexOf(LOCKED_SENTENCE)).toBeLessThan(text.indexOf(HIDDEN_SENTENCE));
    expect(text.indexOf(HIDDEN_SENTENCE)).toBeLessThan(text.indexOf('support.contactSupport'));
    expect(target.querySelectorAll(SUPPORT_BUTTON)).toHaveLength(1);
  });

  it('is absent, with no support button, while answers are not locked', () => {
    const target = render({ selectedEntity: PARTY, current: partyData() });

    expect(target.querySelector(LOCKED_NOTE)).toBeNull();
    expect(target.querySelector(SUPPORT_BUTTON)).toBeNull();
  });

  it('is not rendered for a name that is locked while answers are not, and the identity section holds no support button', () => {
    const target = render({ selectedEntity: { ...PARTY, confirmed: true }, current: partyData() });

    const identity = identityOf(target);
    expect(identity.dataset.nameState).toBe('locked-confirmed');
    expect(identity.querySelector(NAME_NOTE)).not.toBeNull();
    expect(target.querySelector(LOCKED_NOTE)).toBeNull();
    expect(target.querySelector(SUPPORT_BUTTON)).toBeNull();
  });

  it('stays outside the identity section while answers are locked, with one support button on the page', () => {
    const target = render({
      selectedEntity: { ...PARTY, confirmed: true },
      answersLocked: true,
      current: partyData()
    });

    const identity = identityOf(target);
    expect(identity.querySelector(LOCKED_NOTE)).toBeNull();
    expect(identity.querySelector(SUPPORT_BUTTON)).toBeNull();
    expect(target.querySelectorAll(LOCKED_NOTE)).toHaveLength(1);
    expect(target.querySelectorAll(SUPPORT_BUTTON)).toHaveLength(1);
  });
});

describe('profile page — the editable info questions under their categories', () => {
  const BACKGROUND: FakeCategory = { id: 'qc-bg', name: 'Background' };
  const CONTACT: FakeCategory = { id: 'qc-ct', name: 'Contact' };

  function infoQuestion(id: string, category: FakeCategory): FakeQuestion {
    return {
      id,
      name: `Question ${id}`,
      info: '',
      type: 'text',
      isAnswered: answeredByAnyValue,
      required: false,
      customData: {},
      category
    };
  }

  const CATEGORY = '[data-testid="contestant-profile-info-category"]';
  const HEADING = '[data-testid="contestant-profile-info-category-heading"]';
  const ITEM = '[data-testid="contestant-profile-info-item"]';

  function labelsIn(section: HTMLElement): Array<string | undefined> {
    return [...section.querySelectorAll(ITEM)].map((item) => item.querySelector('label')?.textContent?.trim());
  }

  it('puts each category’s questions in a section named by its heading, in the order of the categories', () => {
    const target = render({
      selectedEntity: CANDIDATE,
      current: candidateData(),
      infoQuestionCategories: [BACKGROUND, CONTACT],
      infoQuestions: [
        infoQuestion('q-site', CONTACT),
        infoQuestion('q-intro', BACKGROUND),
        LOCKED_QUESTION,
        infoQuestion('q-bio', BACKGROUND)
      ]
    });
    const sections = [...target.querySelectorAll<HTMLElement>(CATEGORY)];
    expect(sections.map((section) => section.tagName)).toEqual(['SECTION', 'SECTION']);
    expect(sections.map((section) => section.querySelector(HEADING)?.textContent?.trim())).toEqual([
      'Background',
      'Contact'
    ]);
    for (const section of sections) {
      const heading = section.querySelector<HTMLElement>(HEADING)!;
      expect(heading.tagName).toBe('H3');
      expect(section.getAttribute('aria-labelledby')).toBe(heading.id);
    }
    expect(labelsIn(sections[0])).toEqual([
      expect.stringContaining('Question q-intro'),
      expect.stringContaining('Question q-bio')
    ]);
    expect(labelsIn(sections[1])).toEqual([expect.stringContaining('Question q-site')]);
    expect(target.querySelectorAll(ITEM)).toHaveLength(3);
  });

  it('lists the questions of one category as before, with no heading', () => {
    const target = render({
      selectedEntity: CANDIDATE,
      current: candidateData(),
      infoQuestionCategories: [BACKGROUND],
      infoQuestions: [infoQuestion('q-intro', BACKGROUND), infoQuestion('q-bio', BACKGROUND)]
    });
    expect(target.querySelector(CATEGORY)).toBeNull();
    expect(target.querySelector(HEADING)).toBeNull();
    expect(target.querySelectorAll(ITEM)).toHaveLength(2);
  });
});

describe('profile page — long text saved as it is typed', () => {
  const BIO: FakeQuestion = {
    id: 'q-bio',
    name: 'Biography',
    info: '',
    type: 'text',
    isAnswered: answeredByAnyValue,
    required: false,
    customData: { longText: true }
  };
  const SITE: FakeQuestion = {
    id: 'q-site',
    name: 'Site',
    info: '',
    type: 'text',
    isAnswered: answeredByAnyValue,
    required: false,
    customData: {}
  };

  /** The candidate's data holding `answers`, as the store hands it out. */
  function dataWith(answers: Record<string, unknown>): EntityUserData<true> {
    const data = candidateData();
    return { ...data, entity: { ...data.entity, answers } } as unknown as EntityUserData<true>;
  }

  function itemOf(target: HTMLElement, name: string): HTMLElement {
    const item = [...target.querySelectorAll<HTMLElement>('[data-testid="contestant-profile-info-item"]')].find(
      (element) => element.textContent?.includes(name)
    );
    expect(item, `the item of ${name} should be rendered`).toBeDefined();
    return item!;
  }

  /** Type a text into the biography's field and leave it. */
  function typeBiography(target: HTMLElement, text: string): void {
    const field = itemOf(target, BIO.name).querySelector<HTMLTextAreaElement>('textarea');
    expect(field, 'the biography should be a textarea').not.toBeNull();
    field!.value = text;
    field!.dispatchEvent(new Event('input', { bubbles: true }));
    field!.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
  }

  /** The answer the page handed the store for the biography. */
  function stagedBiography(): unknown {
    const call = setAnswer.mock.calls.findLast(([id]) => id === BIO.id);
    expect(call, 'the biography should be drafted').toBeDefined();
    return call![1];
  }

  beforeEach(() => {
    saveAnswers.mockReturnValue(new Promise(() => undefined));
    goto.mockResolvedValue(undefined);
  });

  it('stores a long text through the autosave and shows its status, and drafts a short text as before', () => {
    const target = render({ selectedEntity: CANDIDATE, current: candidateData(), infoQuestions: [BIO, SITE] });
    typeBiography(target, 'A long biography');
    expect(saveAnswers).toHaveBeenCalledWith([BIO.id]);
    expect(
      itemOf(target, BIO.name).querySelector('[data-testid="contestant-autosave-status"]')?.getAttribute('data-status')
    ).toBe('saving');
    expect(itemOf(target, SITE.name).querySelector('[data-testid="contestant-autosave-status"]')).toBeNull();

    commit(itemOf(target, SITE.name).querySelector<HTMLInputElement>('input[type="text"]')!, 'example.org');
    expect(saveAnswers).toHaveBeenCalledTimes(1);
    expect(setAnswer).toHaveBeenCalledWith(SITE.id, expect.anything());
  });

  it('asks before leaving only once the autosaved draft is changed by something else', () => {
    const target = render({ selectedEntity: CANDIDATE, current: candidateData(), infoQuestions: [BIO, SITE] });
    typeBiography(target, 'A long biography');
    const staged = stagedBiography();
    box.set({
      current: dataWith({ [BIO.id]: staged }),
      unsavedQuestionIds: [BIO.id],
      hasUnsaved: true
    });
    flushSync();
    expect(hasActiveNavigationGuard()).toBe(false);

    box.set({ current: dataWith({ [BIO.id]: { value: { en: 'Changed elsewhere' } } }) });
    flushSync();
    expect(hasActiveNavigationGuard()).toBe(true);
  });

  it('keeps the autosaved draft through Cancel and drops every other draft', () => {
    const target = render({ selectedEntity: CANDIDATE, current: candidateData(), infoQuestions: [BIO, SITE] });
    typeBiography(target, 'A long biography');
    const staged = stagedBiography();
    box.set({
      current: dataWith({ [BIO.id]: staged, [SITE.id]: { value: 'x' } }),
      unsavedQuestionIds: [BIO.id, SITE.id],
      hasUnsaved: true
    });
    flushSync();
    target.querySelector<HTMLButtonElement>('[data-testid="profile-cancel"]')!.click();
    flushSync();
    expect(resetUnsaved).toHaveBeenCalledWith({ keep: [BIO.id] });
  });
});

describe('profile page — a name change request', () => {
  const OPEN = '[data-testid="profile-name-request-open"]';
  const PENDING = '[data-testid="profile-name-request-pending"]';
  const NOTICE = '[data-testid="profile-name-request-notice"]';
  const DISMISS = '[data-testid="profile-name-request-dismiss"]';
  const DIALOG = '[data-testid="profile-name-request-dialog"]';
  const REQUEST_LAST_NAME = '[data-testid="name-request-profile-last-name"]';
  const REQUEST_SUBMIT = '[data-testid="profile-name-request-submit"]';
  const REJECTED_NOTICE = {
    kind: 'name',
    id: 'notice-1',
    status: 'rejected',
    nomination_id: null,
    details: { first_name: 'Ada', last_name: 'King' },
    reason: 'Not a legal name',
    decided_at: '2026-12-01T10:00:00Z'
  };

  let restoreDialogs: () => void;

  beforeEach(() => {
    restoreDialogs = polyfillDialogs();
    getNotices.mockResolvedValue({ pending: null, notices: [] });
    requestNameChange.mockResolvedValue({ type: 'success', id: 'r1', version: 'v1' });
    dismissNotice.mockResolvedValue({ type: 'success' });
  });

  afterEach(() => restoreDialogs());

  it('offers a request in the identity section of a confirmed candidate, and reads the notices as its editor', async () => {
    const target = render({ selectedEntity: { ...CANDIDATE, confirmed: true }, current: candidateData() });
    await settle();

    expect(identityOf(target).querySelector(OPEN)).not.toBeNull();
    expect(identityOf(target).querySelector(SUPPORT_BUTTON)).toBeNull();
    expectLockedSentence(
      identityOf(target).querySelector(NAME_NOTE),
      'dynamic.contestantAppBasicInfo.identity.name.locked.candidate'
    );
    expect(getNotices).toHaveBeenCalledWith({ type: 'candidate', id: ENTITY_ID });
  });

  it.each([
    ['an unconfirmed candidate', { selectedEntity: CANDIDATE }],
    [
      'a confirmed candidate while answers are locked',
      { selectedEntity: { ...CANDIDATE, confirmed: true }, answersLocked: true }
    ],
    ['a selected entity that is not known', { selectedEntity: undefined }]
  ] as const)('offers no request for %s', async (_, state) => {
    const target = render({ ...state, current: candidateData() });
    await settle();

    expect(target.querySelector(OPEN)).toBeNull();
  });

  it('sends the request for the selected entity, apart from the page’s save', async () => {
    const target = render({ selectedEntity: { ...CANDIDATE, confirmed: true }, current: candidateData() });
    await settle();

    target.querySelector<HTMLElement>(OPEN)!.click();
    await settle();
    expect(target.querySelector(DIALOG)?.hasAttribute('open')).toBe(true);
    commit(inputOf(target, REQUEST_LAST_NAME), 'King');
    target.querySelector<HTMLElement>(REQUEST_SUBMIT)!.click();
    await settle();

    expect(requestNameChange).toHaveBeenCalledWith({
      type: 'candidate',
      id: ENTITY_ID,
      names: { first_name: 'Ada', last_name: 'King' }
    });
    expect(setProperty).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(getNotices).toHaveBeenCalledTimes(2);
  });

  it('shows the pending request and a decided notice with Dismiss to the entity’s editor', async () => {
    getNotices.mockResolvedValue({
      pending: { id: 'p1', updated_at: 'v1', requested: { first_name: 'Ada', last_name: 'Lovelace' } },
      notices: [REJECTED_NOTICE]
    });
    const target = render({ selectedEntity: { ...CANDIDATE, confirmed: true }, current: candidateData() });
    await settle();

    expect(target.querySelector(PENDING)?.textContent?.trim()).toBe('contestantApp.basicInfo.nameRequest.pending');
    expect(target.querySelector(NOTICE)?.textContent).toContain('Not a legal name');
    target.querySelector<HTMLElement>(DISMISS)!.click();
    await settle();
    expect(dismissNotice).toHaveBeenCalledWith('notice-1');
  });

  it('shows the pending request and the notice read-only to an administrator acting as the entity', async () => {
    getNotices.mockResolvedValue({
      pending: { id: 'p1', updated_at: 'v1', requested: { first_name: 'Ada', last_name: 'Lovelace' } },
      notices: [REJECTED_NOTICE]
    });
    const target = render({
      actAs: { entityType: 'candidate', entityId: ENTITY_ID, contestantLock: 'open' },
      selectedEntity: { ...CANDIDATE, confirmed: true },
      current: candidateData()
    });
    await settle();

    expect(getNotices).toHaveBeenCalledWith({ type: 'candidate', id: ENTITY_ID });
    expect(target.querySelector(PENDING)).not.toBeNull();
    expect(target.querySelector(NOTICE)).not.toBeNull();
    expect(target.querySelector(OPEN)).toBeNull();
    expect(target.querySelector(DISMISS)).toBeNull();
  });
});

describe('profile page — a field that holds an entry it refused', () => {
  /** An editable info question whose field takes a web address. */
  const URL_QUESTION: FakeQuestion = {
    id: 'q-url',
    name: 'Website',
    info: '',
    type: 'text',
    subtype: 'link',
    isAnswered: answeredByAnyValue,
    required: false,
    customData: {}
  };
  const SAVE_REASON = '[data-testid="profile-save-reason"]';

  function urlField(target: HTMLElement): HTMLInputElement {
    return inputOf(target, `[id="${URL_QUESTION.id}"]`);
  }

  it('keeps Save from storing a web address that is not one, says which field holds it, and moves focus there when pressed', async () => {
    const target = render({ selectedEntity: CANDIDATE, current: candidateData(), infoQuestions: [URL_QUESTION] });

    commit(urlField(target), 'not a web address');

    expect(setAnswer).not.toHaveBeenCalled();
    const submit = submitOf(target);
    expect(submit.disabled, 'Save stays in the Tab order').toBe(false);
    expect(submit.getAttribute('aria-disabled')).toBe('true');
    const reason = target.querySelector<HTMLElement>(SAVE_REASON);
    expect(reason?.textContent?.trim()).toBe('contestantApp.basicInfo.invalidField');
    expect(submit.getAttribute('aria-describedby')?.split(' ')).toContain(reason?.id);

    await pressSave(target);

    expect(save).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(urlField(target));
  });

  it('lets Save store the page again once the entry is corrected', async () => {
    save.mockResolvedValue({ type: 'success', listedPropertySaved: false });
    goto.mockResolvedValue(undefined);
    const target = render({ selectedEntity: CANDIDATE, current: candidateData(), infoQuestions: [URL_QUESTION] });

    commit(urlField(target), 'not a web address');
    commit(urlField(target), 'https://example.org');

    expect(target.querySelector(SAVE_REASON)).toBeNull();
    expect(submitOf(target).hasAttribute('aria-disabled')).toBe(false);
    await pressSave(target);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('asks before leaving while a field holds an entry it refused', () => {
    const target = render({ selectedEntity: CANDIDATE, current: candidateData(), infoQuestions: [URL_QUESTION] });

    commit(urlField(target), 'not a web address');

    expect(hasActiveNavigationGuard()).toBe(true);
  });

  it('keeps Save from storing a colour that is not one, and moves focus to the colour field when pressed', async () => {
    const target = render({ selectedEntity: PARTY, current: partyData() });

    commit(inputOf(target, COLOR_HEX), 'blue-ish');

    expect(setProperty).not.toHaveBeenCalled();
    expect(submitOf(target).getAttribute('aria-disabled')).toBe('true');
    expect(target.querySelector(SAVE_REASON)).not.toBeNull();

    await pressSave(target);

    expect(save).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(inputOf(target, COLOR_HEX));
  });

  it('describes Save by the sentence about the required fields while one is unanswered, and by nothing once none is', () => {
    const required: FakeQuestion = { ...URL_QUESTION, id: 'q-required', subtype: undefined, required: true };
    const target = render({ selectedEntity: CANDIDATE, current: candidateData(), infoQuestions: [required] });

    const note = target.querySelector<HTMLElement>('#profile-required-info');
    expect(note?.hasAttribute('aria-hidden')).toBe(false);
    expect(submitOf(target).getAttribute('aria-describedby')).toBe('profile-required-info');
    expect(submitOf(target).hasAttribute('aria-disabled')).toBe(false);

    box.set({
      current: {
        ...candidateData(),
        entity: { ...candidateData().entity, answers: { [required.id]: { value: 'x' } } }
      } as never
    });
    flushSync();

    expect(note?.getAttribute('aria-hidden')).toBe('true');
    expect(submitOf(target).hasAttribute('aria-describedby')).toBe(false);
  });
});

describe('profile page — an info ranking', () => {
  const root = new DataRoot();
  /** An info ranking of two or three of its four choices. */
  const BOUNDED = new PreferenceOrderQuestion({
    root,
    data: {
      id: 'q-rank',
      type: QUESTION_TYPE.PreferenceOrder,
      name: 'Priorities',
      categoryId: 'info',
      choices: ['a', 'b', 'c', 'd'].map((id) => ({ id, label: `Option ${id}` })),
      minSelections: 2,
      maxSelections: 3
    }
  });
  /** An info ranking with no bounds, which every one of its three choices must be in. */
  const COMPLETE = new PreferenceOrderQuestion({
    root,
    data: {
      id: 'q-complete',
      type: QUESTION_TYPE.PreferenceOrder,
      name: 'Order',
      categoryId: 'info',
      choices: ['a', 'b', 'c'].map((id) => ({ id, label: `Option ${id}` }))
    }
  });
  const SAVE_REASON = '[data-testid="profile-save-reason"]';

  /** The candidate's data holding `answers`, as the store hands it out. */
  function dataWith(answers: Record<string, unknown>): EntityUserData<true> {
    const data = candidateData();
    return { ...data, entity: { ...data.entity, answers } } as unknown as EntityUserData<true>;
  }

  beforeEach(() => {
    goto.mockResolvedValue(undefined);
    save.mockResolvedValue({ type: 'success', listedPropertySaved: false });
    // The store's draft, as the real store keeps it: the current answers are the saved ones with the draft over them.
    setAnswer.mockImplementation(draft);
    resetAnswer.mockImplementation(dropDraft);
    // The real store drafts the deletion of a stored answer and drops the draft of an unstored one.
    deleteAnswer.mockImplementation((id: string) => {
      if (box.current.savedAnswers?.[id] === undefined) dropDraft(id);
      else draft(id, null);
    });
  });

  function draft(id: string, answer: unknown): void {
    const current = box.current.current!;
    box.set({
      current: dataWith({ ...current.entity.answers, [id]: answer }),
      unsavedQuestionIds: [...new Set([...box.current.unsavedQuestionIds, id])],
      hasUnsaved: true
    });
  }

  function dropDraft(id: string): void {
    const { [id]: _dropped, ...answers } = box.current.current!.entity.answers ?? {};
    const unsavedQuestionIds = box.current.unsavedQuestionIds.filter((candidate) => candidate !== id);
    box.set({ current: dataWith(answers), unsavedQuestionIds, hasUnsaved: unsavedQuestionIds.length > 0 });
  }

  function renderRanking(question: PreferenceOrderQuestion, saved: Record<string, unknown> = {}): HTMLElement {
    return render({
      selectedEntity: CANDIDATE,
      current: dataWith(saved),
      savedAnswers: saved,
      infoQuestions: [question as unknown as FakeQuestion]
    });
  }

  function itemOf(target: HTMLElement): HTMLElement {
    const item = target.querySelector<HTMLElement>('[data-testid="contestant-profile-info-item"]');
    expect(item, 'the ranking should be rendered').not.toBeNull();
    return item!;
  }

  /** Press a button of the ranking and let the page take what it reported. */
  function press(button: HTMLButtonElement | null | undefined): void {
    expect(button, 'the button should be rendered').toBeTruthy();
    button!.click();
    flushSync();
  }

  /** The pool button of a choice. */
  function poolButton(target: HTMLElement, label: string): HTMLButtonElement | undefined {
    return [...itemOf(target).querySelectorAll<HTMLButtonElement>('[data-testid="ranking-pool"] button')].find(
      (button) => button.textContent?.trim() === label
    );
  }

  it('drafts the deletion of a stored ranking once it is emptied, and Save stores it', async () => {
    const target = renderRanking(BOUNDED, { [BOUNDED.id]: { value: ['a', 'b'] } });

    press(itemOf(target).querySelector<HTMLButtonElement>('[data-remove]'));
    press(itemOf(target).querySelector<HTMLButtonElement>('[data-remove]'));

    expect(deleteAnswer).toHaveBeenCalledExactlyOnceWith(BOUNDED.id);
    expect(setAnswer).not.toHaveBeenCalledWith(BOUNDED.id, null);
    expect(target.querySelector(SAVE_REASON)).toBeNull();
    await pressSave(target);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('drops the draft of an emptied ranking that has no stored answer', () => {
    const target = renderRanking(BOUNDED);

    press(poolButton(target, 'Option a'));
    press(itemOf(target).querySelector<HTMLButtonElement>('[data-remove]'));

    expect(deleteAnswer).toHaveBeenCalledExactlyOnceWith(BOUNDED.id);
    expect(setAnswer).not.toHaveBeenCalledWith(BOUNDED.id, null);
  });

  it('keeps Save from storing a ranking its bounds do not accept, names it, moves focus to its first unranked choice when pressed, and asks before leaving', async () => {
    const target = renderRanking(BOUNDED);

    press(poolButton(target, 'Option a'));

    expect(setAnswer).toHaveBeenLastCalledWith(BOUNDED.id, { value: ['a'] });
    const submit = submitOf(target);
    expect(submit.disabled, 'Save stays in the Tab order').toBe(false);
    expect(submit.getAttribute('aria-disabled')).toBe('true');
    const reason = target.querySelector<HTMLElement>(SAVE_REASON);
    expect(reason?.textContent?.trim()).toBe('contestantApp.basicInfo.invalidField');
    expect(submit.getAttribute('aria-describedby')?.split(' ')).toContain(reason?.id);
    expect(hasActiveNavigationGuard()).toBe(true);

    await pressSave(target);

    expect(save).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(poolButton(target, 'Option b'));

    press(poolButton(target, 'Option b'));
    expect(target.querySelector(SAVE_REASON)).toBeNull();
    await pressSave(target);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('keeps Save from storing a partial ranking of a question that takes a complete one, and stores it once complete', async () => {
    const target = renderRanking(COMPLETE);

    press(poolButton(target, 'Option c'));
    press(poolButton(target, 'Option a'));

    expect(setAnswer).toHaveBeenLastCalledWith(COMPLETE.id, { value: ['c', 'a'] });
    expect(target.querySelector(SAVE_REASON)?.textContent?.trim()).toBe('contestantApp.basicInfo.invalidField');
    await pressSave(target);
    expect(save).not.toHaveBeenCalled();

    press(poolButton(target, 'Option b'));
    expect(setAnswer).toHaveBeenLastCalledWith(COMPLETE.id, { value: ['c', 'a', 'b'] });
    expect(target.querySelector(SAVE_REASON)).toBeNull();
    await pressSave(target);
    expect(save).toHaveBeenCalledTimes(1);
  });
});

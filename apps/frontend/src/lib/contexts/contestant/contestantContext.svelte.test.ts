// The REAL `ContestantContextProvider`, constructed under `$effect.root` over fakes of what it reads. The upstream `../app` and `../auth` context modules, `$app/state` and the user data store are `vi.mock`-ed. Each fake answers from a box a test fills, with a plain value or with a getter over a `$state` it then changes, so that a change reaches the provider the way a change of the real collaborator does.
//
// CLAUDE.md Context Destructuring Rule: this harness never destructures a reactive context accessor. The provider's members are read through the live instance only.

import { log as appLog } from '@openvaa/app-shared';
import { ENTITY_TYPE, QUESTION_CATEGORY_TYPE } from '@openvaa/data';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RESEND_WAIT_SECONDS } from '#lib/auth/entryFlow/index.ts';
import { isLeavingUnasked, registerNavigationGuard } from '#lib/components/preventNavigation/navigationGuards.ts';
import { CONTESTANT_ENTITY_DEPENDENCY } from '#lib/contestant/utils/entityDependency.ts';
import { requiredNameLocale } from '#lib/contestant/utils/nameRule.ts';
import type { LocalizedString } from '@openvaa/app-shared';
import type { AnyQuestionVariant, EntityType, QuestionCategory } from '@openvaa/data';
import type { Mock } from 'vitest';
import type { BasicUserData, EntityNomination, SignOutOrigin, UserEntity } from '#lib/api/base/dataWriter.type.ts';
import type { ActAsState } from '#lib/auth/index.ts';
import type { QuestionRollupTargets } from '../utils/questionRollup';
import type { ContestantContextProvider } from './contestantContext.svelte';
import type { EntityUserDataStateOptions } from './entityUserDataState.type';

/** A question as far as the context reads one. `entityType`, when set, is the one type the question is addressed to. */
type FakeQuestion = {
  id: string;
  isMatchable: boolean;
  required: boolean;
  customData: Record<string, unknown>;
  category: { id: string };
  entityType?: EntityType;
  isAnswered: (answer?: { value?: unknown } | null) => boolean;
};

type FakeCategory = {
  id: string;
  type: string;
  isInfo: boolean;
  isOpinion: boolean;
  appliesTo: (targets: QuestionRollupTargets) => boolean;
  getApplicableQuestions: (targets: QuestionRollupTargets) => Array<FakeQuestion>;
};

type FakeDataRoot = {
  questionCategories: Array<FakeCategory>;
  elections: Array<{ id: string }>;
  constituencies: Array<{ id: string }>;
  getElection: (id: string) => { id: string };
  getConstituency: (id: string) => { id: string };
  questions: Array<{ id: string }>;
};

/** What the stubbed user data store holds: the saved entity, its names by locale and its nominations. */
type FakeUserData = {
  entity: { type: 'candidate' | 'organization'; id: string; answers?: Record<string, { value: unknown }> } & Record<
    string,
    unknown
  >;
  localizedNames?: { name: LocalizedString | null; shortName: LocalizedString | null };
  nominations: Array<{ electionId: string; constituencyId: string }>;
};

type FakeSettings = { access: { contestantEditing?: 'open' | 'nominationsLocked' | 'locked' } };

type FakePage = { data: Record<string, unknown>; params: Record<string, string>; url?: URL };

/** The targets every category method was called with. */
type CallLog = { appliesTo: Array<QuestionRollupTargets>; getApplicableQuestions: Array<QuestionRollupTargets> };

const ELECTION = { id: 'election-1' };
const CONSTITUENCY = { id: 'constituency-1' };

/** A data root with no election, so that no election is ever selected. */
const EMPTY_DATA_ROOT: FakeDataRoot = {
  questionCategories: [],
  questions: [],
  elections: [],
  constituencies: [],
  getElection: () => ELECTION,
  getConstituency: () => CONSTITUENCY
};

const UNLOCKED: FakeSettings = { access: { contestantEditing: 'open' } };

// `page` is whatever the box holds when it is read. A test that needs a navigation to reach the context puts a `$state` object in the box; the others leave the plain one.
const { pageBox, world } = vi.hoisted(() => ({
  pageBox: { page: { data: {}, params: {} } as FakePage },
  // Each member is read anew on every access, so a test may replace it with a getter over a `$state`.
  world: {
    settings: undefined as unknown as FakeSettings,
    dataRoot: undefined as unknown as FakeDataRoot,
    userData: undefined as FakeUserData | undefined
  }
}));

/** The address the page is at in a test that sets none. */
const PAGE_ADDRESS = 'http://localhost/route/ContestantAppEntityHome';

// What the provider calls beside the page: the navigation, and the reset of the store it holds. A case that reads the order fills these with spies of its own; the default `goto` moves the page, as a navigation that went ahead does.
const { navigationBox, storeBox } = vi.hoisted(() => ({
  navigationBox: { goto: vi.fn(), invalidate: vi.fn(), beforeNavigate: vi.fn() },
  storeBox: {
    reset: (() => undefined) as () => void,
    // The options the provider built the store with.
    options: undefined as unknown as EntityUserDataStateOptions
  }
}));

/** Put every box back to what a test that sets nothing reads. */
function resetWorld(): void {
  Object.defineProperties(world, {
    settings: { value: UNLOCKED, writable: true, configurable: true, enumerable: true },
    dataRoot: { value: EMPTY_DATA_ROOT, writable: true, configurable: true, enumerable: true },
    userData: { value: undefined, writable: true, configurable: true, enumerable: true }
  });
  pageBox.page = { data: {}, params: {}, url: new URL(PAGE_ADDRESS) };
  storeBox.reset = () => undefined;
  navigationBox.goto.mockReset();
  navigationBox.invalidate.mockReset();
  navigationBox.beforeNavigate.mockReset();
  navigationBox.goto.mockImplementation(async (address: string) => {
    pageBox.page.url = new URL(address, PAGE_ADDRESS);
  });
}
resetWorld();

// The app context's tracking members, one reference each for the whole file, so that a case can compare what the provider holds with what the app context forwards. `analyticsPolicy` is a `{ current }` handle whose getter reads the box's `policyInput` on every access, the way the app context's handle reads its producer's send-policy input; a case that changes the input puts a getter over a `$state` in the box.
const { tracking } = vi.hoisted(() => {
  const box = {
    policyInput: undefined as unknown,
    startPageview: () => undefined,
    track: () => undefined,
    submitAllEvents: () => undefined,
    resetAllEvents: () => undefined,
    setPageVisible: (_visible: boolean) => undefined,
    analyticsPolicy: undefined as unknown as { readonly current: unknown }
  };
  box.analyticsPolicy = {
    get current() {
      return box.policyInput;
    }
  };
  return { tracking: box };
});

vi.mock('../app', () => ({
  getAppContext: () => ({
    t: (key: string) => key,
    get dataRoot() {
      return world.dataRoot;
    },
    get appSettings() {
      return world.settings;
    },
    locale: 'en',
    // A route named by a string, or by an object with its name and an `errorMessage`, is written as `/route/<name>`, followed by `?errorMessage=<value>` when the object carries one.
    getRoute: {
      current: (route: unknown) => {
        if (typeof route === 'string') return `/route/${route}`;
        const { route: name, errorMessage } = (route ?? {}) as { route?: string; errorMessage?: string };
        if (!name) return '/';
        return errorMessage ? `/route/${name}?errorMessage=${errorMessage}` : `/route/${name}`;
      }
    },
    startPageview: tracking.startPageview,
    track: tracking.track,
    submitAllEvents: tracking.submitAllEvents,
    resetAllEvents: tracking.resetAllEvents,
    setPageVisible: tracking.setPageVisible,
    analyticsPolicy: tracking.analyticsPolicy
  })
}));

// The REAL auth context, so `isAuthenticated` is its own-enumerable accessor over `page.data.session` and the way the candidate context inherits it is what the cases below measure. It is built where the provider asks for it, inside the test's effect root.
vi.mock('../auth', async () => {
  const { AuthContextProvider } = await import('../auth/authContext.svelte');
  return { getAuthContext: () => new AuthContextProvider() };
});

vi.mock('$app/state', () => ({
  get page() {
    return pageBox.page;
  }
}));

// The real helper forwards accessors live. The provider reads the app context through its own private getters, so a copy of the members onto the instance is all the harness needs.
vi.mock('../utils/inheritContextMembers', () => ({
  inheritContextMembers: (target: object, source: object) => Object.assign(target, source)
}));

// The user data store is constructed in a field initializer. The stub answers its three reads from the box, so construction reaches neither the data writer nor the persisted state.
vi.mock('./entityUserDataState.svelte', () => ({
  entityUserDataState: (options: EntityUserDataStateOptions) => {
    storeBox.options = options;
    return {
      get current() {
        return world.userData;
      },
      get savedEntityData() {
        return world.userData?.entity;
      },
      get savedLocalizedNames() {
        return world.userData?.localizedNames;
      },
      reset: () => storeBox.reset()
    };
  }
}));

vi.mock('$app/navigation', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  goto: (...args: Array<unknown>) => navigationBox.goto(...args),
  invalidate: (...args: Array<unknown>) => navigationBox.invalidate(...args),
  beforeNavigate: (...args: Array<unknown>) => navigationBox.beforeNavigate(...args)
}));

// The full load is the case's: a real one never settles, so a case holds its promise and resolves it at its end, which brings the guards back up.
const { fullLoadBox } = vi.hoisted(() => ({ fullLoadBox: { leave: vi.fn() } }));
vi.mock('#lib/components/preventNavigation/fullLoad.ts', () => ({
  leaveByFullLoad: (address: string) => fullLoadBox.leave(address)
}));

// Every link request takes the same token of the bot check.
vi.mock('#lib/botCheck/index.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  takeBotCheckToken: async () => 'token'
}));

vi.mock('#lib/api/dataWriter.ts', () => ({ dataWriter: Promise.resolve({}) }));

// The context subscribes to sign-outs in `onMount`, which runs only inside a component; these cases build it in an effect root, and a case that reads the subscription runs what was registered itself.
const { mountBox } = vi.hoisted(() => ({ mountBox: { callbacks: new Array<() => unknown>() } }));
vi.mock('svelte', (importOriginal) =>
  importOriginal<Record<string, unknown>>().then((svelte) => ({
    ...svelte,
    onMount: (callback: () => unknown) => {
      mountBox.callbacks.push(callback);
    }
  }))
);

// The writer a call of the context prepares. A test that reads it fills the box.
const { writerBox } = vi.hoisted(() => ({ writerBox: { writer: undefined as unknown } }));
vi.mock('../utils/prepareDataWriter', () => ({ prepareDataWriter: () => writerBox.writer }));
// The Commands are carried out here, by the same writer.
vi.mock('#lib/commands/commandCallers.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  serverTransport: () => async (name: string, payload: unknown) => {
    const { testContestantAppTransport } = await import('#lib/testing/contestantAppCommands.testUtils.ts');
    return testContestantAppTransport(() => writerBox.writer)(name, payload);
  }
}));

// The announcement of a Log out between tabs. `heard` is what `heardLogoutAnnouncement` answers; a case that follows a sign-out sets it.
const { announcementBox } = vi.hoisted(() => ({
  announcementBox: { heard: false, listen: vi.fn(() => () => undefined), announce: vi.fn() }
}));
vi.mock('#lib/auth/logoutAnnouncement.ts', () => ({
  announceLogout: () => announcementBox.announce(),
  heardLogoutAnnouncement: () => announcementBox.heard,
  listenForLogoutAnnouncements: () => announcementBox.listen()
}));

function makeQuestion({
  id,
  categoryId,
  entityType,
  required = false
}: {
  id: string;
  categoryId: string;
  entityType?: EntityType;
  required?: boolean;
}): FakeQuestion {
  return {
    id,
    isMatchable: true,
    required,
    customData: {},
    category: { id: categoryId },
    entityType,
    isAnswered: (answer) => answer?.value != null
  };
}

/**
 * A category whose lookup answers as the data model's does: a question addressed to one entity type is returned for that type and for a lookup that names no type, and an unscoped question for every lookup.
 */
function makeCategory({
  id,
  type,
  questions,
  log
}: {
  id: string;
  type: string;
  questions: Array<Omit<Parameters<typeof makeQuestion>[0], 'categoryId'>>;
  log?: CallLog;
}): FakeCategory {
  const all = questions.map((question) => makeQuestion({ ...question, categoryId: id }));
  return {
    id,
    type,
    isInfo: type === QUESTION_CATEGORY_TYPE.Info,
    isOpinion: type === QUESTION_CATEGORY_TYPE.Opinion,
    appliesTo: (targets) => {
      log?.appliesTo.push(targets);
      return true;
    },
    getApplicableQuestions: (targets) => {
      log?.getApplicableQuestions.push(targets);
      return all.filter((q) => !q.entityType || !targets.entityType || q.entityType === targets.entityType);
    }
  };
}

/** A data root with one election and one constituency, which every nomination of {@link makeUserData} names. */
function makeDataRoot(questionCategories: Array<FakeCategory>): FakeDataRoot {
  return {
    questionCategories,
    questions: [],
    elections: [ELECTION],
    constituencies: [CONSTITUENCY],
    getElection: () => ELECTION,
    getConstituency: () => CONSTITUENCY
  };
}

/** One opinion category holding a question for each entity type and one for both, and one info category holding a required question for both. */
function makeScopedDataRoot(log?: CallLog): FakeDataRoot {
  return makeDataRoot([
    makeCategory({
      id: 'opinion',
      type: QUESTION_CATEGORY_TYPE.Opinion,
      questions: [
        { id: 'q-candidate', entityType: ENTITY_TYPE.Candidate },
        { id: 'q-organization', entityType: ENTITY_TYPE.Organization },
        { id: 'q-any' }
      ],
      log
    }),
    makeCategory({
      id: 'info',
      type: QUESTION_CATEGORY_TYPE.Info,
      questions: [{ id: 'q-info', required: true }],
      log
    })
  ]);
}

const ENTITY_ID = '7c1f0a52-3d7e-4b1f-9c56-2f1a8e0d4b63';

/** The stored data of an entity nominated in the one election, with an answer to each of `answered`. */
function makeUserData({
  type,
  answered = [],
  entity = {},
  localizedNames
}: {
  type: 'candidate' | 'organization';
  answered?: Array<string>;
  entity?: Record<string, unknown>;
  localizedNames?: FakeUserData['localizedNames'];
}): FakeUserData {
  return {
    entity: {
      type,
      id: ENTITY_ID,
      answers: Object.fromEntries(answered.map((id) => [id, { value: 'answer' }])),
      ...entity
    },
    ...(localizedNames && { localizedNames }),
    nominations: [{ electionId: ELECTION.id, constituencyId: CONSTITUENCY.id }]
  };
}

/** The ids of a list of questions, in order. */
function ids(questions: ReadonlyArray<{ id: string }>): Array<string> {
  return questions.map((q) => q.id);
}

/**
 * Construct the real provider inside an effect root and settle its effects.
 * @returns The live provider and the root's teardown.
 */
async function construct(): Promise<{ provider: ContestantContextProvider; cleanup: () => void }> {
  // Imported here so that the module mocks above are wired before the provider class evaluates its field initializers.
  const { ContestantContextProvider: Provider } = await import('./contestantContext.svelte');
  let provider!: ContestantContextProvider;
  const cleanup = $effect.root(() => {
    provider = new Provider();
  });
  flushSync();
  return { provider, cleanup };
}

/** Check a code that answers with a status, which the entry flow then holds. */
async function enterCode(provider: ContestantContextProvider, code: string, status: 'valid' | 'used'): Promise<void> {
  const writer = writerBox.writer;
  writerBox.writer = { checkInvitationCode: async () => status };
  await provider.checkInvitationCode({ code });
  writerBox.writer = writer;
}

describe('contestantContext — the nominations lock', () => {
  let cleanup: (() => void) | undefined;

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    resetWorld();
  });

  it.each([
    ['absent', false, { access: {} }],
    ['open', false, { access: { contestantEditing: 'open' } }],
    ['nominationsLocked', true, { access: { contestantEditing: 'nominationsLocked' } }],
    ['locked', true, { access: { contestantEditing: 'locked' } }]
  ] as const)('with the setting %s it is %s', async (_label, expected, settings) => {
    world.settings = settings;
    const built = await construct();
    cleanup = built.cleanup;

    expect(built.provider.nominationsLocked).toBe(expected);
  });

  it('locks nominations alone under nominationsLocked, and answers with them under locked', async () => {
    world.settings = { access: { contestantEditing: 'locked' } };
    const answers = await construct();
    expect(answers.provider.nominationsLocked).toBe(true);
    expect(answers.provider.answersLocked).toBe(true);
    answers.cleanup();

    world.settings = { access: { contestantEditing: 'nominationsLocked' } };
    const nominations = await construct();
    cleanup = nominations.cleanup;
    expect(nominations.provider.nominationsLocked).toBe(true);
    expect(nominations.provider.answersLocked).toBe(false);
  });

  it('follows a settings payload that replaces the first, for a consumer reading it in an effect', async () => {
    let settings = $state.raw<FakeSettings>({ access: {} });
    Object.defineProperty(world, 'settings', { get: () => settings, configurable: true });
    const { ContestantContextProvider } = await import('./contestantContext.svelte');
    const seen: Array<boolean> = [];
    cleanup = $effect.root(() => {
      const provider = new ContestantContextProvider();
      $effect(() => {
        seen.push(provider.nominationsLocked);
      });
    });
    flushSync();
    expect(seen).toEqual([false]);

    settings = { access: { contestantEditing: 'nominationsLocked' } };
    flushSync();
    expect(seen).toEqual([false, true]);

    settings = { access: { contestantEditing: 'open' } };
    flushSync();
    expect(seen).toEqual([false, true, false]);
  });
});

describe('contestantContext — the questions the store saves answers to', () => {
  let cleanup: (() => void) | undefined;

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    resetWorld();
  });

  it('are the questions the entity load served, not every question the data root was once given', async () => {
    world.dataRoot = { ...EMPTY_DATA_ROOT, questions: [{ id: 'q1' }, { id: 'q-drafted' }] };
    pageBox.page.data = { questionData: { categories: [], questions: [{ id: 'q1' }] } };
    const built = await construct();
    cleanup = built.cleanup;

    expect([...(storeBox.options.questionIds?.() ?? [])]).toEqual(['q1']);
  });

  it("are the data root's while the page data holds no question data", async () => {
    world.dataRoot = { ...EMPTY_DATA_ROOT, questions: [{ id: 'q1' }] };
    const built = await construct();
    cleanup = built.cleanup;

    expect([...(storeBox.options.questionIds?.() ?? [])]).toEqual(['q1']);
  });

  it('are the questions the lists and the blocks hold, after a reload drops one the data root still holds', async () => {
    const page = $state<FakePage>({
      data: { questionData: { categories: [], questions: [{ id: 'q-kept' }, { id: 'q-drafted' }, { id: 'q-info' }] } },
      params: {}
    });
    pageBox.page = page;
    world.dataRoot = makeDataRoot([
      makeCategory({ id: 'opinion', type: QUESTION_CATEGORY_TYPE.Opinion, questions: [{ id: 'q-kept' }] }),
      makeCategory({ id: 'drafted', type: QUESTION_CATEGORY_TYPE.Opinion, questions: [{ id: 'q-drafted' }] }),
      makeCategory({ id: 'info', type: QUESTION_CATEGORY_TYPE.Info, questions: [{ id: 'q-info' }] })
    ]);
    world.userData = makeUserData({ type: 'candidate' });
    const built = await construct();
    cleanup = built.cleanup;
    expect(ids(built.provider.opinionQuestions)).toEqual(['q-kept', 'q-drafted']);

    page.data = { questionData: { categories: [], questions: [{ id: 'q-kept' }, { id: 'q-info' }] } };
    flushSync();

    expect(ids(built.provider.opinionQuestions)).toEqual(['q-kept']);
    expect(ids(built.provider.questionBlocks.questions)).toEqual(['q-kept']);
    expect(built.provider.questionBlocks.blocks.map(ids)).toEqual([['q-kept']]);
    expect(ids(built.provider.opinionQuestionCategories)).toEqual(['opinion']);
    expect(ids(built.provider.infoQuestions)).toEqual(['q-info']);
    expect([...(storeBox.options.questionIds?.() ?? [])]).toEqual(['q-kept', 'q-info']);
  });

  it('are none, after a reload serves no question at all', async () => {
    const page = $state<FakePage>({
      data: { questionData: { categories: [], questions: [{ id: 'q-drafted' }] } },
      params: {}
    });
    pageBox.page = page;
    world.dataRoot = makeDataRoot([
      makeCategory({ id: 'drafted', type: QUESTION_CATEGORY_TYPE.Opinion, questions: [{ id: 'q-drafted' }] })
    ]);
    world.userData = makeUserData({ type: 'candidate' });
    const built = await construct();
    cleanup = built.cleanup;
    expect(ids(built.provider.opinionQuestions)).toEqual(['q-drafted']);

    page.data = { questionData: { categories: [], questions: [] } };
    flushSync();

    expect(built.provider.opinionQuestions).toEqual([]);
    expect(built.provider.questionBlocks.blocks).toEqual([]);
    expect([...(storeBox.options.questionIds?.() ?? ['unfiltered'])]).toEqual([]);
  });

  it('are read again by running the entity load again', async () => {
    const built = await construct();
    cleanup = built.cleanup;

    await storeBox.options.reloadQuestions?.();

    expect(navigationBox.invalidate).toHaveBeenCalledExactlyOnceWith(CONTESTANT_ENTITY_DEPENDENCY);
  });
});

describe('contestantContext — the tracking members of the app context', () => {
  let cleanup: (() => void) | undefined;

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    resetWorld();
    Object.defineProperty(tracking, 'policyInput', { value: undefined, writable: true, configurable: true });
  });

  it('holds `setPageVisible` and `analyticsPolicy` as the references the app context forwards', async () => {
    const built = await construct();
    cleanup = built.cleanup;

    expect(typeof built.provider.setPageVisible).toBe('function');
    expect(built.provider.setPageVisible).toBe(tracking.setPageVisible);
    expect(built.provider.analyticsPolicy).toBe(tracking.analyticsPolicy);
    const descriptor = Object.getOwnPropertyDescriptor(built.provider.analyticsPolicy, 'current');
    expect(typeof descriptor?.get).toBe('function');
  });

  it('has no own member for a send handler', async () => {
    const built = await construct();
    cleanup = built.cleanup;

    // The app context has no member for a third-party send handler. A declaration left on the class would still make an own member, holding `undefined`.
    expect(Object.keys(built.provider).filter((key) => /tracking/i.test(key))).toEqual([]);
  });

  it('reads `analyticsPolicy.current` through to a change of the send-policy input, for a consumer reading it in an effect', async () => {
    const inactive = {
      projection: { active: false, consentMode: 'gated', visitIdMode: 'memory' },
      globalPrivacyControl: false,
      trackEvents: true,
      consent: undefined
    };
    const active = { ...inactive, projection: { ...inactive.projection, active: true } };
    let policyInput = $state.raw<typeof inactive>(inactive);
    Object.defineProperty(tracking, 'policyInput', { get: () => policyInput, configurable: true });
    const { ContestantContextProvider } = await import('./contestantContext.svelte');
    const seen: Array<unknown> = [];
    cleanup = $effect.root(() => {
      const provider = new ContestantContextProvider();
      $effect(() => {
        seen.push(provider.analyticsPolicy.current);
      });
    });
    flushSync();
    expect(seen).toEqual([inactive]);

    policyInput = active;
    flushSync();
    expect(seen).toEqual([inactive, active]);
  });
});

describe("contestantContext — the question scope is the loaded entity's type", () => {
  let cleanup: (() => void) | undefined;

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    resetWorld();
  });

  it.each([[ENTITY_TYPE.Candidate], [ENTITY_TYPE.Organization]] as const)(
    'every applicability check and every applicable-question lookup receives the %s type while one is loaded',
    async (type) => {
      const log: CallLog = { appliesTo: [], getApplicableQuestions: [] };
      world.dataRoot = makeScopedDataRoot(log);
      world.userData = makeUserData({ type });
      const built = await construct();
      cleanup = built.cleanup;

      // The blocks are built by a lookup of the context's own, beside the shared rollup's, so both logs hold calls of both.
      expect(log.appliesTo.length).toBeGreaterThan(0);
      expect(log.getApplicableQuestions.length).toBeGreaterThan(0);
      for (const targets of [...log.appliesTo, ...log.getApplicableQuestions]) expect(targets.entityType).toBe(type);
    }
  );

  it.each([
    [ENTITY_TYPE.Candidate, ['q-candidate', 'q-any']],
    [ENTITY_TYPE.Organization, ['q-organization', 'q-any']]
  ] as const)(
    'the %s is asked the questions addressed to its type and the unscoped ones, in its lists and in its blocks',
    async (type, expected) => {
      world.dataRoot = makeScopedDataRoot();
      world.userData = makeUserData({ type });
      const built = await construct();
      cleanup = built.cleanup;

      expect(ids(built.provider.opinionQuestions)).toEqual(expected);
      expect(ids(built.provider.questionBlocks.questions)).toEqual(expected);
      expect(built.provider.questionBlocks.blocks.map(ids)).toEqual([expected]);
      expect(ids(built.provider.infoQuestions)).toEqual(['q-info']);
      expect(ids(built.provider.opinionQuestionCategories)).toEqual(['opinion']);
      expect(ids(built.provider.infoQuestionCategories)).toEqual(['info']);
    }
  );

  it('with no entity loaded the lists and the blocks are empty and no lookup is made, scoped or not', async () => {
    const log: CallLog = { appliesTo: [], getApplicableQuestions: [] };
    world.dataRoot = makeScopedDataRoot(log);
    const built = await construct();
    cleanup = built.cleanup;

    expect(built.provider.opinionQuestions).toEqual([]);
    expect(built.provider.infoQuestions).toEqual([]);
    expect(built.provider.opinionQuestionCategories).toEqual([]);
    expect(built.provider.infoQuestionCategories).toEqual([]);
    expect(built.provider.questionBlocks.blocks).toEqual([]);
    expect(built.provider.questionBlocks.questions).toEqual([]);
    expect(built.provider.questionBlocks.getByCategory({ id: 'opinion' } as QuestionCategory)).toBeUndefined();
    expect(built.provider.questionBlocks.getByQuestion({ id: 'q-any' } as AnyQuestionVariant)).toBeUndefined();
    expect(log.appliesTo).toEqual([]);
    expect(log.getApplicableQuestions).toEqual([]);
  });

  it('follows the store from an entity of one type to an entity of the other, and to none', async () => {
    let userData = $state.raw<FakeUserData | undefined>(makeUserData({ type: 'candidate' }));
    Object.defineProperty(world, 'userData', { get: () => userData, configurable: true });
    world.dataRoot = makeScopedDataRoot();
    const built = await construct();
    cleanup = built.cleanup;
    expect(ids(built.provider.opinionQuestions)).toEqual(['q-candidate', 'q-any']);

    userData = makeUserData({ type: 'organization' });
    flushSync();
    expect(ids(built.provider.opinionQuestions)).toEqual(['q-organization', 'q-any']);
    expect(ids(built.provider.questionBlocks.questions)).toEqual(['q-organization', 'q-any']);

    userData = undefined;
    flushSync();
    expect(built.provider.opinionQuestions).toEqual([]);
    expect(built.provider.questionBlocks.blocks).toEqual([]);
  });
});

describe('contestantContext — questionsReady', () => {
  let cleanup: (() => void) | undefined;

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    resetWorld();
  });

  it('is false while no entity is loaded, whatever the data root holds', async () => {
    world.dataRoot = makeScopedDataRoot();
    const built = await construct();
    cleanup = built.cleanup;

    expect(built.provider.questionsReady).toBe(false);
  });

  it('is false for a loaded entity while no election is selected', async () => {
    world.userData = makeUserData({ type: 'organization' });
    const built = await construct();
    cleanup = built.cleanup;

    expect(built.provider.selectedElections).toEqual([]);
    expect(built.provider.questionsReady).toBe(false);
  });

  it('with a loaded entity and no selected election the lists and the blocks are empty and no lookup is made, whatever the data root holds', async () => {
    const log: CallLog = { appliesTo: [], getApplicableQuestions: [] };
    // Categories whose questions apply to any election, in a data root that resolves no election for the entity.
    world.dataRoot = { ...makeScopedDataRoot(log), elections: [], constituencies: [] };
    world.userData = makeUserData({ type: 'candidate' });
    const built = await construct();
    cleanup = built.cleanup;

    expect(built.provider.selectedElections).toEqual([]);
    expect(built.provider.opinionQuestions).toEqual([]);
    expect(built.provider.infoQuestions).toEqual([]);
    expect(built.provider.opinionQuestionCategories).toEqual([]);
    expect(built.provider.infoQuestionCategories).toEqual([]);
    expect(built.provider.questionBlocks.blocks).toEqual([]);
    expect(built.provider.questionBlocks.questions).toEqual([]);
    expect(built.provider.questionsReady).toBe(false);
    expect(log.appliesTo).toEqual([]);
    expect(log.getApplicableQuestions).toEqual([]);
  });

  it('is true after a rollup for a loaded entity that produced questions', async () => {
    world.dataRoot = makeScopedDataRoot();
    world.userData = makeUserData({ type: 'organization' });
    const built = await construct();
    cleanup = built.cleanup;

    expect(built.provider.questionsReady).toBe(true);
    expect(built.provider.opinionQuestions.length).toBeGreaterThan(0);
  });

  it('is true after a rollup for a loaded entity that produced none', async () => {
    world.dataRoot = makeDataRoot([
      makeCategory({
        id: 'opinion',
        type: QUESTION_CATEGORY_TYPE.Opinion,
        questions: [{ id: 'q-candidate', entityType: ENTITY_TYPE.Candidate }]
      })
    ]);
    world.userData = makeUserData({ type: 'organization' });
    const built = await construct();
    cleanup = built.cleanup;

    expect(built.provider.questionsReady).toBe(true);
    expect(built.provider.opinionQuestions).toEqual([]);
    expect(built.provider.infoQuestions).toEqual([]);
  });

  /** A data root that holds the one election and constituency of these tests and answers nothing for any other id, as a data root does. */
  function strictDataRoot(): FakeDataRoot {
    function lookup(known: { id: string }): (id: string) => { id: string } {
      return (id) => {
        if (id !== known.id) throw new Error(`no such object: ${id}`);
        return known;
      };
    }
    return { ...makeScopedDataRoot(), getElection: lookup(ELECTION), getConstituency: lookup(CONSTITUENCY) };
  }

  it('skips, and logs, a nomination whose election or constituency the data root does not hold, and rolls up for the others', async () => {
    const logged = vi.spyOn(appLog, 'error').mockImplementation(() => undefined);
    world.dataRoot = strictDataRoot();
    world.userData = {
      ...makeUserData({ type: 'organization' }),
      nominations: [
        { electionId: 'election-not-in-the-data', constituencyId: 'constituency-not-in-the-data' },
        { electionId: ELECTION.id, constituencyId: CONSTITUENCY.id }
      ]
    };
    const built = await construct();
    cleanup = built.cleanup;

    expect(built.provider.selectedElections).toEqual([ELECTION]);
    expect(built.provider.selectedConstituencies).toEqual([CONSTITUENCY]);
    expect(built.provider.questionsReady).toBe(true);
    expect(built.provider.opinionQuestions.length).toBeGreaterThan(0);
    expect(logged).toHaveBeenCalled();
  });

  it('is true with no question for an entity whose nominations name no election the data root holds, so its state is decided', async () => {
    vi.spyOn(appLog, 'error').mockImplementation(() => undefined);
    world.dataRoot = strictDataRoot();
    world.userData = {
      ...makeUserData({ type: 'organization' }),
      nominations: [{ electionId: 'election-not-in-the-data', constituencyId: CONSTITUENCY.id }]
    };
    const built = await construct();
    cleanup = built.cleanup;

    expect(built.provider.selectedElections).toEqual([]);
    expect(built.provider.questionsReady).toBe(true);
    expect(built.provider.opinionQuestions).toEqual([]);
    expect(built.provider.infoQuestions).toEqual([]);
  });

  it('is false again once the store holds no entity, as after leaveEntity', async () => {
    let userData = $state.raw<FakeUserData | undefined>(makeUserData({ type: 'organization' }));
    Object.defineProperty(world, 'userData', { get: () => userData, configurable: true });
    world.dataRoot = makeScopedDataRoot();
    const built = await construct();
    cleanup = built.cleanup;
    expect(built.provider.questionsReady).toBe(true);

    userData = undefined;
    flushSync();
    expect(built.provider.questionsReady).toBe(false);
    expect(built.provider.opinionQuestions).toEqual([]);
  });

  it('never disagrees with the lists in what a consumer reads: ready with the questions, not ready without', async () => {
    let userData = $state.raw<FakeUserData | undefined>(undefined);
    Object.defineProperty(world, 'userData', { get: () => userData, configurable: true });
    world.dataRoot = makeScopedDataRoot();
    const { ContestantContextProvider } = await import('./contestantContext.svelte');
    const seen: Array<{ ready: boolean; opinion: number }> = [];
    cleanup = $effect.root(() => {
      const provider = new ContestantContextProvider();
      $effect(() => {
        seen.push({ ready: provider.questionsReady, opinion: provider.opinionQuestions.length });
      });
    });
    flushSync();

    userData = makeUserData({ type: 'organization' });
    flushSync();
    userData = undefined;
    flushSync();

    expect(seen.at(0)).toEqual({ ready: false, opinion: 0 });
    expect(seen).toContainEqual({ ready: true, opinion: 2 });
    expect(seen.at(-1)).toEqual({ ready: false, opinion: 0 });
    // This data root holds questions for an organization, so a reading that is ready with none, or holds some without being ready, is a frame in which the two disagreed.
    for (const reading of seen) expect(reading.ready).toBe(reading.opinion > 0);
  });
});

describe('contestantContext — taskState.allComplete and the required name fields', () => {
  const REQUIRED_LOCALE = requiredNameLocale();
  const OTHER_LOCALE = REQUIRED_LOCALE === 'fi' ? 'sv' : 'fi';
  /** Every question an organization or a candidate is asked in {@link makeScopedDataRoot}, whichever type the scope is. */
  const ALL_ANSWERED = ['q-candidate', 'q-organization', 'q-any', 'q-info'];

  let cleanup: (() => void) | undefined;

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    resetWorld();
  });

  /**
   * Load an entity into the store and list it, selected by the route, with the given confirmation.
   */
  function loadEntity({
    type,
    confirmed,
    answered = ALL_ANSWERED,
    entity,
    localizedNames
  }: {
    type: 'candidate' | 'organization';
    confirmed: boolean;
    answered?: Array<string>;
    entity?: Record<string, unknown>;
    localizedNames?: FakeUserData['localizedNames'];
  }): void {
    world.dataRoot = makeScopedDataRoot();
    world.userData = makeUserData({ type, answered, entity, localizedNames });
    const listed =
      type === 'candidate'
        ? ({ type, id: ENTITY_ID, firstName: 'Listed', lastName: 'Entity', confirmed } satisfies UserEntity)
        : ({ type, id: ENTITY_ID, name: 'Listed', confirmed } satisfies UserEntity);
    // The page data holds the entity's user data beside the list, as it does on every page below the entity-level load.
    pageBox.page = {
      data: { entities: [listed], contestantUserData: world.userData },
      params: { entityType: type, entityId: ENTITY_ID }
    };
  }

  const NAME_IN_OTHER_LOCALE = { name: { [OTHER_LOCALE]: 'Nimi' }, shortName: null };
  const NAME_IN_REQUIRED_LOCALE = { name: { [REQUIRED_LOCALE]: 'Name' }, shortName: null };

  it('is false for an unconfirmed organization whose saved name has no entry in the required locale', async () => {
    loadEntity({ type: 'organization', confirmed: false, localizedNames: NAME_IN_OTHER_LOCALE });
    const built = await construct();
    cleanup = built.cleanup;

    expect(built.provider.unansweredOpinionQuestions).toEqual([]);
    expect(built.provider.unansweredRequiredInfoQuestions).toEqual([]);
    expect(built.provider.taskState.allComplete).toBe(false);
  });

  it.each([
    ['no name at all', { name: null, shortName: null }],
    [
      'a blank entry in the required locale',
      { name: { [REQUIRED_LOCALE]: '   ', [OTHER_LOCALE]: 'Nimi' }, shortName: null }
    ]
  ])('is false for an unconfirmed organization with %s', async (_label, localizedNames) => {
    loadEntity({ type: 'organization', confirmed: false, localizedNames });
    const built = await construct();
    cleanup = built.cleanup;

    expect(built.provider.taskState.allComplete).toBe(false);
  });

  it('is true for an unconfirmed organization once its saved name has an entry in the required locale, with no short name', async () => {
    loadEntity({ type: 'organization', confirmed: false, localizedNames: NAME_IN_REQUIRED_LOCALE });
    const built = await construct();
    cleanup = built.cleanup;

    expect(built.provider.taskState.allComplete).toBe(true);
  });

  it('follows the saved name: false without the required entry, true once a save stores it', async () => {
    let userData = $state.raw<FakeUserData | undefined>(undefined);
    loadEntity({ type: 'organization', confirmed: false, localizedNames: NAME_IN_OTHER_LOCALE });
    userData = world.userData;
    Object.defineProperty(world, 'userData', { get: () => userData, configurable: true });
    const built = await construct();
    cleanup = built.cleanup;
    expect(built.provider.taskState.allComplete).toBe(false);

    userData = makeUserData({ type: 'organization', answered: ALL_ANSWERED, localizedNames: NAME_IN_REQUIRED_LOCALE });
    flushSync();
    expect(built.provider.taskState.allComplete).toBe(true);
  });

  it('is true for a confirmed organization whose saved name has no entry in the required locale', async () => {
    loadEntity({ type: 'organization', confirmed: true, localizedNames: NAME_IN_OTHER_LOCALE });
    const built = await construct();
    cleanup = built.cleanup;

    expect(built.provider.taskState.allComplete).toBe(true);
  });

  it('is true for an unconfirmed organization without the required entry while answers are locked', async () => {
    loadEntity({ type: 'organization', confirmed: false, localizedNames: NAME_IN_OTHER_LOCALE });
    world.settings = { access: { contestantEditing: 'locked' } };
    const built = await construct();
    cleanup = built.cleanup;

    expect(built.provider.taskState.allComplete).toBe(true);
  });

  it.each([
    ['first name is blank', { firstName: '  ', lastName: 'Candidate' }],
    ['first name is absent', { lastName: 'Candidate' }],
    ['last name is blank', { firstName: 'Ada', lastName: '' }]
  ])('is false for an unconfirmed candidate whose saved %s', async (_label, entity) => {
    loadEntity({ type: 'candidate', confirmed: false, entity });
    const built = await construct();
    cleanup = built.cleanup;

    expect(built.provider.unansweredOpinionQuestions).toEqual([]);
    expect(built.provider.taskState.allComplete).toBe(false);
  });

  it('is true for an unconfirmed candidate with both saved names', async () => {
    loadEntity({ type: 'candidate', confirmed: false, entity: { firstName: 'Ada', lastName: 'Candidate' } });
    const built = await construct();
    cleanup = built.cleanup;

    expect(built.provider.taskState.allComplete).toBe(true);
  });

  it('is true for a confirmed candidate, whatever its saved names hold', async () => {
    loadEntity({ type: 'candidate', confirmed: true, entity: { firstName: '', lastName: '' } });
    const built = await construct();
    cleanup = built.cleanup;

    expect(built.provider.taskState.allComplete).toBe(true);
  });

  it.each([
    ['an opinion question', ['q-candidate', 'q-organization', 'q-info']],
    ['a required info question', ['q-candidate', 'q-organization', 'q-any']]
  ])('is false for an entity with its name while %s is unanswered, as before', async (_label, answered) => {
    loadEntity({ type: 'organization', confirmed: false, answered, localizedNames: NAME_IN_REQUIRED_LOCALE });
    const organization = await construct();
    expect(organization.provider.taskState.allComplete).toBe(false);
    organization.cleanup();

    loadEntity({ type: 'candidate', confirmed: true, answered, entity: { firstName: 'Ada', lastName: 'Candidate' } });
    const candidate = await construct();
    cleanup = candidate.cleanup;
    expect(candidate.provider.taskState.allComplete).toBe(false);
  });

  it.each([
    [
      'an unconfirmed organization whose saved name has no entry in the required locale',
      { type: 'organization' as const, localizedNames: NAME_IN_OTHER_LOCALE }
    ],
    [
      'an unconfirmed candidate whose saved first name is blank',
      { type: 'candidate' as const, entity: { firstName: '', lastName: 'Candidate' } }
    ]
  ])(
    'is true for %s while an administrator acts as it, who edits its names in the Admin App',
    async (_label, loaded) => {
      loadEntity({ confirmed: false, ...loaded });
      const userData = world.userData!;
      pageBox.page = {
        data: {
          user: { id: 'admin-1' },
          actAs: { entityType: loaded.type, entityId: ENTITY_ID, contestantLock: 'open' },
          contestantUserData: { ...userData, entity: { ...userData.entity, confirmed: false } }
        },
        params: { entityType: loaded.type, entityId: ENTITY_ID }
      };
      const built = await construct();
      cleanup = built.cleanup;

      expect(built.provider.selectedEntity?.confirmed).toBe(false);
      expect(built.provider.unansweredOpinionQuestions).toEqual([]);
      expect(built.provider.unansweredRequiredInfoQuestions).toEqual([]);
      expect(built.provider.taskState.allComplete).toBe(true);
    }
  );

  it('is false with no entity loaded, although no question is unanswered then', async () => {
    const built = await construct();
    cleanup = built.cleanup;

    expect(built.provider.unansweredOpinionQuestions).toEqual([]);
    expect(built.provider.unansweredRequiredInfoQuestions).toEqual([]);
    expect(built.provider.taskState.allComplete).toBe(false);
  });
});

describe('contestantContext — the task state', () => {
  /** An id of an entity other than the one the route names. */
  const OTHER_ID = '0b9d6f3a-5c2e-4d81-a7f4-6e3c1b2a9d70';
  const NOMINATION = { electionId: ELECTION.id, constituencyId: CONSTITUENCY.id };
  const NOMINATION_TASK_ROUTE = { route: 'ContestantAppNominations' };
  const EDITOR_ENTRY_ROUTE = { route: 'ContestantAppNominationElections' };

  let cleanup: (() => void) | undefined;

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    resetWorld();
  });

  /** The root load's elections: one that admits every entity type. */
  const ADMITTING_ELECTIONS = [{ id: ELECTION.id, nominationShape: 'organization_list_and_independents' }];

  /**
   * Open a page of a confirmed, listed entity: the route names it and the page data holds its user data with the given nominations, beside the root load's elections. The store is left as it is.
   */
  function openEntity({
    type = 'candidate',
    nominations,
    electionData = ADMITTING_ELECTIONS
  }: {
    type?: 'candidate' | 'organization';
    nominations: Array<{ electionId: string; constituencyId: string }>;
    electionData?: Array<{ id: string; nominationShape?: string }>;
  }): void {
    const listed =
      type === 'candidate'
        ? ({ type, id: ENTITY_ID, firstName: 'Listed', lastName: 'Entity', confirmed: true } satisfies UserEntity)
        : ({ type, id: ENTITY_ID, name: 'Listed', confirmed: true } satisfies UserEntity);
    pageBox.page = {
      data: { entities: [listed], electionData, contestantUserData: { entity: { type, id: ENTITY_ID }, nominations } },
      params: { entityType: type, entityId: ENTITY_ID }
    };
  }

  /** The id and status of each task, in order. */
  function statuses(provider: ContestantContextProvider): Array<[string, string | undefined]> {
    return provider.taskState.tasks.map((task) => [task.id, task.status]);
  }

  const NO_NOMINATION = [
    ['nomination', 'incomplete'],
    ['profile', 'blocked'],
    ['questions', 'blocked']
  ];

  it('answers with the nominations of the page data, and with nothing on a page whose data holds no entity', async () => {
    const page = $state<FakePage>({ data: {}, params: {} });
    pageBox.page = page;
    const built = await construct();
    cleanup = built.cleanup;
    expect(built.provider.nominations).toBeUndefined();

    page.data = { contestantUserData: { entity: { type: 'candidate', id: ENTITY_ID }, nominations: [NOMINATION] } };
    flushSync();
    expect(built.provider.nominations).toEqual([NOMINATION]);

    page.data = { contestantUserData: { entity: { type: 'candidate', id: ENTITY_ID }, nominations: [] } };
    flushSync();
    expect(built.provider.nominations).toEqual([]);
  });

  it('knows an entity with no nomination from the page data alone, before the store holds anything', async () => {
    openEntity({ nominations: [] });
    const built = await construct();
    cleanup = built.cleanup;

    expect(statuses(built.provider)).toEqual(NO_NOMINATION);
    expect(built.provider.taskState.nextStep).toEqual({ task: 'nomination', route: EDITOR_ENTRY_ROUTE });
    expect(built.provider.taskState.previewOpen).toBe(false);
    expect(built.provider.taskState.known).toBe(true);
    expect(built.provider.taskState.allComplete).toBe(false);
  });

  it("leads the nomination task of an entity with no nomination to the editor's entry while neither lock is on", async () => {
    world.settings = { access: { contestantEditing: 'open' } };
    openEntity({ nominations: [] });
    const built = await construct();
    cleanup = built.cleanup;

    expect(built.provider.taskState.tasks[0]).toEqual({
      id: 'nomination',
      status: 'incomplete',
      route: EDITOR_ENTRY_ROUTE
    });
    expect(built.provider.taskState.nextStep).toEqual({ task: 'nomination', route: EDITOR_ENTRY_ROUTE });
  });

  it.each([
    ['no election', []],
    ['only an election that does not admit its type', [{ id: ELECTION.id, nominationShape: 'organization_only' }]]
  ])(
    'leads the nomination task of an entity with no nomination to the nominations view where the project holds %s, with neither lock on',
    async (_label, electionData) => {
      world.settings = { access: { contestantEditing: 'open' } };
      openEntity({ nominations: [], electionData });
      const built = await construct();
      cleanup = built.cleanup;

      expect(statuses(built.provider)).toEqual(NO_NOMINATION);
      expect(built.provider.taskState.tasks[0]).toEqual({
        id: 'nomination',
        status: 'incomplete',
        route: NOMINATION_TASK_ROUTE
      });
      expect(built.provider.taskState.nextStep).toEqual({ task: 'nomination', route: NOMINATION_TASK_ROUTE });
    }
  );

  it.each<[string, FakeSettings]>([
    ['the nominations lock', { access: { contestantEditing: 'nominationsLocked' } }],
    ['the lock on everything', { access: { contestantEditing: 'locked' } }]
  ])(
    'leads the nomination task of an entity with no nomination to the nominations view under %s',
    async (_label, settings) => {
      world.settings = settings;
      openEntity({ nominations: [] });
      const built = await construct();
      cleanup = built.cleanup;

      expect(statuses(built.provider)).toEqual(NO_NOMINATION);
      expect(built.provider.taskState.tasks[0]).toEqual({
        id: 'nomination',
        status: 'incomplete',
        route: NOMINATION_TASK_ROUTE
      });
      expect(built.provider.taskState.nextStep).toEqual({ task: 'nomination', route: NOMINATION_TASK_ROUTE });
    }
  );

  it('follows a lock that comes on and goes off again under a live context, for an entity with no nomination', async () => {
    let settings = $state.raw<FakeSettings>({ access: { contestantEditing: 'open' } });
    Object.defineProperty(world, 'settings', { get: () => settings, configurable: true });
    openEntity({ nominations: [] });
    const built = await construct();
    cleanup = built.cleanup;
    expect(built.provider.taskState.nextStep?.route).toEqual(EDITOR_ENTRY_ROUTE);

    settings = { access: { contestantEditing: 'locked' } };
    flushSync();
    expect(built.provider.taskState.nextStep?.route).toEqual(NOMINATION_TASK_ROUTE);
    expect(built.provider.taskState.tasks[0].route).toEqual(NOMINATION_TASK_ROUTE);

    settings = { access: { contestantEditing: 'open' } };
    flushSync();
    expect(built.provider.taskState.nextStep?.route).toEqual(EDITOR_ENTRY_ROUTE);
  });

  it.each<[string, FakeSettings]>([
    ['the nominations lock', { access: { contestantEditing: 'nominationsLocked' } }],
    ['neither lock', { access: { contestantEditing: 'open' } }]
  ])(
    'leads the nomination task of an entity that has a nomination to the nominations view under %s',
    async (_label, settings) => {
      world.settings = settings;
      openEntity({ nominations: [NOMINATION] });
      world.dataRoot = makeScopedDataRoot();
      world.userData = makeUserData({ type: 'candidate' });
      const built = await construct();
      cleanup = built.cleanup;

      expect(built.provider.taskState.tasks[0]).toEqual({
        id: 'nomination',
        status: 'complete',
        route: NOMINATION_TASK_ROUTE
      });
    }
  );

  it('keeps that answer once the store holds the entity, also over a data root that holds questions it is not asked', async () => {
    openEntity({ nominations: [] });
    world.dataRoot = makeScopedDataRoot();
    world.userData = {
      ...makeUserData({ type: 'candidate', answered: ['q-candidate', 'q-any', 'q-info'] }),
      nominations: []
    };
    const built = await construct();
    cleanup = built.cleanup;

    expect(built.provider.opinionQuestions).toEqual([]);
    expect(built.provider.infoQuestions).toEqual([]);
    expect(statuses(built.provider)).toEqual(NO_NOMINATION);
    expect(built.provider.taskState.tasks.every((task) => task.count === undefined)).toBe(true);
    expect(built.provider.taskState.nextStep).toEqual({ task: 'nomination', route: EDITOR_ENTRY_ROUTE });
    expect(built.provider.taskState.previewOpen).toBe(false);
    expect(built.provider.taskState.allComplete).toBe(false);
  });

  it('with a nomination and the store still empty the profile and the questions have no status, and nothing is complete', async () => {
    openEntity({ nominations: [NOMINATION] });
    world.dataRoot = makeScopedDataRoot();
    const built = await construct();
    cleanup = built.cleanup;

    expect(statuses(built.provider)).toEqual([
      ['nomination', 'complete'],
      ['profile', undefined],
      ['questions', undefined]
    ]);
    expect(built.provider.taskState.nextStep).toBeUndefined();
    expect(built.provider.taskState.previewOpen).toBe(false);
    expect(built.provider.taskState.known).toBe(false);
    expect(built.provider.taskState.allComplete).toBe(false);
  });

  it('counts the unanswered required info questions on the profile, which is the next step, and the questions by their own count', async () => {
    openEntity({ nominations: [NOMINATION] });
    world.dataRoot = makeScopedDataRoot();
    world.userData = makeUserData({ type: 'candidate', answered: ['q-candidate'] });
    const built = await construct();
    cleanup = built.cleanup;

    expect(built.provider.taskState.tasks).toEqual([
      { id: 'nomination', status: 'complete', route: NOMINATION_TASK_ROUTE },
      { id: 'profile', status: 'incomplete', route: { route: 'ContestantAppProfile' }, count: 1 },
      {
        id: 'questions',
        status: 'incomplete',
        route: { route: 'ContestantAppQuestions' },
        count: 1,
        resume: { route: 'ContestantAppQuestion', questionId: 'q-any' }
      }
    ]);
    expect(built.provider.taskState.nextStep).toEqual({ task: 'profile', route: { route: 'ContestantAppProfile' } });
    expect(built.provider.taskState.previewOpen).toBe(false);
    expect(built.provider.taskState.allComplete).toBe(false);
  });

  it.each([
    ['another id', { type: 'candidate', id: OTHER_ID }],
    ['the same id under the other type', { type: 'organization', id: ENTITY_ID }]
  ] as const)(
    'gives the profile and the questions no status while the store holds an entity of %s than the route names',
    async (_label, stored) => {
      openEntity({ nominations: [NOMINATION] });
      world.dataRoot = makeScopedDataRoot();
      world.userData = makeUserData({
        type: stored.type,
        answered: ['q-candidate', 'q-organization', 'q-any', 'q-info'],
        entity: { id: stored.id }
      });
      const built = await construct();
      cleanup = built.cleanup;

      // The lists are those of the stored entity, and every question of them is answered.
      expect(built.provider.questionsReady).toBe(true);
      expect(built.provider.unansweredOpinionQuestions).toEqual([]);
      expect(statuses(built.provider)).toEqual([
        ['nomination', 'complete'],
        ['profile', undefined],
        ['questions', undefined]
      ]);
      expect(built.provider.taskState.previewOpen).toBe(false);
      expect(built.provider.taskState.allComplete).toBe(false);
    }
  );

  it('follows the saved answers without a load: the statuses, the next step, the preview and what complete means', async () => {
    let userData = $state.raw<FakeUserData | undefined>(makeUserData({ type: 'candidate' }));
    Object.defineProperty(world, 'userData', { get: () => userData, configurable: true });
    openEntity({ nominations: [NOMINATION] });
    world.dataRoot = makeScopedDataRoot();
    const built = await construct();
    cleanup = built.cleanup;
    expect(built.provider.taskState.nextStep?.task).toBe('profile');

    userData = makeUserData({ type: 'candidate', answered: ['q-info'] });
    flushSync();
    expect(statuses(built.provider)).toEqual([
      ['nomination', 'complete'],
      ['profile', 'complete'],
      ['questions', 'incomplete']
    ]);
    expect(built.provider.taskState.nextStep).toEqual({
      task: 'questions',
      route: { route: 'ContestantAppQuestions' }
    });
    expect(built.provider.taskState.previewOpen).toBe(false);
    expect(built.provider.taskState.allComplete).toBe(false);

    userData = makeUserData({ type: 'candidate', answered: ['q-info', 'q-candidate', 'q-any'] });
    flushSync();
    expect(statuses(built.provider)).toEqual([
      ['nomination', 'complete'],
      ['profile', 'complete'],
      ['questions', 'complete']
    ]);
    expect(built.provider.taskState.nextStep).toBeUndefined();
    expect(built.provider.taskState.previewOpen).toBe(true);
    expect(built.provider.taskState.allComplete).toBe(true);
    expect(built.provider.taskState.allComplete).toBe(true);
  });

  it.each([
    ['every question it is asked answered', ['q-info', 'q-candidate', 'q-any']],
    ['one question it is asked answered', ['q-candidate']],
    ['nothing answered', []]
  ])(
    'counts no stored answer to a question the entity is not asked: the task state and what complete means are the same with %s',
    async (_label, answered) => {
      // `q-organization` is a question of the data root that a candidate is not asked, and `q-gone` is no question of the data root: the question of an election the entity is no longer nominated in.
      const NOT_ASKED = ['q-organization', 'q-gone'];
      let userData = $state.raw<FakeUserData | undefined>(makeUserData({ type: 'candidate', answered }));
      Object.defineProperty(world, 'userData', { get: () => userData, configurable: true });
      openEntity({ nominations: [NOMINATION] });
      world.dataRoot = makeScopedDataRoot();
      const built = await construct();
      cleanup = built.cleanup;
      const stateBefore = built.provider.taskState;
      const completeBefore = built.provider.taskState.allComplete;
      expect(stateBefore.known).toBe(true);

      userData = makeUserData({ type: 'candidate', answered: [...answered, ...NOT_ASKED] });
      flushSync();

      expect(built.provider.taskState).toEqual(stateBefore);
      expect(built.provider.taskState.allComplete).toBe(completeBefore);
      expect(ids(built.provider.opinionQuestions)).toEqual(['q-candidate', 'q-any']);
      expect(ids(built.provider.unansweredOpinionQuestions)).toEqual(
        ['q-candidate', 'q-any'].filter((id) => !answered.includes(id))
      );
    }
  );

  it.each([
    ['a route that names no entity', {}],
    ['a route that names an entity the list does not hold', { entityType: 'candidate', entityId: OTHER_ID }]
  ])('has no task and no next step on %s', async (_label, params) => {
    openEntity({ nominations: [NOMINATION] });
    pageBox.page = { data: pageBox.page.data, params };
    world.dataRoot = makeScopedDataRoot();
    world.userData = makeUserData({ type: 'candidate', answered: ['q-info', 'q-candidate', 'q-any'] });
    const built = await construct();
    cleanup = built.cleanup;

    expect(built.provider.taskState.tasks).toEqual([]);
    expect(built.provider.taskState.nextStep).toBeUndefined();
    expect(built.provider.taskState.previewOpen).toBe(false);
    expect(built.provider.taskState.allComplete).toBe(false);
  });
});

describe('contestantContext — taskStateWith', () => {
  const NOMINATION = { electionId: ELECTION.id, constituencyId: CONSTITUENCY.id };

  let cleanup: (() => void) | undefined;

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    resetWorld();
  });

  /**
   * Open a page of a confirmed, listed candidate with one nomination, with the store holding it and the given questions answered.
   */
  async function built(answered: Array<string>): Promise<ContestantContextProvider> {
    const listed = { type: 'candidate', id: ENTITY_ID, firstName: 'Listed', lastName: 'Entity', confirmed: true };
    pageBox.page = {
      data: {
        entities: [listed],
        electionData: [{ id: ELECTION.id, nominationShape: 'organization_list_and_independents' }],
        contestantUserData: { entity: { type: 'candidate', id: ENTITY_ID }, nominations: [NOMINATION] }
      },
      params: { entityType: 'candidate', entityId: ENTITY_ID }
    };
    world.dataRoot = makeScopedDataRoot();
    world.userData = makeUserData({ type: 'candidate', answered });
    const result = await construct();
    cleanup = result.cleanup;
    return result.provider;
  }

  /** The status of the task with the given id. */
  function statusOf(state: ContestantContextProvider['taskState'], id: string): string | undefined {
    return state.tasks.find((task) => task.id === id)?.status;
  }

  it('equals taskState with no overrides', async () => {
    const provider = await built(['q-candidate']);

    expect(provider.taskState.known).toBe(true);
    expect(provider.taskStateWith({})).toEqual(provider.taskState);
  });

  it('gives the state with the questions task done once no opinion question is left unanswered', async () => {
    const provider = await built(['q-info', 'q-candidate']);
    expect(statusOf(provider.taskState, 'questions')).toBe('incomplete');

    const prospective = provider.taskStateWith({ unansweredOpinionCount: 0, firstUnansweredOpinionId: undefined });

    expect(statusOf(prospective, 'questions')).toBe('complete');
    expect(prospective.nextStep).toBeUndefined();
    expect(prospective.allComplete).toBe(true);
  });

  it('gives the state with the profile task done once no required info is unanswered and no name is missing', async () => {
    const provider = await built(['q-candidate', 'q-any']);
    expect(statusOf(provider.taskState, 'profile')).toBe('incomplete');

    const prospective = provider.taskStateWith({ unansweredRequiredInfoCount: 0, requiredNameMissing: false });

    expect(statusOf(prospective, 'profile')).toBe('complete');
    expect(prospective.allComplete).toBe(true);
  });

  it('is not known while the entity is not known, whatever the overrides', async () => {
    pageBox.page = { data: {}, params: {} };
    const result = await construct();
    cleanup = result.cleanup;
    const provider = result.provider;
    expect(provider.taskState.known).toBe(false);

    const prospective = provider.taskStateWith({
      unansweredRequiredInfoCount: 0,
      requiredNameMissing: false,
      unansweredOpinionCount: 0,
      firstUnansweredOpinionId: undefined
    });

    expect(prospective.known).toBe(false);
    expect(prospective.tasks).toEqual([]);
    expect(prospective.nextStep).toBeUndefined();
  });
});

describe('contestantContext — the user-level accessors derived from page data', () => {
  const USER: BasicUserData = {
    id: 'user-1',
    email: 'user@example.test',
    username: 'user@example.test',
    role: 'contestant',
    settings: {},
    termsOfUseAccepted: '2026-10-06T00:54:12.277826+00:00',
    passwordSet: true,
    address: { state: 'proved' },
    ownOrganizationId: null,
    ownOrganizationUnnamed: false
  };
  /** One id shared by an entity of each type, as the independent primary keys of the entity tables allow. */
  const SHARED_ID = '3f2b8c1e-9a4d-4e6f-8b7a-0c1d2e3f4a5b';
  const CANDIDATE: UserEntity = { type: 'candidate', id: SHARED_ID, firstName: 'A', lastName: 'B', confirmed: true };
  const ORGANIZATION: UserEntity = { type: 'organization', id: SHARED_ID, name: 'Org', confirmed: true };
  const OTHER_CANDIDATE: UserEntity = {
    type: 'candidate',
    id: 'other-id',
    firstName: 'C',
    lastName: 'D',
    confirmed: true
  };

  type Seen = {
    user: BasicUserData | undefined;
    entities: ReadonlyArray<UserEntity>;
    selectedEntity: UserEntity | undefined;
    homeRoute: string;
    isAuthenticated: boolean;
  };

  let cleanup: (() => void) | undefined;

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    resetWorld();
  });

  /**
   * Construct the real provider over `page` and record what a consumer reading `ctx.X` inside an effect sees, once at the start and again after every change that reaches it.
   * @param page - The page the context derives from. Pass a `$state` object to change it afterwards.
   * @returns Every reading the consumer made, the latest last.
   */
  async function observe(page: FakePage): Promise<Array<Seen>> {
    pageBox.page = page;
    const { ContestantContextProvider } = await import('./contestantContext.svelte');
    const seen: Array<Seen> = [];
    cleanup = $effect.root(() => {
      const provider = new ContestantContextProvider();
      $effect(() => {
        seen.push({
          user: provider.user,
          entities: provider.entities,
          selectedEntity: provider.selectedEntity,
          homeRoute: provider.homeRoute,
          isAuthenticated: provider.isAuthenticated
        });
      });
    });
    flushSync();
    return seen;
  }

  it('are empty when the page data holds no user and no list, as on a page outside the protected tree', async () => {
    const seen = await observe({ data: {}, params: { entityType: 'candidate', entityId: SHARED_ID } });

    expect(seen).toHaveLength(1);
    expect(seen[0].user).toBeUndefined();
    expect(seen[0].entities).toEqual([]);
    expect(seen[0].selectedEntity).toBeUndefined();
  });

  it('are empty for a gated load, which carries the user and no list', async () => {
    const seen = await observe({ data: { gate: 'termsOfUse', user: USER }, params: {} });

    expect(seen[0].user).toEqual(USER);
    expect(seen[0].entities).toEqual([]);
    expect(seen[0].selectedEntity).toBeUndefined();
  });

  it('reflect the page data, and follow it when a navigation replaces it', async () => {
    const page = $state<FakePage>({ data: {}, params: {} });
    const seen = await observe(page);

    page.data = { user: USER, entities: [CANDIDATE, ORGANIZATION] };
    flushSync();

    expect(seen.at(-1)?.user).toEqual(USER);
    expect(seen.at(-1)?.entities).toEqual([CANDIDATE, ORGANIZATION]);

    page.data = {};
    flushSync();

    expect(seen.at(-1)?.user).toBeUndefined();
    expect(seen.at(-1)?.entities).toEqual([]);
    // Two pages without a list answer with the same array, so a consumer is not told of a change that did not happen.
    expect(seen.at(-1)?.entities).toBe(seen[0].entities);
  });

  it.each([
    ['candidate', CANDIDATE],
    ['organization', ORGANIZATION]
  ] as const)(
    'selects the %s when two entities share an id, matching the type and the id together',
    async (entityType, expected) => {
      const seen = await observe({
        data: { user: USER, entities: [OTHER_CANDIDATE, ORGANIZATION, CANDIDATE] },
        params: { entityType, entityId: SHARED_ID }
      });

      expect(seen[0].selectedEntity).toEqual(expected);
    }
  );

  it("names the selected entity as the entity-level read does, and follows that read when it reruns without the list's", async () => {
    const page = $state<FakePage>({
      data: {
        user: USER,
        entities: [CANDIDATE, ORGANIZATION],
        contestantUserData: { entity: { type: 'candidate', id: SHARED_ID, firstName: 'A', lastName: 'B' } }
      },
      params: { entityType: 'candidate', entityId: SHARED_ID }
    });
    const seen = await observe(page);
    expect(seen.at(-1)?.selectedEntity).toEqual(CANDIDATE);

    page.data = {
      ...page.data,
      contestantUserData: { entity: { type: 'candidate', id: SHARED_ID, firstName: 'Renamed', lastName: 'B' } }
    };
    flushSync();
    expect(seen.at(-1)?.selectedEntity).toEqual({ ...CANDIDATE, firstName: 'Renamed' });
    expect(seen.at(-1)?.entities).toEqual([CANDIDATE, ORGANIZATION]);

    page.params = { entityType: 'organization', entityId: SHARED_ID };
    page.data = {
      ...page.data,
      contestantUserData: { entity: { type: 'organization', id: SHARED_ID, name: 'Renamed Org', shortName: 'RO' } }
    };
    flushSync();
    expect(seen.at(-1)?.selectedEntity).toEqual({ ...ORGANIZATION, name: 'Renamed Org', shortName: 'RO' });
  });

  it("keeps the list's names while the entity-level read is of another entity, or there is none", async () => {
    const page = $state<FakePage>({
      data: {
        user: USER,
        entities: [CANDIDATE, ORGANIZATION],
        // The same id under the other type: not the selected entity.
        contestantUserData: { entity: { type: 'organization', id: SHARED_ID, name: 'Other' } }
      },
      params: { entityType: 'candidate', entityId: SHARED_ID }
    });
    const seen = await observe(page);
    expect(seen.at(-1)?.selectedEntity).toEqual(CANDIDATE);

    page.data = { user: USER, entities: [CANDIDATE, ORGANIZATION], entityReadFailed: true };
    flushSync();
    expect(seen.at(-1)?.selectedEntity).toEqual(CANDIDATE);
  });

  it('selects nothing for an id listed under the other type only', async () => {
    const seen = await observe({
      data: { user: USER, entities: [ORGANIZATION, OTHER_CANDIDATE] },
      params: { entityType: 'candidate', entityId: SHARED_ID }
    });

    expect(seen[0].selectedEntity).toBeUndefined();
  });

  it.each([
    ['no entity params', {}],
    ['the type alone', { entityType: 'candidate' }],
    ['the id alone', { entityId: SHARED_ID }],
    ['an entity that is not in the list', { entityType: 'candidate', entityId: 'unlisted-id' }]
  ])('selects nothing with %s', async (_label, params) => {
    const seen = await observe({ data: { user: USER, entities: [CANDIDATE, ORGANIZATION] }, params });

    expect(seen[0].selectedEntity).toBeUndefined();
  });

  it('follows the route params from one entity to the other, and to a page that names none', async () => {
    const page = $state<FakePage>({
      data: { user: USER, entities: [CANDIDATE, ORGANIZATION] },
      params: { entityType: 'candidate', entityId: SHARED_ID }
    });
    const seen = await observe(page);
    expect(seen.at(-1)?.selectedEntity).toEqual(CANDIDATE);

    page.params = { entityType: 'organization', entityId: SHARED_ID };
    flushSync();
    expect(seen.at(-1)?.selectedEntity).toEqual(ORGANIZATION);

    page.params = {};
    flushSync();
    expect(seen.at(-1)?.selectedEntity).toBeUndefined();
  });

  it.each([
    ['a route that names no entity', {}],
    ['a route that carries only the type', { entityType: 'candidate' }],
    ['a route that carries only the id', { entityId: SHARED_ID }]
  ])('leads home to the app root on %s', async (_, params) => {
    const seen = await observe({ data: { user: USER, entities: [CANDIDATE] }, params });
    expect(seen.at(-1)?.homeRoute).toBe('/route/ContestantAppHome');
  });

  it('leads home to the entity home on a route that names an entity, whether or not the list holds it', async () => {
    const listed = await observe({
      data: { user: USER, entities: [CANDIDATE] },
      params: { entityType: 'candidate', entityId: SHARED_ID }
    });
    expect(listed.at(-1)?.homeRoute).toBe('/route/ContestantAppEntityHome');
    cleanup?.();

    const unlisted = await observe({
      data: { user: USER, entities: [] },
      params: { entityType: 'organization', entityId: 'unlisted-id' }
    });
    expect(unlisted.at(-1)?.selectedEntity).toBeUndefined();
    expect(unlisted.at(-1)?.homeRoute).toBe('/route/ContestantAppEntityHome');
  });

  it('follows the route params from the app root into an entity and back out', async () => {
    const page = $state<FakePage>({ data: { user: USER, entities: [CANDIDATE] }, params: {} });
    const seen = await observe(page);
    expect(seen.at(-1)?.homeRoute).toBe('/route/ContestantAppHome');

    page.params = { entityType: 'candidate', entityId: SHARED_ID };
    flushSync();
    expect(seen.at(-1)?.homeRoute).toBe('/route/ContestantAppEntityHome');

    page.params = {};
    flushSync();
    expect(seen.at(-1)?.homeRoute).toBe('/route/ContestantAppHome');
  });

  it('reads isAuthenticated live, so a sign-in and a sign-out reach a consumer while the context stays mounted', async () => {
    const page = $state<FakePage>({ data: {}, params: {} });
    const seen = await observe(page);
    expect(seen.at(-1)?.isAuthenticated).toBe(false);

    page.data = { session: { expires_at: 1893456000 } };
    flushSync();
    expect(seen.at(-1)?.isAuthenticated).toBe(true);

    page.data = { session: null };
    flushSync();
    expect(seen.at(-1)?.isAuthenticated).toBe(false);
  });
});

describe('contestantContext — the calls on the nominations of the entity the route names', () => {
  const ORGANIZATION_ID = '5a0e6c7d-2b1f-4c3a-9d8e-7f6a5b4c3d2e';
  const ORGANIZATION: UserEntity = { type: 'organization', id: ORGANIZATION_ID, name: 'Org', confirmed: true };
  const CONTESTS = [{ electionId: ELECTION.id, constituencyId: CONSTITUENCY.id }];
  const NOMINATIONS = [
    { electionId: ELECTION.id, constituencyId: CONSTITUENCY.id, electionSymbol: '7', parent: { kind: 'none' as const } }
  ];
  /** The nominations the set is computed from, which the context hands the writer as they are. */
  const READ_FROM: Array<EntityNomination> = [
    {
      id: 'nomination-1',
      electionId: ELECTION.id,
      electionName: 'Election',
      constituencyId: CONSTITUENCY.id,
      constituencyName: 'Constituency',
      electionRound: 1,
      electionSymbol: '6',
      confirmed: true,
      confirmedUnder: 0,
      customData: null,
      updatedAt: '2026-10-01T12:00:00+00:00',
      writable: true
    }
  ];

  let cleanup: (() => void) | undefined;

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    writerBox.writer = undefined;
    resetWorld();
  });

  /** A writer whose two nomination methods record what they are called with and answer what a test gives them. */
  function fakeWriter({ saved, options }: { saved?: unknown; options?: unknown } = {}) {
    const writer = {
      setEntityNominations: vi.fn(async () => saved),
      getNominationParentOptions: vi.fn(async () => options)
    };
    writerBox.writer = writer;
    return writer;
  }

  it('setEntityNominations writes the set for the entity the route names and answers what the writer answers', async () => {
    const saved = { type: 'saved', inserted: 1, updated: 0, deleted: 0, unchanged: 0, parentsCreated: 0 };
    const writer = fakeWriter({ saved });
    pageBox.page = {
      data: { entities: [ORGANIZATION] },
      params: { entityType: 'organization', entityId: ORGANIZATION_ID }
    };
    const constructed = await construct();
    cleanup = constructed.cleanup;

    await expect(constructed.provider.setEntityNominations(NOMINATIONS, READ_FROM)).resolves.toBe(saved);

    expect(writer.setEntityNominations).toHaveBeenCalledTimes(1);
    expect(writer.setEntityNominations).toHaveBeenCalledWith({
      target: { type: 'organization', id: ORGANIZATION_ID },
      nominations: NOMINATIONS,
      readFrom: READ_FROM
    });
    expect(writer.getNominationParentOptions).not.toHaveBeenCalled();
  });

  it('getNominationParentOptions asks for the entity the route names, in the locale of the application', async () => {
    const options = [{ entity: { type: 'alliance', id: 'alliance-1', name: 'Alliance' }, nominatedIn: [] }];
    const writer = fakeWriter({ options });
    pageBox.page = {
      data: { entities: [ORGANIZATION] },
      params: { entityType: 'organization', entityId: ORGANIZATION_ID }
    };
    const constructed = await construct();
    cleanup = constructed.cleanup;

    await expect(constructed.provider.getNominationParentOptions(CONTESTS)).resolves.toBe(options);

    expect(writer.getNominationParentOptions).toHaveBeenCalledTimes(1);
    expect(writer.getNominationParentOptions).toHaveBeenCalledWith({
      target: { type: 'organization', id: ORGANIZATION_ID },
      contests: CONTESTS,
      locale: 'en'
    });
    expect(writer.setEntityNominations).not.toHaveBeenCalled();
  });

  it('each reads the selected entity when it is called, so a call follows the route to another entity', async () => {
    const OTHER_ID = '9c8b7a6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';
    const OTHER: UserEntity = { type: 'candidate', id: OTHER_ID, firstName: 'A', lastName: 'B', confirmed: false };
    const writer = fakeWriter();
    const page = $state<FakePage>({
      data: { entities: [ORGANIZATION, OTHER] },
      params: { entityType: 'organization', entityId: ORGANIZATION_ID }
    });
    pageBox.page = page;
    const constructed = await construct();
    cleanup = constructed.cleanup;
    // Taken off the context once, as a page does with a stable function.
    const { getNominationParentOptions, setEntityNominations } = constructed.provider;

    page.params = { entityType: 'candidate', entityId: OTHER_ID };
    flushSync();
    await setEntityNominations(NOMINATIONS, READ_FROM);
    await getNominationParentOptions(CONTESTS);

    expect(writer.setEntityNominations).toHaveBeenCalledWith({
      target: { type: 'candidate', id: OTHER_ID },
      nominations: NOMINATIONS,
      readFrom: READ_FROM
    });
    expect(writer.getNominationParentOptions).toHaveBeenCalledWith({
      target: { type: 'candidate', id: OTHER_ID },
      contests: CONTESTS,
      locale: 'en'
    });
  });

  it('each rejects, and no writer is called, on a route that names no entity the user is listed with', async () => {
    const writer = fakeWriter();
    pageBox.page = {
      data: { entities: [ORGANIZATION] },
      params: { entityType: 'candidate', entityId: ORGANIZATION_ID }
    };
    const constructed = await construct();
    cleanup = constructed.cleanup;

    await expect(constructed.provider.setEntityNominations(NOMINATIONS, READ_FROM)).rejects.toThrow(/names no entity/);
    await expect(constructed.provider.getNominationParentOptions(CONTESTS)).rejects.toThrow(/names no entity/);

    expect(writer.setEntityNominations).not.toHaveBeenCalled();
    expect(writer.getNominationParentOptions).not.toHaveBeenCalled();
  });
});

describe('contestantContext — an administrator acting as the entity', () => {
  const ENTITY: UserEntity = {
    type: 'organization',
    id: ENTITY_ID,
    name: 'Org',
    shortName: 'O',
    confirmed: true
  };
  const LISTED: UserEntity = { type: 'candidate', id: 'listed-id', firstName: 'L', lastName: 'M', confirmed: true };
  const ACT_AS: ActAsState = { entityType: 'organization', entityId: ENTITY_ID, contestantLock: 'locked' };
  /** The entity as the administrator's read of it answers. */
  const READ = {
    type: 'organization',
    id: ENTITY_ID,
    name: 'Org',
    shortName: 'O',
    image: { url: 'https://example.test/logo.png' },
    color: { normal: '#112233' },
    confirmed: true,
    answers: {}
  };
  const CONTESTS = [{ electionId: ELECTION.id, constituencyId: CONSTITUENCY.id }];

  let cleanup: (() => void) | undefined;

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    writerBox.writer = undefined;
    resetWorld();
  });

  /** The page of an entity the administrator acts as, its read in the page data. */
  function actAsPage(overrides: Record<string, unknown> = {}): FakePage {
    return {
      data: {
        user: { id: 'admin-1' },
        entities: [LISTED],
        actAs: ACT_AS,
        contestantUserData: { entity: READ },
        ...overrides
      },
      params: { entityType: 'organization', entityId: ENTITY_ID }
    };
  }

  it('exposes actAs from the page data, and undefined when the page data holds none', async () => {
    pageBox.page = actAsPage();
    const acting = await construct();
    expect(acting.provider.actAs).toEqual(ACT_AS);
    acting.cleanup();

    pageBox.page = { data: { entities: [LISTED] }, params: {} };
    const built = await construct();
    cleanup = built.cleanup;
    expect(built.provider.actAs).toBeUndefined();
  });

  it.each([
    ['locked', { access: { contestantEditing: 'locked' } }],
    ['nominationsLocked', { access: { contestantEditing: 'nominationsLocked' } }],
    ['open', { access: { contestantEditing: 'open' } }]
  ] as const)('reports no lock under %s', async (_label, settings) => {
    world.settings = settings;
    pageBox.page = actAsPage();
    const built = await construct();
    cleanup = built.cleanup;

    expect(built.provider.answersLocked).toBe(false);
    expect(built.provider.nominationsLocked).toBe(false);
  });

  it('lifts the lock for a consumer reading ctx.answersLocked when actAs arrives with a navigation', async () => {
    world.settings = { access: { contestantEditing: 'locked' } };
    const page = $state<FakePage>({
      data: { entities: [] },
      params: { entityType: 'organization', entityId: ENTITY_ID }
    });
    pageBox.page = page;
    const { ContestantContextProvider } = await import('./contestantContext.svelte');
    const seen: Array<boolean> = [];
    cleanup = $effect.root(() => {
      const provider = new ContestantContextProvider();
      $effect(() => {
        seen.push(provider.answersLocked);
      });
    });
    flushSync();
    expect(seen).toEqual([true]);

    page.data = { entities: [], actAs: ACT_AS, contestantUserData: { entity: READ } };
    flushSync();
    expect(seen).toEqual([true, false]);

    page.data = { entities: [] };
    flushSync();
    expect(seen).toEqual([true, false, true]);
  });

  it("selects the entity the administrator's read names, with its names, image, colour and confirmation, and lists it alone", async () => {
    pageBox.page = actAsPage();
    const built = await construct();
    cleanup = built.cleanup;

    expect(built.provider.selectedEntity).toEqual({
      ...ENTITY,
      image: READ.image,
      color: READ.color
    });
    expect(built.provider.entities).toEqual([built.provider.selectedEntity]);
  });

  it('builds a candidate from its first and last name', async () => {
    pageBox.page = {
      data: {
        actAs: { entityType: 'candidate', entityId: ENTITY_ID, contestantLock: 'open' },
        contestantUserData: {
          entity: { type: 'candidate', id: ENTITY_ID, firstName: 'A', lastName: 'B', confirmed: false, answers: {} }
        }
      },
      params: { entityType: 'candidate', entityId: ENTITY_ID }
    };
    const built = await construct();
    cleanup = built.cleanup;

    expect(built.provider.selectedEntity).toEqual({
      type: 'candidate',
      id: ENTITY_ID,
      firstName: 'A',
      lastName: 'B',
      confirmed: false
    });
  });

  it.each([
    ['no entity-level read', { contestantUserData: undefined }],
    ['a read of another id', { contestantUserData: { entity: { ...READ, id: 'other-id' } } }],
    ['a read of another type', { contestantUserData: { entity: { ...READ, type: 'candidate' } } }]
  ])('selects nothing and lists nothing with %s', async (_label, overrides) => {
    pageBox.page = actAsPage(overrides);
    const built = await construct();
    cleanup = built.cleanup;

    expect(built.provider.selectedEntity).toBeUndefined();
    expect(built.provider.entities).toEqual([]);
  });

  it('getNominationParentOptions asks for the options of the entity acted as', async () => {
    const writer = { getNominationParentOptions: vi.fn(async () => []) };
    writerBox.writer = writer;
    pageBox.page = actAsPage();
    const built = await construct();
    cleanup = built.cleanup;

    await built.provider.getNominationParentOptions(CONTESTS);

    expect(writer.getNominationParentOptions).toHaveBeenCalledWith({
      target: { type: 'organization', id: ENTITY_ID },
      contests: CONTESTS,
      locale: 'en'
    });
  });

  it('getNotices reads the notices of the entity acted as, and dismissNotice dismisses nothing', async () => {
    const writer = {
      getNotices: vi.fn(async () => ({ pending: null, notices: [] })),
      dismissNotice: vi.fn(async () => ({ type: 'success' }))
    };
    writerBox.writer = writer;
    pageBox.page = actAsPage();
    const built = await construct();
    cleanup = built.cleanup;

    await built.provider.getNotices();
    await expect(built.provider.dismissNotice('notice-1')).resolves.toEqual({ type: 'failure' });

    expect(writer.getNotices).toHaveBeenCalledWith({ type: 'organization', id: ENTITY_ID });
    expect(writer.dismissNotice).not.toHaveBeenCalled();
  });
});

describe('contestantContext — the name request and the notices of the entity the route names', () => {
  const ORGANIZATION_ID = '5a0e6c7d-2b1f-4c3a-9d8e-7f6a5b4c3d2e';
  const ORGANIZATION: UserEntity = { type: 'organization', id: ORGANIZATION_ID, name: 'Org', confirmed: true };
  const NOTICES = { pending: null, notices: [] };
  const NAMES = { name: { en: 'Renamed' } };

  let cleanup: (() => void) | undefined;

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    writerBox.writer = undefined;
    resetWorld();
  });

  /** A writer whose three calls record what they are called with. */
  function fakeWriter() {
    const writer = {
      requestNameChange: vi.fn(async () => ({ type: 'success', id: 'request-1', version: 'v1' })),
      getNotices: vi.fn(async () => NOTICES),
      dismissNotice: vi.fn(async () => ({ type: 'success' }))
    };
    writerBox.writer = writer;
    return writer;
  }

  it('each calls the writer for the entity the route names', async () => {
    const writer = fakeWriter();
    pageBox.page = {
      data: { entities: [ORGANIZATION] },
      params: { entityType: 'organization', entityId: ORGANIZATION_ID }
    };
    const constructed = await construct();
    cleanup = constructed.cleanup;

    await expect(constructed.provider.getNotices()).resolves.toBe(NOTICES);
    await expect(constructed.provider.dismissNotice('notice-1')).resolves.toEqual({ type: 'success' });
    await expect(constructed.provider.requestNameChange(NAMES)).resolves.toEqual({
      type: 'success',
      id: 'request-1',
      version: 'v1'
    });

    expect(writer.getNotices).toHaveBeenCalledWith({ type: 'organization', id: ORGANIZATION_ID });
    expect(writer.dismissNotice).toHaveBeenCalledWith('notice-1');
    expect(writer.requestNameChange).toHaveBeenCalledWith({ type: 'organization', id: ORGANIZATION_ID, names: NAMES });
  });

  it('getNotices reads the selected entity synchronously, so an effect that calls it reads again on a navigation', async () => {
    const OTHER_ID = '9c8b7a6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';
    const OTHER: UserEntity = { type: 'candidate', id: OTHER_ID, firstName: 'A', lastName: 'B', confirmed: false };
    const writer = fakeWriter();
    const page = $state<FakePage>({
      data: { entities: [ORGANIZATION, OTHER] },
      params: { entityType: 'organization', entityId: ORGANIZATION_ID }
    });
    pageBox.page = page;
    const { ContestantContextProvider } = await import('./contestantContext.svelte');
    cleanup = $effect.root(() => {
      const provider = new ContestantContextProvider();
      $effect(() => {
        provider.getNotices();
      });
    });
    flushSync();

    page.params = { entityType: 'candidate', entityId: OTHER_ID };
    flushSync();

    expect(writer.getNotices.mock.calls).toEqual([
      [{ type: 'organization', id: ORGANIZATION_ID }],
      [{ type: 'candidate', id: OTHER_ID }]
    ]);
  });

  it('getNotices answers nothing and requestNameChange rejects on a route that names no entity the user is listed with', async () => {
    const writer = fakeWriter();
    pageBox.page = {
      data: { entities: [ORGANIZATION] },
      params: { entityType: 'candidate', entityId: ORGANIZATION_ID }
    };
    const constructed = await construct();
    cleanup = constructed.cleanup;

    await expect(constructed.provider.getNotices()).resolves.toBeUndefined();
    await expect(constructed.provider.requestNameChange(NAMES)).rejects.toThrow(/names no entity/);

    expect(writer.getNotices).not.toHaveBeenCalled();
    expect(writer.requestNameChange).not.toHaveBeenCalled();
  });
});

describe('contestantContext — the entry flow', () => {
  /** The moment the fake clock starts at. */
  const START = Date.UTC(2030, 0, 1, 12, 0, 0);
  const WAIT_MS = RESEND_WAIT_SECONDS * 1000;
  const ADDRESS = 'entry-flow-case@example.org';
  const CODE = 'ENTRY-FLOW-CODE';

  let cleanups: Array<() => void> = [];

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(START);
  });

  afterEach(() => {
    for (const cleanup of cleanups) cleanup();
    cleanups = [];
    writerBox.writer = undefined;
    resetWorld();
    vi.useRealTimers();
  });

  /** A writer whose calls record what they are given. Each link request answers what `answer` returns, a fulfilled success unless a test says otherwise. */
  function fakeWriter(answer: () => Promise<unknown> = async () => ({ type: 'success' })) {
    const writer = {
      checkInvitationCode: vi.fn(async () => 'valid'),
      requestSignInLink: vi.fn((_opts: unknown) => answer()),
      requestPasswordRecovery: vi.fn((_opts: unknown) => answer()),
      logout: vi.fn(async () => undefined)
    };
    writerBox.writer = writer;
    return writer;
  }

  /** Construct a provider that is torn down with the test. */
  async function provide(): Promise<ContestantContextProvider> {
    const constructed = await construct();
    cleanups.push(constructed.cleanup);
    return constructed.provider;
  }

  /** Every string the page could have kept the flow in, outside the context's memory. */
  function everythingOutsideMemory(): string {
    const stored = [localStorage, sessionStorage].flatMap((storage) =>
      Array.from({ length: storage.length }, (_, index) => {
        const key = storage.key(index) ?? '';
        return `${key}=${storage.getItem(key)}`;
      })
    );
    return [...stored, document.cookie, window.location.href, JSON.stringify(window.history.state)].join('\n');
  }

  describe('the state', () => {
    it('is `undefined` on a new context', async () => {
      fakeWriter();
      const provider = await provide();

      expect(provider.entryFlow).toBeUndefined();
    });

    it('is held by one instance alone: a second context holds none of it', async () => {
      fakeWriter();
      const first = await provide();
      const second = await provide();

      await enterCode(first, CODE, 'valid');
      await first.sendEntryLink({ origin: 'registerEmail', email: ADDRESS, code: CODE });

      expect(first.entryFlow?.code).toEqual({ code: CODE, status: 'valid' });
      expect(first.entryFlow?.request?.email).toBe(ADDRESS);
      expect(second.entryFlow).toBeUndefined();
    });

    it('is in no web storage, cookie, URL or history state', async () => {
      fakeWriter();
      const provider = await provide();
      const before = everythingOutsideMemory();

      await enterCode(provider, CODE, 'used');
      await provider.sendEntryLink({ origin: 'registerEmail', email: ADDRESS, code: CODE });

      const after = everythingOutsideMemory();
      expect(provider.entryFlow?.request?.code).toBe(CODE);
      expect(after).toBe(before);
      expect(after).not.toContain(CODE);
      expect(after).not.toContain(ADDRESS);
    });

    it('reaches an effect that reads it off the context', async () => {
      fakeWriter();
      const provider = await provide();
      const seen = new Array<string | undefined>();
      cleanups.push(
        $effect.root(() => {
          $effect(() => {
            seen.push(provider.entryFlow?.code?.status);
          });
        })
      );
      flushSync();

      await enterCode(provider, CODE, 'used');
      flushSync();
      provider.clearEntryFlow();
      flushSync();

      expect(seen).toEqual([undefined, 'used', undefined]);
    });
  });

  describe('a checked code', () => {
    it('holds the code with its status', async () => {
      fakeWriter();
      const provider = await provide();

      await enterCode(provider, CODE, 'valid');

      expect(provider.entryFlow).toStrictEqual({ code: { code: CODE, status: 'valid' } });
    });

    it('removes a held request', async () => {
      fakeWriter();
      const provider = await provide();
      await provider.sendEntryLink({ origin: 'signIn', email: ADDRESS });
      expect(provider.entryFlow?.request).toBeDefined();

      await enterCode(provider, CODE, 'used');

      expect(provider.entryFlow).toStrictEqual({ code: { code: CODE, status: 'used' } });
    });
  });

  describe('the code check the flow makes', () => {
    it('forwards it to the writer with what it was given and answers what the writer answers', async () => {
      const writer = fakeWriter();
      const provider = await provide();
      // Taken off the context once, as a page does with a stable function.
      const { checkInvitationCode } = provider;

      await expect(checkInvitationCode({ code: CODE })).resolves.toBe('valid');

      expect(writer.checkInvitationCode.mock.calls).toEqual([[{ code: CODE }]]);
    });

    it('leaves the flow as it was for an unknown code', async () => {
      fakeWriter().checkInvitationCode.mockResolvedValue('unknown');
      const provider = await provide();

      await expect(provider.checkInvitationCode({ code: CODE })).resolves.toBe('unknown');

      expect(provider.entryFlow).toBeUndefined();
    });
  });

  describe('sendEntryLink — which request is made', () => {
    it('asks for a sign-in link with the address and the context’s locale, and no code, from the sign-in form', async () => {
      const writer = fakeWriter();
      const provider = await provide();

      await provider.sendEntryLink({ origin: 'signIn', email: ADDRESS });

      expect(writer.requestSignInLink).toHaveBeenCalledTimes(1);
      expect(writer.requestSignInLink.mock.calls[0][0]).toStrictEqual({
        email: ADDRESS,
        code: undefined,
        locale: 'en',
        botCheckToken: 'token'
      });
      expect(writer.requestPasswordRecovery).not.toHaveBeenCalled();
    });

    it('passes the address and the code from the screen that takes the address for a valid code', async () => {
      const writer = fakeWriter();
      const provider = await provide();

      await provider.sendEntryLink({ origin: 'registerEmail', email: ADDRESS, code: CODE });

      expect(writer.requestSignInLink).toHaveBeenCalledTimes(1);
      expect(writer.requestSignInLink.mock.calls[0][0]).toStrictEqual({
        email: ADDRESS,
        code: CODE,
        locale: 'en',
        botCheckToken: 'token'
      });
    });

    it('passes the code and no address from the screen that signs in the holder of a used code', async () => {
      const writer = fakeWriter();
      const provider = await provide();

      await provider.sendEntryLink({ origin: 'registerSignIn', code: CODE });

      expect(writer.requestSignInLink).toHaveBeenCalledTimes(1);
      expect(writer.requestSignInLink.mock.calls[0][0]).toStrictEqual({
        code: CODE,
        locale: 'en',
        botCheckToken: 'token'
      });
    });

    it('asks for a password-recovery link, and for no sign-in link, from the forgot-password page', async () => {
      const writer = fakeWriter();
      const provider = await provide();

      await provider.sendEntryLink({ origin: 'forgotPassword', email: ADDRESS });

      expect(writer.requestPasswordRecovery).toHaveBeenCalledTimes(1);
      expect(writer.requestPasswordRecovery.mock.calls[0][0]).toStrictEqual({
        email: ADDRESS,
        locale: 'en',
        botCheckToken: 'token'
      });
      expect(writer.requestSignInLink).not.toHaveBeenCalled();
    });

    it('acts on its context when it was taken off it', async () => {
      const writer = fakeWriter();
      const provider = await provide();
      const { sendEntryLink } = provider;

      await sendEntryLink({ origin: 'register', email: ADDRESS });

      expect(writer.requestSignInLink).toHaveBeenCalledTimes(1);
      expect(provider.entryFlow?.request?.origin).toBe('register');
    });
  });

  describe('resendEntryLink', () => {
    it('repeats the held sign-in request through the same writer call and records a new settlement time', async () => {
      const writer = fakeWriter();
      const provider = await provide();
      await enterCode(provider, CODE, 'valid');
      await provider.sendEntryLink({ origin: 'registerEmail', email: ADDRESS, code: CODE });

      vi.setSystemTime(START + WAIT_MS + 2_000);
      await expect(provider.resendEntryLink()).resolves.toBeUndefined();

      expect(writer.requestSignInLink).toHaveBeenCalledTimes(2);
      expect(writer.requestSignInLink.mock.calls[1][0]).toStrictEqual(writer.requestSignInLink.mock.calls[0][0]);
      expect(writer.requestPasswordRecovery).not.toHaveBeenCalled();
      expect(provider.entryFlow).toStrictEqual({
        code: { code: CODE, status: 'valid' },
        request: {
          origin: 'registerEmail',
          email: ADDRESS,
          code: CODE,
          wording: 'signIn',
          settledAt: START + WAIT_MS + 2_000,
          askedAgain: false
        }
      });
    });
  });

  describe('the end of the flow', () => {
    it('`clearEntryFlow()` forgets the code and the request', async () => {
      fakeWriter();
      const provider = await provide();
      await enterCode(provider, CODE, 'valid');
      await provider.sendEntryLink({ origin: 'registerEmail', email: ADDRESS, code: CODE });
      expect(provider.entryFlow).toBeDefined();

      provider.clearEntryFlow();

      expect(provider.entryFlow).toBeUndefined();
    });

    it('a logout forgets the code and the request', async () => {
      const writer = fakeWriter();
      const provider = await provide();
      await enterCode(provider, CODE, 'used');
      await provider.sendEntryLink({ origin: 'registerSignIn', code: CODE });
      expect(provider.entryFlow).toBeDefined();

      await provider.logout();

      expect(writer.logout).toHaveBeenCalledTimes(1);
      expect(provider.entryFlow).toBeUndefined();
    });
  });
});

describe('contestantContext — logout', () => {
  const LOGIN_ROUTE = '/route/ContestantAppLogin';
  const CODE = 'LOGOUT-CASE-CODE';

  let cleanup: (() => void) | undefined;
  let removeGuard: (() => void) | undefined;

  afterEach(() => {
    removeGuard?.();
    removeGuard = undefined;
    cleanup?.();
    cleanup = undefined;
    writerBox.writer = undefined;
    resetWorld();
    fullLoadBox.leave.mockReset();
    vi.unstubAllGlobals();
  });

  /**
   * Construct a provider whose collaborators write to one list, so that a case reads their order and whether the guards stood down at each.
   * @returns The provider, the list and the writer's `logout`.
   */
  async function provide() {
    const order: Array<string> = [];
    const stoodDown: Array<boolean> = [];
    const logout = vi.fn(async () => {
      order.push('sign-out');
      stoodDown.push(isLeavingUnasked());
    });
    writerBox.writer = { logout };
    const goto = navigationBox.goto.getMockImplementation();
    navigationBox.goto.mockImplementation(async (...args: Array<unknown>) => {
      order.push('goto');
      stoodDown.push(isLeavingUnasked());
      await goto?.(...args);
    });
    storeBox.reset = vi.fn(() => {
      order.push('reset');
      stoodDown.push(isLeavingUnasked());
    });
    const built = await construct();
    cleanup = built.cleanup;
    return { provider: built.provider, order, stoodDown, logout };
  }

  /** Register a guard that holds something unsaved, whose answers write to the list. */
  function guardHolding(order: Array<string>, stoodDown: Array<boolean>) {
    const keep = vi.fn();
    const discard = vi.fn(() => {
      order.push('discard');
      stoodDown.push(isLeavingUnasked());
    });
    removeGuard = registerNavigationGuard({ isActive: () => true, keep, discard });
    return { keep, discard };
  }

  it('with an active guard it signs out, discards, navigates to the login route and resets, asking nothing, with the guards stood down during the navigation alone', async () => {
    const confirm = vi.spyOn(window, 'confirm');
    const { provider, order, stoodDown } = await provide();
    await enterCode(provider, CODE, 'valid');
    const { keep, discard } = guardHolding(order, stoodDown);

    await provider.logout();

    expect(order).toEqual(['sign-out', 'discard', 'goto', 'reset']);
    expect(discard).toHaveBeenCalledTimes(1);
    expect(keep).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
    expect(navigationBox.goto).toHaveBeenCalledWith(LOGIN_ROUTE, { refreshAll: true });
    expect(stoodDown).toEqual([false, false, true, false]);
    expect(isLeavingUnasked()).toBe(false);
    expect(provider.entryFlow).toBeUndefined();
    confirm.mockRestore();
  });

  it('with no active guard the order is the same without the discard', async () => {
    const { provider, order } = await provide();
    const keep = vi.fn();
    const discard = vi.fn();
    removeGuard = registerNavigationGuard({ isActive: () => false, keep, discard });

    await provider.logout();

    expect(discard).not.toHaveBeenCalled();
    expect(keep).not.toHaveBeenCalled();
    expect(order).toEqual(['sign-out', 'goto', 'reset']);
    expect(navigationBox.goto).toHaveBeenCalledWith(LOGIN_ROUTE, { refreshAll: true });
  });

  /** Let settled promises' reactions run. */
  async function settle(): Promise<void> {
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
  }

  /**
   * Make the full load write to the list and stay pending until the case lets it end.
   * @returns The function that ends it.
   */
  function holdFullLoad(order: Array<string>, stoodDown: Array<boolean>): () => void {
    let end!: () => void;
    const pending = new Promise<void>((resolve) => {
      end = resolve;
    });
    fullLoadBox.leave.mockReset();
    fullLoadBox.leave.mockImplementation((_address: string) => {
      order.push('full load');
      stoodDown.push(isLeavingUnasked());
      return pending;
    });
    return end;
  }

  /**
   * Watch a logout that may never settle.
   * @returns What the case reads of it.
   */
  function watch(run: Promise<void>): { settled: boolean; rejection: unknown; run: Promise<void> } {
    const watched = { settled: false, rejection: undefined as unknown, run };
    run.then(
      () => {
        watched.settled = true;
      },
      (e) => {
        watched.settled = true;
        watched.rejection = e;
      }
    );
    return watched;
  }

  it('a navigation that leaves the page where it was is followed by the reset and then a full load of the login route, once each, and the promise stays pending', async () => {
    const { provider, order, stoodDown } = await provide();
    guardHolding(order, stoodDown);
    navigationBox.goto.mockImplementation(async () => {
      order.push('goto');
    });
    const end = holdFullLoad(order, stoodDown);

    const watched = watch(provider.logout());
    await settle();

    expect(order).toEqual(['sign-out', 'discard', 'goto', 'reset', 'full load']);
    expect(fullLoadBox.leave).toHaveBeenCalledTimes(1);
    expect(fullLoadBox.leave).toHaveBeenCalledWith(LOGIN_ROUTE);
    expect(storeBox.reset).toHaveBeenCalledTimes(1);
    expect(stoodDown.at(-1)).toBe(true);
    expect(watched.settled).toBe(false);

    end();
    await watched.run;
    expect(isLeavingUnasked()).toBe(false);
  });

  it('a navigation that moved the page is followed by no full load, and then the reset', async () => {
    const { provider, order, stoodDown } = await provide();
    const end = holdFullLoad(order, stoodDown);

    await provider.logout();

    expect(fullLoadBox.leave).not.toHaveBeenCalled();
    expect(order).toEqual(['sign-out', 'goto', 'reset']);
    end();
  });

  it.each([
    ['the page where it was', false],
    ['an address that changed', true]
  ])(
    'a navigation that rejects, with %s, is logged and followed by the reset and the full load',
    async (_label, moved) => {
      const logError = vi.spyOn(appLog, 'error').mockImplementation(() => undefined);
      const { provider, order, stoodDown } = await provide();
      guardHolding(order, stoodDown);
      navigationBox.goto.mockImplementation(async (address: string) => {
        order.push('goto');
        if (moved) pageBox.page.url = new URL(address, PAGE_ADDRESS);
        throw new Error('the navigation failed');
      });
      const end = holdFullLoad(order, stoodDown);

      const watched = watch(provider.logout());
      await settle();

      expect(order).toEqual(['sign-out', 'discard', 'goto', 'reset', 'full load']);
      expect(fullLoadBox.leave).toHaveBeenCalledWith(LOGIN_ROUTE);
      expect(logError).toHaveBeenCalledTimes(1);
      expect(watched.rejection).toBeUndefined();
      expect(watched.settled).toBe(false);

      end();
      await watched.run;
      logError.mockRestore();
    }
  );

  it('two overlapping calls make one sign-out, one navigation and one reset with no full load, and a later call signs out again', async () => {
    const { provider, order, stoodDown, logout } = await provide();
    const end = holdFullLoad(order, stoodDown);

    await Promise.all([provider.logout(), provider.logout()]);

    expect(logout).toHaveBeenCalledTimes(1);
    expect(navigationBox.goto).toHaveBeenCalledTimes(1);
    expect(storeBox.reset).toHaveBeenCalledTimes(1);
    expect(fullLoadBox.leave).not.toHaveBeenCalled();

    pageBox.page.url = new URL(PAGE_ADDRESS);
    await provider.logout();
    expect(logout).toHaveBeenCalledTimes(2);
    end();
  });

  describe('the reason it carries to the login page', () => {
    const AUTOMATIC_LOGIN_ROUTE = `${LOGIN_ROUTE}?errorMessage=loggedOutAutomatically`;

    it('with `loggedOutAutomatically` it leaves to the login route with `errorMessage=loggedOutAutomatically`', async () => {
      const { provider } = await provide();

      await provider.logout({ reason: 'loggedOutAutomatically' });

      expect(navigationBox.goto).toHaveBeenCalledTimes(1);
      expect(navigationBox.goto).toHaveBeenCalledWith(AUTOMATIC_LOGIN_ROUTE, { refreshAll: true });
    });

    it('with no reason it leaves to the login route with none', async () => {
      const { provider } = await provide();

      await provider.logout();

      expect(navigationBox.goto).toHaveBeenCalledTimes(1);
      expect(navigationBox.goto).toHaveBeenCalledWith(LOGIN_ROUTE, { refreshAll: true });
    });

    it('a navigation that leaves the page where it was is followed by a full load of the login route with the reason', async () => {
      const { provider, order, stoodDown } = await provide();
      navigationBox.goto.mockImplementation(async () => undefined);
      const end = holdFullLoad(order, stoodDown);

      const watched = watch(provider.logout({ reason: 'loggedOutAutomatically' }));
      await settle();

      expect(fullLoadBox.leave).toHaveBeenCalledTimes(1);
      expect(fullLoadBox.leave).toHaveBeenCalledWith(AUTOMATIC_LOGIN_ROUTE);

      end();
      await watched.run;
    });

    it.each([
      [
        'the first with `loggedOutAutomatically` and the second with none',
        'loggedOutAutomatically',
        undefined,
        AUTOMATIC_LOGIN_ROUTE
      ],
      [
        'the first with none and the second with `loggedOutAutomatically`',
        undefined,
        'loggedOutAutomatically',
        LOGIN_ROUTE
      ]
    ] as const)(
      "two overlapping calls, %s, are one logout that leaves with the first call's reason",
      async (_label, first, second, expected) => {
        const { provider, logout } = await provide();

        await Promise.all([
          provider.logout(first ? { reason: first } : undefined),
          provider.logout(second ? { reason: second } : undefined)
        ]);

        expect(logout).toHaveBeenCalledTimes(1);
        expect(navigationBox.goto).toHaveBeenCalledTimes(1);
        expect(navigationBox.goto).toHaveBeenCalledWith(expected, { refreshAll: true });
      }
    );
  });

  describe('a sign-out that fails', () => {
    const FAILURE = new Error('the sign-out failed');

    /** Make the writer's next sign-out fail, writing to the list as a working one does. */
    function failNextSignOut(logout: Mock<() => Promise<void>>, order: Array<string>, stoodDown: Array<boolean>): void {
      logout.mockImplementationOnce(async () => {
        order.push('sign-out');
        stoodDown.push(isLeavingUnasked());
        throw FAILURE;
      });
    }

    it('rejects, and nothing is discarded, reset or navigated, with the entry flow kept, the failure held and the guards never stood down', async () => {
      const { provider, order, stoodDown, logout } = await provide();
      await enterCode(provider, CODE, 'valid');
      const { keep, discard } = guardHolding(order, stoodDown);
      failNextSignOut(logout, order, stoodDown);

      await expect(provider.logout()).rejects.toThrow();

      expect(order).toEqual(['sign-out']);
      expect(stoodDown).toEqual([false]);
      expect(discard).not.toHaveBeenCalled();
      expect(keep).not.toHaveBeenCalled();
      expect(navigationBox.goto).not.toHaveBeenCalled();
      expect(fullLoadBox.leave).not.toHaveBeenCalled();
      expect(storeBox.reset).not.toHaveBeenCalled();
      expect(provider.entryFlow?.code?.code).toBe(CODE);
      expect(provider.logoutFailed).toBe(true);
      expect(isLeavingUnasked()).toBe(false);
    });

    it('the next call clears the failure when it starts, and on its success everything runs', async () => {
      const { provider, order, stoodDown, logout } = await provide();
      const { discard } = guardHolding(order, stoodDown);
      failNextSignOut(logout, order, stoodDown);
      await expect(provider.logout()).rejects.toThrow();
      expect(provider.logoutFailed).toBe(true);

      let endSignOut!: () => void;
      const signingOut = new Promise<void>((resolve) => {
        endSignOut = resolve;
      });
      logout.mockImplementationOnce(async () => {
        order.push('sign-out');
        stoodDown.push(isLeavingUnasked());
        await signingOut;
      });
      const again = provider.logout();
      await settle();
      expect(provider.logoutFailed).toBe(false);

      endSignOut();
      await again;

      expect(provider.logoutFailed).toBe(false);
      expect(order).toEqual(['sign-out', 'sign-out', 'discard', 'goto', 'reset']);
      expect(discard).toHaveBeenCalledTimes(1);
      expect(navigationBox.goto).toHaveBeenCalledWith(LOGIN_ROUTE, { refreshAll: true });
    });

    it('two overlapping calls share the one failure', async () => {
      const { provider, order, stoodDown, logout } = await provide();
      failNextSignOut(logout, order, stoodDown);

      const results = await Promise.allSettled([provider.logout(), provider.logout()]);

      expect(results.map((result) => result.status)).toEqual(['rejected', 'rejected']);
      expect(logout).toHaveBeenCalledTimes(1);
    });

    it('clearLogoutFailure clears it', async () => {
      const { provider, order, stoodDown, logout } = await provide();
      failNextSignOut(logout, order, stoodDown);
      await expect(provider.logout()).rejects.toThrow();
      expect(provider.logoutFailed).toBe(true);

      provider.clearLogoutFailure();

      expect(provider.logoutFailed).toBe(false);
    });
  });

  it("a page's discard that throws is logged, and the browser still leaves", async () => {
    const logError = vi.spyOn(appLog, 'error').mockImplementation(() => undefined);
    const { provider, order } = await provide();
    removeGuard = registerNavigationGuard({
      isActive: () => true,
      keep: () => undefined,
      discard: () => {
        throw new Error('the page failed to discard');
      }
    });

    const watched = watch(provider.logout());
    await settle();

    expect(watched.rejection).toBeUndefined();
    expect(logError).toHaveBeenCalledTimes(1);
    expect(order).toEqual(['sign-out', 'goto', 'reset']);
    logError.mockRestore();
  });
});

describe('contestantContext — a sign-out made in this tab', () => {
  let cleanup: (() => void) | undefined;

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    writerBox.writer = undefined;
    mountBox.callbacks.length = 0;
    resetWorld();
    fullLoadBox.leave.mockReset();
  });

  /**
   * Construct a provider and run what it registered for its mount, over a writer whose sign-out announces itself to the subscriber as one made here. It announces after an answer has been awaited, as the writer's does, which signs the client out after the logout endpoint has answered.
   * @returns The provider, the subscriber's handler and the store's reset.
   */
  async function subscribed() {
    let announce: ((origin: SignOutOrigin) => void) | undefined;
    const reset = vi.fn();
    storeBox.reset = reset;
    writerBox.writer = {
      logout: vi.fn(async () => {
        await Promise.resolve();
        announce?.('here');
      }),
      onSignOut: vi.fn((handler: (origin: SignOutOrigin) => void) => {
        announce = handler;
        return () => undefined;
      })
    };
    const built = await construct();
    cleanup = built.cleanup;
    for (const callback of mountBox.callbacks.splice(0)) callback();
    if (!announce) throw new Error('The context subscribed to no sign-out');
    return { provider: built.provider, announce, reset };
  }

  it('resets the user data, and with it the drafts, when the sign-out is no logout of its own', async () => {
    const { announce, reset } = await subscribed();

    announce('here');

    expect(reset).toHaveBeenCalledTimes(1);
  });

  it('leaves the reset to its own logout while that runs', async () => {
    const { provider, reset } = await subscribed();

    await provider.logout();

    expect(reset).toHaveBeenCalledTimes(1);
  });
});

describe('contestantContext — a sign-out made in another tab', () => {
  let cleanup: (() => void) | undefined;

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    writerBox.writer = undefined;
    mountBox.callbacks.length = 0;
    resetWorld();
    fullLoadBox.leave.mockReset();
    announcementBox.heard = false;
    announcementBox.listen.mockClear();
  });

  /**
   * Construct a provider on a page that reads as signed in, and run what it registered for its mount.
   * @returns The subscriber's handler and the store's reset.
   */
  async function subscribedSignedIn() {
    let announce: ((origin: SignOutOrigin) => void) | undefined;
    const reset = vi.fn();
    storeBox.reset = reset;
    pageBox.page.data = { session: { expires_at: 1893456000 } };
    writerBox.writer = {
      logout: vi.fn(async () => undefined),
      onSignOut: vi.fn((handler: (origin: SignOutOrigin) => void) => {
        announce = handler;
        return () => undefined;
      })
    };
    const built = await construct();
    cleanup = built.cleanup;
    for (const callback of mountBox.callbacks.splice(0)) callback();
    if (!announce) throw new Error('The context subscribed to no sign-out');
    return { announce, reset };
  }

  it('listens for the announcements of the other tabs once, when it is mounted', async () => {
    await subscribedSignedIn();

    expect(announcementBox.listen).toHaveBeenCalledTimes(1);
  });

  it('registers one navigation callback, which drops a link clicked before the move to the login page and leaves any other navigation alone', async () => {
    const { announce } = await subscribedSignedIn();
    const click = new MouseEvent('click');
    window.dispatchEvent(click);
    announce('elsewhere');
    await vi.waitFor(() => expect(navigationBox.goto).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(isLeavingUnasked()).toBe(false));

    const cancel = vi.fn();
    expect(navigationBox.beforeNavigate).toHaveBeenCalledTimes(1);
    const [callback] = navigationBox.beforeNavigate.mock.calls[0];
    callback({ type: 'link', event: new MouseEvent('click'), cancel });
    expect(cancel).not.toHaveBeenCalled();
    callback({ type: 'link', event: click, cancel });
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('after another tab announced its Log out, leaves to the login route with errorMessage=loggedOutElsewhere', async () => {
    const { announce, reset } = await subscribedSignedIn();
    announcementBox.heard = true;

    announce('elsewhere');

    await vi.waitFor(() => expect(navigationBox.goto).toHaveBeenCalledTimes(1));
    expect(navigationBox.goto).toHaveBeenCalledWith('/route/ContestantAppLogin?errorMessage=loggedOutElsewhere', {
      refreshAll: true
    });
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it('with no announcement heard, leaves to the login route with no errorMessage', async () => {
    const { announce, reset } = await subscribedSignedIn();
    announcementBox.heard = false;

    announce('elsewhere');

    await vi.waitFor(() => expect(navigationBox.goto).toHaveBeenCalledTimes(1));
    expect(navigationBox.goto).toHaveBeenCalledWith('/route/ContestantAppLogin', { refreshAll: true });
    expect(reset).toHaveBeenCalledTimes(1);
  });
});

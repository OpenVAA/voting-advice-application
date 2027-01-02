import { describe, expect, it } from 'vitest';
import { taskStateOf } from '#contestant/tasks/index.ts';
import { availability, explain, resolve, suggest } from './controller';
import { ENTITY_VIEWS, ENTRY_VIEWS, OPEN_VIEWS, USER_VIEWS } from './views';
import type { TaskState, TaskStateInput } from '#contestant/tasks/index.ts';
import type { ContestantFacts, EntityFacts } from './facts';
import type { AskableView, EntityRef, Intent } from './views';

const A: EntityRef = { type: 'candidate', id: 'a' };
const B: EntityRef = { type: 'organization', id: 'b' };
const OTHER: EntityRef = { type: 'candidate', id: 'x' };

function read(ref: EntityRef, rest: Partial<EntityFacts> = {}): EntityFacts {
  return {
    ref,
    read: 'ok',
    hasNomination: true,
    editorOpen: true,
    previewOpen: true,
    ...rest
  };
}

/** A signed-in user past every gate who edits `entities`. */
function user(entities: ReadonlyArray<EntityRef> | null, entity?: EntityFacts): ContestantFacts {
  return {
    signedIn: true,
    admin: { kind: 'none' },
    gate: null,
    entities,
    entity
  };
}

const visitor: ContestantFacts = { signedIn: false, registration: { any: true, code: true } };

describe('entry screens', () => {
  it('shows every entry screen to a visitor', () => {
    for (const view of ENTRY_VIEWS) expect(resolve(visitor, { view })).toMatchObject({ view, forwarded: false });
  });

  it('leads a signed-in caller from every entry screen to the app root', () => {
    for (const view of ENTRY_VIEWS)
      expect(resolve(user([A, B]), { view })).toMatchObject({
        view: 'selectEntity',
        forwarded: true,
        unmet: 'signedOut'
      });
  });

  it('leads to the login screen from a registration the project does not offer', () => {
    const none = { signedIn: false, registration: { any: false, code: false } };
    const noCode = { signedIn: false, registration: { any: true, code: false } };
    expect(resolve(none, { view: 'register' })).toMatchObject({ view: 'login', unmet: 'registrationOffered' });
    expect(resolve(noCode, { view: 'register' })).toMatchObject({ view: 'register', forwarded: false });
    expect(resolve(noCode, { view: 'registerCodeEmail' })).toMatchObject({ view: 'login', forwarded: true });
    expect(resolve(noCode, { view: 'registerCodeSignIn' })).toMatchObject({ view: 'login', forwarded: true });
  });

  it('leads back when the browser holds no code or link request to continue', () => {
    function held(code: 'none' | 'valid' | 'used', linkRequest = false) {
      return {
        ...visitor,
        entry: { code, linkRequest }
      };
    }
    expect(resolve(held('none'), { view: 'registerCodeEmail' })).toMatchObject({
      view: 'register',
      unmet: 'entryHeld'
    });
    expect(resolve(held('valid'), { view: 'registerCodeEmail' }).forwarded).toBe(false);
    expect(resolve(held('valid'), { view: 'registerCodeSignIn' }).view).toBe('register');
    expect(resolve(held('used'), { view: 'registerCodeSignIn' }).forwarded).toBe(false);
    expect(resolve(held('none'), { view: 'emailSent' })).toMatchObject({ view: 'login', unmet: 'entryHeld' });
    expect(resolve(held('none', true), { view: 'emailSent' }).forwarded).toBe(false);
  });

  it('leaves what the server cannot know undecided', () => {
    expect(resolve(visitor, { view: 'registerCodeEmail' })).toMatchObject({
      view: 'registerCodeEmail',
      forwarded: false
    });
    expect(resolve({ signedIn: false }, { view: 'register' }).pending).toBe('registration');
  });
});

describe('views open to everyone', () => {
  it('shows them with and without a session, and through a gate', () => {
    for (const view of ['forgotPassword', 'help', 'privacy'] as const) {
      expect(resolve(visitor, { view }).view).toBe(view);
      expect(resolve({ ...user([A]), gate: 'termsOfUse' }, { view }).view).toBe(view);
    }
  });
});

describe('protected views', () => {
  it('leads a visitor to the login screen', () => {
    for (const view of [...USER_VIEWS, ...ENTITY_VIEWS])
      expect(resolve(visitor, { view, entity: A })).toMatchObject({
        view: 'login',
        forwarded: true,
        unmet: 'signedIn'
      });
  });

  it('sends an administrator with nothing to edit here to the Admin App', () => {
    const facts: ContestantFacts = { signedIn: true, admin: { kind: 'only' } };
    expect(resolve(facts, { view: 'home' })).toMatchObject({ leaves: 'adminApp', unmet: 'editsHere' });
    expect(resolve(facts, { view: 'passwordReset' }).leaves).toBeUndefined();
  });

  it('shows the first gate in place of every protected view but the password reset', () => {
    const gated = { ...user([A], read(A)), gate: 'setPassword' };
    for (const view of ['home', 'settings', ...ENTITY_VIEWS] as const)
      expect(resolve(gated, { view, entity: A })).toMatchObject({
        view: 'gate',
        gate: 'setPassword',
        forwarded: false,
        unmet: 'gatesPassed'
      });
    expect(resolve(gated, { view: 'passwordReset' }).view).toBe('passwordReset');
  });

  it('shows a gate this file has never heard of', () => {
    expect(resolve({ ...user([A]), gate: 'secondFactor' }, { view: 'home' })).toMatchObject({
      view: 'gate',
      gate: 'secondFactor'
    });
  });

  it('decides the app root by how many entities the user edits', () => {
    expect(resolve(user(null), { view: 'home' })).toMatchObject({ view: 'readFailed', forwarded: false });
    expect(resolve(user([]), { view: 'home' })).toMatchObject({ view: 'nothingToEdit', forwarded: false });
    expect(resolve(user([A, B]), { view: 'home' })).toMatchObject({ view: 'selectEntity', forwarded: false });
    expect(resolve(user([A], read(A)), { view: 'home' })).toMatchObject({
      view: 'entityHome',
      entity: A,
      forwarded: true
    });
  });

  it('shows the settings whatever the user edits', () => {
    for (const entities of [null, [], [A], [A, B]])
      expect(resolve(user(entities), { view: 'settings' }).view).toBe('settings');
  });

  it('resolves an entity view asked without an entity', () => {
    expect(resolve(user([A], read(A)), { view: 'question', questionId: 'q' })).toMatchObject({
      view: 'question',
      entity: A,
      questionId: 'q',
      forwarded: true
    });
    expect(resolve(user([A, B]), { view: 'profile' })).toMatchObject({ view: 'selectEntity', forwarded: true });
    expect(resolve(user([]), { view: 'profile' })).toMatchObject({ view: 'nothingToEdit', forwarded: true });
    expect(resolve(user(null), { view: 'profile' })).toMatchObject({ view: 'readFailed', forwarded: true });
  });

  it('leads from an entity the user does not edit to the app root', () => {
    expect(resolve(user([A, B]), { view: 'profile', entity: OTHER })).toMatchObject({
      view: 'selectEntity',
      forwarded: true,
      unmet: 'ownEntity'
    });
    expect(resolve(user([A], read(A)), { view: 'profile', entity: OTHER })).toMatchObject({
      view: 'entityHome',
      entity: A
    });
  });

  it('decides the entity views by what was read of the entity', () => {
    function at(view: AskableView, entity: Partial<EntityFacts>) {
      return resolve(user([A, B], read(A, entity)), { view, entity: A });
    }
    expect(at('profile', { read: 'failed' })).toMatchObject({ view: 'entityReadFailed', forwarded: false });
    expect(at('profile', { read: 'missing' })).toMatchObject({
      view: 'selectEntity',
      forwarded: true,
      unmet: 'entityRead'
    });
    expect(resolve(user([A], read(A, { read: 'missing' })), { view: 'home' })).toMatchObject({
      view: 'entityReadFailed'
    });
    for (const view of ['profile', 'questions', 'question', 'preview'] as const)
      expect(at(view, { hasNomination: false })).toMatchObject({
        view: 'entityHome',
        forwarded: true,
        unmet: 'nominated'
      });
    for (const view of ['entityHome', 'nominations', 'nominationElections'] as const)
      expect(at(view, { hasNomination: false })).toMatchObject({ view, forwarded: false });
    for (const view of ['nominationElections', 'nominationConstituencies', 'nominationDetails'] as const)
      expect(at(view, { editorOpen: false })).toMatchObject({
        view: 'nominations',
        forwarded: true,
        unmet: 'editorOpen'
      });
    expect(at('preview', { previewOpen: false })).toMatchObject({ view: 'entityHome', unmet: 'previewOpen' });
    expect(at('preview', {})).toMatchObject({ view: 'preview', forwarded: false });
  });

  it('serves an administrator the entity they act as, past the gates and the list', () => {
    const facts: ContestantFacts = { signedIn: true, admin: { kind: 'actsAs', entity: A }, entity: read(A) };
    expect(resolve(facts, { view: 'profile', entity: A })).toMatchObject({ view: 'profile', forwarded: false });
    expect(resolve({ ...facts, entity: read(A, { read: 'missing' }) }, { view: 'profile', entity: A }).leaves).toBe(
      'adminApp'
    );
    expect(
      resolve({ signedIn: true, admin: { kind: 'refused', entity: A } }, { view: 'profile', entity: A })
    ).toMatchObject({ leaves: 'adminApp', entity: A });
  });
});

describe('deciding as far as the facts reach', () => {
  it('names the fact it would need next', () => {
    const steps: Array<[ContestantFacts, string]> = [
      [{ signedIn: true }, 'admin'],
      [{ signedIn: true, admin: { kind: 'none' } }, 'gate'],
      [{ signedIn: true, admin: { kind: 'none' }, gate: null }, 'entities'],
      [user([A]), 'entity'],
      [user([A], { ref: A, read: 'ok' }), 'entity']
    ];
    for (const [facts, pending] of steps)
      expect(resolve(facts, { view: 'preview', entity: A })).toMatchObject({
        view: 'preview',
        pending,
        forwarded: false
      });
  });

  it('never takes back a decision when more facts are read', () => {
    const stages: Array<ContestantFacts> = [
      { signedIn: true },
      { signedIn: true, admin: { kind: 'none' } },
      { signedIn: true, admin: { kind: 'none' }, gate: null },
      user([A]),
      user([A], read(A, { hasNomination: false }))
    ];
    const results = stages.map((facts) => resolve(facts, { view: 'preview', entity: A }));
    expect(results.slice(0, 4).every((r) => r.view === 'preview' && r.pending)).toBe(true);
    expect(results[4].view).toBe('entityHome');
    expect(results[4].pending).toBeUndefined();
  });
});

describe('every combination', () => {
  const entityFacts: Array<EntityFacts | undefined> = [undefined];
  for (const ref of [A, B])
    for (const state of ['ok', 'failed', 'missing'] as const)
      for (const hasNomination of [true, false])
        for (const editorOpen of [true, false])
          for (const previewOpen of [true, false])
            entityFacts.push({ ref, read: state, hasNomination, editorOpen, previewOpen });
  const admins: Array<ContestantFacts['admin']> = [
    { kind: 'none' },
    { kind: 'only' },
    { kind: 'actsAs', entity: A },
    { kind: 'refused', entity: A }
  ];
  const all: Array<ContestantFacts> = [];
  for (const signedIn of [true, false])
    for (const admin of admins)
      for (const gate of [null, 'termsOfUse'])
        for (const entities of [null, [], [A], [A, B]])
          for (const entity of entityFacts)
            for (const code of ['none', 'valid', 'used'] as const)
              all.push({
                signedIn,
                admin,
                gate,
                entities,
                entity,
                registration: { any: code !== 'none', code: code === 'used' },
                entry: { code, linkRequest: code === 'used' }
              });
  const intents: Array<Intent> = [];
  for (const view of [...ENTRY_VIEWS, ...OPEN_VIEWS, ...USER_VIEWS]) intents.push({ view });
  for (const view of ENTITY_VIEWS) for (const entity of [undefined, A, B, OTHER]) intents.push({ view, entity });
  const askable = new Set<string>([...ENTRY_VIEWS, ...OPEN_VIEWS, ...USER_VIEWS, ...ENTITY_VIEWS]);

  it('shows what it resolved to when asked for that again', () => {
    let checked = 0;
    for (const facts of all)
      for (const intent of intents) {
        const first = resolve(facts, intent);
        if (first.leaves || first.pending || !first.forwarded || !askable.has(first.view)) continue;
        const again = resolve(facts, {
          view: first.view as AskableView,
          entity: first.entity,
          questionId: first.questionId
        });
        if (again.forwarded || again.view !== first.view)
          throw new Error(`${JSON.stringify(intent)} with ${JSON.stringify(facts)}: ${JSON.stringify([first, again])}`);
        checked++;
      }
    expect(checked).toBeGreaterThan(1000);
  }, 30_000);

  it('never shows a protected view to a visitor, and never an entity the user does not edit', () => {
    for (const facts of all)
      for (const intent of intents) {
        const { view, entity, leaves } = resolve(facts, intent);
        if (leaves) continue;
        const isProtected = !ENTRY_VIEWS.includes(view as never) && !OPEN_VIEWS.includes(view as never);
        if (!facts.signedIn && isProtected) throw new Error(`A visitor is shown ${view}.`);
        if (!entity || !ENTITY_VIEWS.includes(view as never)) continue;
        const acts = facts.admin?.kind === 'actsAs' && facts.admin.entity.id === entity.id;
        const owns = facts.entities?.some((own) => own.id === entity.id) === true;
        if (!acts && !owns) throw new Error(`${view} of ${entity.id} is shown with ${JSON.stringify(facts)}.`);
      }
  }, 30_000);
});

describe('availability, the next step and the reasons', () => {
  it('says which views of an entity are open and what closes the others', () => {
    const facts = user([A], read(A, { hasNomination: false, editorOpen: true, previewOpen: false }));
    expect(availability(facts, A, ['entityHome', 'nominationElections', 'profile', 'preview'])).toEqual([
      { view: 'entityHome', available: true },
      { view: 'nominationElections', available: true },
      { view: 'profile', available: false, unmet: 'nominated' },
      { view: 'preview', available: false, unmet: 'nominated' }
    ]);
  });

  it('suggests the first incomplete task, then the preview', () => {
    function state(rest: Partial<TaskState>): TaskState {
      return {
        tasks: [],
        nextStep: undefined,
        previewOpen: false,
        known: true,
        allComplete: false,
        ...rest
      };
    }
    expect(suggest(state({ known: false }), A)).toBeUndefined();
    expect(
      suggest(state({ nextStep: { task: 'questions', route: { route: 'ContestantAppQuestion', questionId: 'q' } } }), A)
    ).toEqual({ view: 'question', entity: A, questionId: 'q' });
    expect(suggest(state({ allComplete: true, previewOpen: true }), A)).toEqual({ view: 'preview', entity: A });
  });

  it('leads from question to question inside the questions', () => {
    const route = { route: 'ContestantAppQuestions' } as const;
    const state: TaskState = {
      tasks: [
        { id: 'questions', status: 'incomplete', route, resume: { route: 'ContestantAppQuestion', questionId: 'q' } }
      ],
      nextStep: { task: 'questions', route },
      previewOpen: false,
      known: true,
      allComplete: false
    };
    expect(suggest(state, A, 'entityHome')).toEqual({ view: 'questions', entity: A });
    for (const shown of ['questions', 'question'] as const)
      expect(suggest(state, A, shown)).toEqual({ view: 'question', entity: A, questionId: 'q' });
  });

  it('gives a reason for every resolution that is not the asked view', () => {
    expect(explain(resolve(visitor, { view: 'home' }))).toMatch(/signed-in/);
    expect(explain(resolve(visitor, { view: 'login' }))).toBeUndefined();
  });
});

describe('the task state and the controller', () => {
  const FACTS: TaskStateInput = {
    entityKnown: true,
    hasNomination: true,
    nominationEntryOffered: false,
    questionsReady: true,
    unansweredRequiredInfoCount: 0,
    requiredNameMissing: false,
    opinionCount: 2,
    unansweredOpinionCount: 0,
    firstUnansweredOpinionId: undefined
  };

  it('close the same items of the menu', () => {
    for (const hasNomination of [true, false])
      for (const unansweredOpinionCount of [0, 1]) {
        const state = taskStateOf({ ...FACTS, hasNomination, unansweredOpinionCount });
        const open = availability(user([A], read(A, { hasNomination, previewOpen: state.previewOpen })), A, [
          'profile',
          'questions',
          'preview'
        ]);
        const blocked = state.tasks.filter((task) => task.status === 'blocked').map((task) => task.id);
        expect(open.map(({ available }) => !available)).toEqual([
          blocked.includes('profile'),
          blocked.includes('questions'),
          !state.previewOpen
        ]);
      }
  });
});

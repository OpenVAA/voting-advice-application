/**
 * The browser side of the Contestant App's view controller: what it reads from the page and the context, and the one forward it follows by itself.
 */
import { log } from '@openvaa/app-shared';
import { flushSync } from 'svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { goto, refreshAll, state } = vi.hoisted(() => ({
  goto: vi.fn(),
  refreshAll: vi.fn(),
  state: { routeId: '', params: {} as Record<string, string>, data: {} as Record<string, unknown> }
}));

vi.mock('$app/navigation', () => ({ goto, refreshAll }));
vi.mock('$app/env', () => ({ browser: false, dev: false }));
vi.mock('$app/state', () => ({
  page: {
    get route() {
      return { id: state.routeId };
    },
    get params() {
      return state.params;
    },
    get data() {
      return state.data;
    }
  }
}));
vi.mock('#contestant/utils/registrationOffer.ts', () => ({ listedRegistrationModes: () => ['code', 'email'] }));

const { ContestantFlow } = await import('./contestantFlow.svelte');
const { ROUTE } = await import('#lib/routes/index.ts');

/** What the flow carries out through the context: each answers a success that names where the Command ran. */
const transports = {
  account: vi.fn(async () => ({ type: 'success' as const, status: 200, data: { ran: 'here' } })),
  stored: vi.fn(async () => ({ type: 'success' as const, status: 200, data: { ran: 'server' } }))
};

type Held = { code?: { status: 'valid' | 'used' }; request?: object };

function flowOver(entryFlow: Held | undefined) {
  const context = { appSettings: {}, entryFlow, taskState: { known: false } };
  return new ContestantFlow(context as never, transports);
}

beforeEach(() => {
  goto.mockReset();
  refreshAll.mockReset();
  transports.account.mockClear();
  transports.stored.mockClear();
  state.params = {};
  state.data = { session: null };
});

describe('the forward only the browser can decide', () => {
  it.each([
    ['ContestantAppRegisterCodeEmail', undefined, 'register'],
    ['ContestantAppRegisterCodeEmail', { code: { status: 'used' } }, 'register'],
    ['ContestantAppRegisterCodeSignIn', { code: { status: 'valid' } }, 'register'],
    ['ContestantAppEmailSent', { code: { status: 'valid' } }, 'login']
  ] as const)('leads from %s over %o to the %s screen', (route, held, view) => {
    state.routeId = ROUTE[route];
    expect(flowOver(held).forward).toEqual({ view });
  });

  it.each([
    ['ContestantAppRegisterCodeEmail', { code: { status: 'valid' } }],
    ['ContestantAppRegisterCodeSignIn', { code: { status: 'used' } }],
    ['ContestantAppEmailSent', { request: {} }],
    ['ContestantAppLogin', undefined]
  ] as const)('stays on %s over %o', (route, held) => {
    state.routeId = ROUTE[route];
    expect(flowOver(held).forward).toBeUndefined();
  });

  it('follows no condition the server answers', () => {
    state.routeId = ROUTE.ContestantAppProfile;
    state.params = { entityType: 'candidate', entityId: 'a' };
    const flow = flowOver(undefined);
    flushSync();
    expect(flow.resolution).toMatchObject({ view: 'login', unmet: 'signedIn' });
    expect(flow.forward).toBeUndefined();
  });
});

describe('what a program reads', () => {
  it('describes the view on the screen, what is open and the next step', () => {
    state.routeId = ROUTE.ContestantAppEntityHome;
    state.params = { entityType: 'candidate', entityId: 'a' };
    state.data = {
      session: { userId: 'u' },
      gate: null,
      entities: [{ type: 'candidate', id: 'a' }],
      contestantUserData: { nominations: [] }
    };
    const flow = new ContestantFlow(
      {
        appSettings: {},
        entryFlow: undefined,
        taskState: {
          known: true,
          previewOpen: false,
          allComplete: false,
          tasks: [],
          nextStep: { task: 'nomination', route: { route: 'ContestantAppNominationElections' } }
        }
      } as never,
      transports
    );
    const described = flow.describe();
    expect(described).toMatchObject({
      shown: 'entityHome',
      next: { view: 'nominationElections', entity: { type: 'candidate', id: 'a' } }
    });
    expect(described.views.find(({ view }) => view === 'profile')).toEqual({
      view: 'profile',
      available: false,
      unmet: 'nominated'
    });
    expect(described.views.find(({ view }) => view === 'nominations')?.available).toBe(true);
  });
});

describe('the moves', () => {
  const ENTITY = { type: 'candidate', id: '11111111-1111-4111-8111-111111111111' } as const;
  const QUESTION = '22222222-2222-4222-8222-222222222222';

  /** A signed-in user on the home of an entity with no nomination, whose next task is to add one. */
  function flowOnEntityHome(nextStep?: object) {
    state.routeId = ROUTE.ContestantAppEntityHome;
    state.params = { entityType: ENTITY.type, entityId: ENTITY.id };
    state.data = { session: { userId: 'u' }, gate: null, entities: [ENTITY], contestantUserData: { nominations: [] } };
    const taskState = { known: true, previewOpen: false, allComplete: false, tasks: [], nextStep };
    return new ContestantFlow({ appSettings: {}, entryFlow: undefined, taskState } as never, transports);
  }

  beforeEach(() => goto.mockResolvedValue(undefined));

  it('go to the view of the entity on the screen and say what is shown for it', async () => {
    const result = await flowOnEntityHome().moves.goTo({ view: 'nominations' });
    expect(result).toEqual({ type: 'success', status: 200, data: { shows: 'nominations' } });
    expect(goto).toHaveBeenCalledWith(`/contestant/candidate/${ENTITY.id}/nominations`, { replace: undefined });
  });

  it('say which condition of the asked view is not met', async () => {
    const result = await flowOnEntityHome().moves.goTo({ view: 'question', questionId: QUESTION, replace: true });
    expect(result).toMatchObject({ type: 'success', data: { shows: 'entityHome', unmet: 'nominated' } });
    expect(goto).toHaveBeenCalledWith(`/contestant/candidate/${ENTITY.id}/questions/${QUESTION}`, { replace: true });
  });

  it("carry the address's other params", async () => {
    await flowOnEntityHome().moves.goTo({ view: 'identityProviderError', params: { error: 'registrationFailed' } });
    expect(goto.mock.calls[0][0]).toMatch(/\?error=registrationFailed$/);
    await flowOnEntityHome().moves.goTo({
      view: 'nominationConstituencies',
      params: { nominationElectionId: ['a', 'b'] }
    });
    expect(goto.mock.calls[1][0]).toMatch(/\?nominationElectionId\[0\]=a&nominationElectionId\[1\]=b$/);
  });

  it('take the next step, and refuse when there is none', async () => {
    const next = { task: 'nomination', route: { route: 'ContestantAppNominationElections' } };
    expect(await flowOnEntityHome(next).moves.takeStep({})).toMatchObject({
      type: 'success',
      data: { shows: 'nominationElections' }
    });
    goto.mockClear();
    expect(await flowOnEntityHome().moves.takeStep({})).toEqual({
      type: 'failure',
      status: 409,
      data: { type: 'noStep' }
    });
    expect(goto).not.toHaveBeenCalled();
  });

  it('refuse a payload that names no view, and answer a failed navigation as an error', async () => {
    const flow = flowOnEntityHome();
    expect(await flow.moves.goTo({ view: 'elsewhere' as never })).toMatchObject({ type: 'failure', status: 400 });
    goto.mockRejectedValueOnce(new Error('no'));
    const logged = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    expect(await flow.moves.goTo({ view: 'nominations' })).toMatchObject({ type: 'error', status: 500 });
    logged.mockRestore();
  });

  it('are listed for a program with the other Commands it may call, each with its payload as a JSON Schema', async () => {
    const tools = await flowOnEntityHome().port.tools();
    const names = tools.map(({ name }) => name);
    expect(names).toEqual(expect.arrayContaining(['goTo', 'takeStep', 'signIn', 'logOut', 'updateAnswers']));
    expect(names).not.toContain('deleteAccount');
    expect(names).not.toContain('setUpSecondFactor');
    expect(tools.find(({ name }) => name === 'goTo')?.payload).toMatchObject({ type: 'object', required: ['view'] });
  });
});

describe('the Commands a program calls', () => {
  function port() {
    state.routeId = ROUTE.ContestantAppLogin;
    return flowOver(undefined).port.commands;
  }

  it('run where the same Command of a page does', async () => {
    goto.mockResolvedValue(undefined);
    expect(await port().goTo({ view: 'help' })).toMatchObject({ data: { shows: 'help' } });
    expect(await port().logOut({})).toMatchObject({ data: { ran: 'here' } });
    expect(transports.account).toHaveBeenCalledWith('logOut', {});
    expect(transports.stored).not.toHaveBeenCalled();
    expect(refreshAll).not.toHaveBeenCalled();
  });

  it('are followed by a new read of the page when the server stored something', async () => {
    expect(await port().acceptTermsOfUse({})).toMatchObject({ data: { ran: 'server' } });
    expect(refreshAll).toHaveBeenCalledOnce();
  });

  it('leave out what only the user does', async () => {
    expect(await port().deleteAccount({})).toMatchObject({ type: 'error', status: 404 });
    expect(transports.account).not.toHaveBeenCalled();
  });
});

/**
 * The browser side of the Contestant App's view controller: what it reads from the page and the context, and the one forward it follows by itself.
 */
import { flushSync } from 'svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { goto, state } = vi.hoisted(() => ({
  goto: vi.fn(),
  state: { routeId: '', params: {} as Record<string, string>, data: {} as Record<string, unknown> }
}));

vi.mock('$app/navigation', () => ({ goto }));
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

type Held = { code?: { status: 'valid' | 'used' }; request?: object };

function flowOver(entryFlow: Held | undefined) {
  const context = { appSettings: {}, entryFlow, taskState: { known: false } };
  return new ContestantFlow(context as never);
}

beforeEach(() => {
  goto.mockReset();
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
    const flow = new ContestantFlow({
      appSettings: {},
      entryFlow: undefined,
      taskState: {
        known: true,
        previewOpen: false,
        allComplete: false,
        tasks: [],
        nextStep: { task: 'nomination', route: { route: 'ContestantAppNominationElections' } }
      }
    } as never);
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

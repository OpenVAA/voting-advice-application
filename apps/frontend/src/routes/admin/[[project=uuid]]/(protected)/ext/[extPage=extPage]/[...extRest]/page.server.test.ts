/**
 * The dispatcher of a downstream's Admin pages, its server half, over a stand-in registry.
 *
 * What this file holds:
 *
 * 1. **Lookup.** A page is found only as an own key of the registry, which has no prototype: an unknown name and the prototype names `constructor`, `__proto__` and `toString` answer 404 and call nothing, in the load and in an action.
 * 2. **Admission first.** The load waits for the protected layout's answer. A caller it does not admit is answered `{ ext: null }` and the page's `load` is not called; an admitted one gets the page's answer under `ext`, `{}` for a page with no `load` or one that answers nothing, and the page's `load` gets the event.
 * 3. **The admin gate first.** Every action runs the admin gate before the page's action and before the form is read: a refusal (401 or 403) reaches no downstream code. An admitted caller gets the page's action's answer. An action the current page does not have as an own key answers 404.
 * 4. **The action set** is exactly the registry's `actionNames`.
 *
 * @vitest-environment node
 */
import { isHttpError } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const overviewLoad = vi.fn();
  const ping = vi.fn();
  const save = vi.fn();
  const ownConstructor = vi.fn();
  const pages = Object.freeze(
    Object.assign(Object.create(null), {
      overview: Object.freeze({ load: overviewLoad, actions: { ping, save } }),
      plain: Object.freeze({}),
      odd: Object.freeze({ actions: Object.assign(Object.create(null), { constructor: ownConstructor }) })
    })
  );
  return {
    overviewLoad,
    ping,
    save,
    ownConstructor,
    pages,
    actionNames: Object.freeze(['constructor', 'ping', 'save']),
    requireAdminIdentity: vi.fn()
  };
});

vi.mock('virtual:openvaa/admin-extension-server', () => ({
  pages: mocks.pages,
  actionNames: mocks.actionNames,
  hasProjectSelection: false
}));
vi.mock('#lib/server/admin/requireAdminIdentity.ts', () => ({ requireAdminIdentity: mocks.requireAdminIdentity }));

const { actions, load } = await import('./+page.server');

type RunLoad = (event: unknown) => Promise<unknown>;
type RunAction = (event: unknown) => Promise<unknown>;

/** A request for page `extPage` whose protected layout answers `admitted`, recording whether the form was read. */
function event(extPage: string, admitted = true) {
  const formData = vi.fn(async () => new FormData());
  return {
    formData,
    value: {
      fetch,
      locals: {},
      params: { extPage, extRest: '' },
      parent: vi.fn(async () => ({ admitted })),
      request: { formData }
    }
  };
}

/** What a load throws, or `undefined` when it returns. */
async function thrown(run: () => Promise<unknown>): Promise<unknown> {
  return run().then(
    () => undefined,
    (e: unknown) => e
  );
}

beforeEach(() => {
  for (const fn of [mocks.overviewLoad, mocks.ping, mocks.save, mocks.ownConstructor, mocks.requireAdminIdentity])
    fn.mockReset();
  mocks.requireAdminIdentity.mockResolvedValue({ outcome: 'allowed' });
});

describe('the dispatcher load', () => {
  it('answers an unregistered page with 404', async () => {
    const error = await thrown(() => (load as RunLoad)(event('missing').value));
    expect(isHttpError(error) && error.status).toBe(404);
  });

  it.each(['constructor', '__proto__', 'toString'])(
    'answers the prototype name %s with 404 and calls nothing',
    async (name) => {
      const error = await thrown(() => (load as RunLoad)(event(name).value));
      expect(isHttpError(error) && error.status).toBe(404);
      expect(mocks.overviewLoad).not.toHaveBeenCalled();
    }
  );

  it('waits for the protected layout and, for a caller it does not admit, answers no data and calls no downstream load', async () => {
    const { value } = event('overview', false);
    expect(await (load as RunLoad)(value)).toEqual({ ext: null });
    expect(value.parent).toHaveBeenCalledTimes(1);
    expect(mocks.overviewLoad).not.toHaveBeenCalled();
  });

  it("answers an admitted caller with the page's load, given the event", async () => {
    mocks.overviewLoad.mockResolvedValue({ projects: ['p'] });
    const { value } = event('overview');
    expect(await (load as RunLoad)(value)).toEqual({ ext: { projects: ['p'] } });
    expect(mocks.overviewLoad).toHaveBeenCalledWith(value);
  });

  it('answers an empty object for a page with no load, and for a load that answers nothing', async () => {
    expect(await (load as RunLoad)(event('plain').value)).toEqual({ ext: {} });
    mocks.overviewLoad.mockResolvedValue(undefined);
    expect(await (load as RunLoad)(event('overview').value)).toEqual({ ext: {} });
  });
});

describe('the dispatcher actions', () => {
  it("are exactly the registry's action names", () => {
    expect(Object.keys(actions).sort()).toEqual([...mocks.actionNames]);
  });

  it.each([
    ['unauthenticated', 401],
    ['forbidden', 403]
  ] as const)(
    'a %s caller is refused with %i before any downstream code and before the form is read',
    async (outcome, status) => {
      mocks.requireAdminIdentity.mockResolvedValue({ outcome });
      const { value, formData } = event('overview');
      const result = (await (actions.ping as RunAction)(value)) as { status: number; data: { type: string } };
      expect(result.status).toBe(status);
      expect(result.data.type).toBe('error');
      expect(mocks.ping).not.toHaveBeenCalled();
      expect(formData).not.toHaveBeenCalled();
    }
  );

  it('runs the gate before the page action', async () => {
    const order: Array<string> = [];
    mocks.requireAdminIdentity.mockImplementation(async () => {
      order.push('gate');
      return { outcome: 'allowed' };
    });
    mocks.ping.mockImplementation(async () => {
      order.push('action');
      return { pong: true };
    });
    await (actions.ping as RunAction)(event('overview').value);
    expect(order).toEqual(['gate', 'action']);
  });

  it("answers an admitted caller with the page's action, given the event", async () => {
    mocks.ping.mockResolvedValue({ pong: true });
    const { value } = event('overview');
    expect(await (actions.ping as RunAction)(value)).toEqual({ pong: true });
    expect(mocks.ping).toHaveBeenCalledWith(value);
  });

  it('answers 404 when the current page has no action of that name', async () => {
    const result = (await (actions.ping as RunAction)(event('plain').value)) as { status: number };
    expect(result.status).toBe(404);
    expect(mocks.ping).not.toHaveBeenCalled();
  });

  it('answers 404 for an action the current page has only through its prototype', async () => {
    const result = (await (actions.constructor as RunAction)(event('overview').value)) as { status: number };
    expect(result.status).toBe(404);
    expect(mocks.ownConstructor).not.toHaveBeenCalled();
  });

  it('runs an action that is an own key of its page, whatever its name', async () => {
    mocks.ownConstructor.mockResolvedValue({ odd: true });
    expect(await (actions.constructor as RunAction)(event('odd').value)).toEqual({ odd: true });
  });

  it.each(['missing', 'constructor', '__proto__', 'toString'])(
    'answers 404 for an action posted to page %s',
    async (name) => {
      const result = (await (actions.ping as RunAction)(event(name).value)) as { status: number };
      expect(result.status).toBe(404);
      expect(mocks.ping).not.toHaveBeenCalled();
    }
  );
});

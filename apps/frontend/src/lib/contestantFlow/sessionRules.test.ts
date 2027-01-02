/**
 * The request hook decides two conditions before any load runs, from the Contestant App's row of the app-gate table: a session on an entry screen, and no session on a protected route. The controller states the same two, and this file holds the two to one answer for every view.
 */
import { describe, expect, it } from 'vitest';
import { CONTESTANT_PROT, isProtectedRoute, resolveAppGate, ROUTE } from '#lib/routes/index.ts';
import { intentOfRoute } from './address';
import { resolve } from './controller';
import { ENTRY_VIEWS, VIEW_ROUTES } from './views';
import type { AskableView } from './views';

const VIEWS = Object.keys(VIEW_ROUTES) as Array<AskableView>;
const gate = resolveAppGate(ROUTE.ContestantAppHome)!;
const visitor = { signedIn: false, registration: { any: true, code: true } } as const;
const user = { signedIn: true, admin: { kind: 'none' }, gate: null, entities: [] } as const;

/** The id of the route whose page shows a view. */
function routeIdOf(view: AskableView): string {
  return view === 'home' ? CONTESTANT_PROT : ROUTE[VIEW_ROUTES[view]];
}

describe("the hook's session rules and the controller's", () => {
  it('name the same entry screens', () => {
    expect(ENTRY_VIEWS.map((view) => VIEW_ROUTES[view]).sort()).toEqual([...gate.entryRoutes].sort());
  });

  it('lead a signed-in caller from an entry screen to the same view', () => {
    expect(gate.whenAuthenticatedOnEntry.route).toBe(VIEW_ROUTES.home);
    for (const view of ENTRY_VIEWS) expect(resolve(user, { view }).via).toEqual({ view: 'home' });
  });

  it('lead a visitor from exactly the protected routes to the same view', () => {
    expect(gate.whenUnauthenticatedInProtectedGroup.route).toBe(VIEW_ROUTES.login);
    // The password reset is outside the protected group: its own load asks for a session, with the same answer.
    const protectedViews = VIEWS.filter((view) => view === 'passwordReset' || isProtectedRoute(routeIdOf(view)));
    const ledToLogin = VIEWS.filter((view) => {
      const { via, unmet } = resolve(visitor, { view });
      return unmet === 'signedIn' && via?.view === 'login';
    });
    expect(ledToLogin).toEqual(protectedViews);
  });

  it('read the view of every route id, the app root included', () => {
    for (const view of VIEWS) expect(intentOfRoute(routeIdOf(view), {})?.view).toBe(view);
    expect(intentOfRoute(ROUTE.ContestantAppHome, {})?.view).toBe('home');
  });
});

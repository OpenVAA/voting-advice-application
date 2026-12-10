/**
 * @file coldStartBurst.probe.spec.ts — the cold-start burst control
 *
 * WHAT THIS MEASURES. The first-load latency of the suite's entry routes on a dev server the E2E wrapper has just cleaned (`dev:clean`), when several of them are requested at once. Each load is measured leg by leg against the budget the suite gives that same wait, so a first load that the suite's own budgets would hide (a 25 s first load inside a long ceiling) is measured directly. See phase 197.
 *
 * ⚠ THIS IS NOT A GATE GUARD. Every test here is tagged `@probe`, and the gate suite runs with `--grep-invert @probe`, so it never runs in the gate and changes no gate count.
 *
 * ## RUN (alone, through the wrapper)
 *
 *   flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'COLD_BURST_CONTEXTS=<K> tests/scripts/e2e-run.sh --run-dir <dir> --no-db-reset --no-watch --vite-debug --project _probes --grep @cold-burst'
 *
 * It must be the first thing after the wrapper's global setup to request these routes: the measurement is of a cold server, so it runs alone, through the wrapper, never after another project. It seeds the base dataset and the sign-in account itself, through the API only (no page is opened before the first round), and removes both afterwards.
 *
 * ## K
 *
 * `COLD_BURST_CONTEXTS=K` (an integer from 1 to the number of entry routes, 5; default 3) is the number of concurrent first loads: the entry routes run in waves of K routes started together, each route in its own fresh browser context created before the round starts. K = 5 loads every route at once.
 *
 * ## LEGS
 *
 * A leg's timer starts at that leg's own goto or click, never at context start. The sign-in-then-home route has three legs: the sign-in form after the goto, the redirect after the submit click, and the protected home's readiness after the redirect commits. Typing the address and password sits outside every timer. Each readiness wait runs up to twice its budget, so a slow leg is measured rather than cut at the budget.
 *
 * ## RED RULE (per leg)
 *
 * A first-round leg is over budget when its readiness took longer than the budget the suite gives that same wait (the sign-in form and every page readiness: `TIMEOUTS.slowPage`; the post-submit redirect: `SIGN_IN_REDIRECT_TIMEOUT`), or when it errored or never became ready. The probe fails naming every over-budget leg with its ms and budget, and passes otherwise. A second (warm) round is measured and recorded, and never makes the probe red.
 *
 * ## OUTPUT
 *
 * `cold-burst` is attached inline (its body lands in results.json, because the next run wipes `playwright-results/`). Write it to `<run>/cold-burst.json` with:
 *
 *   node -e "const fs=require('fs');const d=process.argv[1];const r=JSON.parse(fs.readFileSync(d+'/results.json','utf8'));const out=[];const walk=s=>{for(const sp of s.specs??[])for(const t of sp.tests)for(const x of t.results)for(const a of x.attachments??[])if(a.name==='cold-burst'&&a.body)out.push(Buffer.from(a.body,'base64').toString());for(const c of s.suites??[])walk(c)};for(const s of r.suites)walk(s);if(out.length!==1){console.error('cold-burst attachments: '+out.length);process.exit(1)}fs.writeFileSync(d+'/cold-burst.json',out[0]);console.log('wrote '+d+'/cold-burst.json')" tests/e2e-runs/<dir>
 *
 * The voter results route is deliberately not an entry route: a session-less direct entry there crashes the dev server (see the defaultTemplateResults probe's header).
 *
 * Everything this probe needs beyond the existing fixtures and utils is written here; nothing under `tests/tests/fixtures/`, `tests/tests/helpers/` or `tests/tests/utils/` is modified for it.
 */

import { staticSettings } from '@openvaa/app-shared';
import { devices, expect, test } from '@playwright/test';
import { createContestantLoginPage } from '../../fixtures/contestant/contestantLoginPage.fixture';
import { SIGN_IN_REDIRECT_TIMEOUT, TIMEOUTS } from '../../helpers';
import { setupFromTemplate } from '../../setup/shared/setupFromTemplate';
import { buildRoute } from '../../utils/buildRoute';
import { contestantHomeUrlRe } from '../../utils/contestantEntityUrl';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { TEST_CANDIDATE_EMAIL, TEST_CANDIDATE_EXTERNAL_ID, TEST_PASSWORD } from '../../utils/testCredentials';
import { testIds } from '../../utils/testIds';
import type { BrowserContext, Page } from '@playwright/test';
import type { Route } from '../../../../apps/frontend/src/lib/routes/route';

type Round = 'first' | 'second';

type RouteId = 'contestant-sign-in' | 'sign-in-then-home' | 'voter-front' | 'voter-intro' | 'admin-login';

type LegId = 'ready' | 'form' | 'redirect' | 'home-ready';

/** One measured leg, as written to cold-burst.json. */
interface LegRecord {
  round: Round;
  wave: number;
  route: RouteId;
  leg: LegId;
  /** From the round's t0 to this leg's own timer start; null when the leg never started. */
  startOffsetMs: number | null;
  /** Goto legs only: from the goto to the document response. */
  firstResponseMs: number | null;
  /** From the leg's goto or click to readiness; null when it never became ready. */
  readyMs: number | null;
  budgetMs: number;
  capMs: number;
  overBudget: boolean;
  error: string | null;
}

/** One leg of an entry route: its id and the budget the suite gives that wait. */
interface LegSpec {
  id: LegId;
  budgetMs: number;
}

/** An entry route: its legs in order and how to drive them on a page. */
interface EntryRoute {
  id: RouteId;
  legs: ReadonlyArray<LegSpec>;
  drive: (page: Page, run: RouteRun) => Promise<void>;
}

/** The record of a whole round, the shape of cold-burst.json. */
interface ColdBurstRecord {
  k: number;
  startedAt: string;
  budgets: { slowPage: number; signInRedirect: number };
  legs: Array<LegRecord>;
}

/** Raised to stop a route after one of its legs was over budget or errored; its legs are already recorded. */
class RouteStopped extends Error {}

/** The default locale of the instance: the single supported locale marked `isDefault`. */
const DEFAULT_LOCALE = ((): string => {
  const defaults = staticSettings.supportedLocales.filter((locale) => locale.isDefault);
  if (defaults.length !== 1)
    throw new Error(
      `staticSettings.supportedLocales must mark exactly one locale isDefault; found ${defaults.length}.`
    );
  return defaults[0].code;
})();

/** Each readiness wait runs up to this multiple of its budget, so a slow leg is measured rather than cut. */
const CAP_FACTOR = 2;

/** Monotonic milliseconds. */
function now(): number {
  return performance.now();
}

/** An error's first line, with colour codes and every query string removed. */
function cleanError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  // eslint-disable-next-line no-control-regex
  const firstLine = message.replace(/\u001b\[[0-9;]*m/g, '').split('\n')[0];
  return firstLine.replace(/\?[^\s"'`)]*/g, '');
}

/**
 * The legs of one route in one round. A leg is recorded once: by `measure` when it settles, or by `finish` when the route stopped before it.
 */
class RouteRun {
  readonly records: Array<LegRecord> = [];
  private inFlight: { spec: LegSpec; start: number } | null = null;

  constructor(
    private readonly round: Round,
    private readonly wave: number,
    private readonly route: EntryRoute,
    private readonly t0: number
  ) {}

  /**
   * Run one leg: start its timer, run `act` (the goto or click, which may return the goto's response time) and then `ready`, both bounded by the leg's cap. Throws `RouteStopped` after recording a leg that errored or was over budget.
   */
  async measure(
    legId: LegId,
    act: (capMs: number, start: number) => Promise<number | null>,
    ready: (remainingMs: number) => Promise<void>,
    start: number = now()
  ): Promise<void> {
    const spec = this.specOf(legId);
    const capMs = spec.budgetMs * CAP_FACTOR;
    this.inFlight = { spec, start };
    let firstResponseMs: number | null = null;
    try {
      firstResponseMs = await act(capMs, start);
      await ready(Math.max(1, capMs - (now() - start)));
    } catch (error) {
      this.inFlight = null;
      this.push(spec, start, firstResponseMs, null, `after ${Math.round(now() - start)} ms: ${cleanError(error)}`);
      throw new RouteStopped();
    }
    this.inFlight = null;
    const readyMs = Math.round(now() - start);
    this.push(spec, start, firstResponseMs, readyMs, null);
    if (readyMs > spec.budgetMs) throw new RouteStopped();
  }

  /** Record every leg not yet recorded: the one in flight with its elapsed time, the rest as not started. */
  finish(reason: unknown): void {
    if (this.inFlight) {
      const { spec, start } = this.inFlight;
      this.inFlight = null;
      this.push(spec, start, null, null, `after ${Math.round(now() - start)} ms: ${cleanError(reason)}`);
    }
    const notStarted = reason instanceof RouteStopped ? 'previous leg failed' : cleanError(reason);
    for (const spec of this.route.legs) {
      if (this.records.some((record) => record.leg === spec.id)) continue;
      this.records.push({
        round: this.round,
        wave: this.wave,
        route: this.route.id,
        leg: spec.id,
        startOffsetMs: null,
        firstResponseMs: null,
        readyMs: null,
        budgetMs: spec.budgetMs,
        capMs: spec.budgetMs * CAP_FACTOR,
        overBudget: true,
        error: `not started: ${notStarted}`
      });
    }
  }

  private specOf(legId: LegId): LegSpec {
    const spec = this.route.legs.find((leg) => leg.id === legId);
    if (!spec) throw new Error(`Route ${this.route.id} has no leg ${legId}.`);
    return spec;
  }

  private push(
    spec: LegSpec,
    start: number,
    firstResponseMs: number | null,
    readyMs: number | null,
    error: string | null
  ): void {
    this.records.push({
      round: this.round,
      wave: this.wave,
      route: this.route.id,
      leg: spec.id,
      startOffsetMs: Math.round(start - this.t0),
      firstResponseMs,
      readyMs,
      budgetMs: spec.budgetMs,
      capMs: spec.budgetMs * CAP_FACTOR,
      overBudget: readyMs === null || readyMs > spec.budgetMs,
      error
    });
  }
}

/** A goto that resolves at the document response; returns that response's time from the leg's start. */
function gotoAct(page: Page, route: Route): (capMs: number, start: number) => Promise<number> {
  return async (capMs, start) => {
    await page.goto(buildRoute({ route, locale: DEFAULT_LOCALE }), { waitUntil: 'commit', timeout: capMs });
    return Math.round(now() - start);
  };
}

/** Readiness as a test id becoming visible within the leg's remaining cap. */
function visible(page: Page, testId: string): (remainingMs: number) => Promise<void> {
  return (remainingMs) => page.getByTestId(testId).waitFor({ state: 'visible', timeout: remainingMs });
}

/** A route of one leg: a goto until a test id is visible. */
function singleLegRoute(id: RouteId, route: Route, testId: string): EntryRoute {
  return {
    id,
    legs: [{ id: 'ready', budgetMs: TIMEOUTS.slowPage }],
    drive: (page, run) => run.measure('ready', gotoAct(page, route), visible(page, testId))
  };
}

const ENTRY_ROUTES: ReadonlyArray<EntryRoute> = [
  singleLegRoute('contestant-sign-in', 'ContestantAppLoginEmail', testIds.contestant.login.email),
  {
    id: 'sign-in-then-home',
    legs: [
      { id: 'form', budgetMs: TIMEOUTS.slowPage },
      { id: 'redirect', budgetMs: SIGN_IN_REDIRECT_TIMEOUT },
      { id: 'home-ready', budgetMs: TIMEOUTS.slowPage }
    ],
    drive: async (page, run) => {
      const loginPage = createContestantLoginPage(page);
      await run.measure(
        'form',
        gotoAct(page, 'ContestantAppLoginEmail'),
        visible(page, testIds.contestant.login.email)
      );
      await loginPage.enterEmail(TEST_CANDIDATE_EMAIL);
      await loginPage.enterPassword(TEST_PASSWORD);
      await run.measure(
        'redirect',
        async () => {
          await loginPage.submit();
          return null;
        },
        (remainingMs) => page.waitForURL(contestantHomeUrlRe(), { waitUntil: 'commit', timeout: remainingMs })
      );
      await run.measure('home-ready', async () => null, visible(page, testIds.contestant.home.statusMessage));
    }
  },
  singleLegRoute('voter-front', 'Home', testIds.voter.home.page),
  singleLegRoute('voter-intro', 'Intro', testIds.voter.intro.page),
  singleLegRoute('admin-login', 'AdminAppLogin', testIds.admin.login.forgotPassword)
];

/** The number of concurrent first loads, from COLD_BURST_CONTEXTS. */
const K = ((): number => {
  const raw = process.env.COLD_BURST_CONTEXTS ?? '3';
  const k = Number(raw);
  if (!Number.isInteger(k) || k < 1 || k > ENTRY_ROUTES.length)
    throw new Error(`COLD_BURST_CONTEXTS must be an integer from 1 to ${ENTRY_ROUTES.length}; got "${raw}".`);
  return k;
})();

/** The entry routes in order, split into waves of K. */
const WAVES: ReadonlyArray<ReadonlyArray<EntryRoute>> = Array.from(
  { length: Math.ceil(ENTRY_ROUTES.length / K) },
  (_, i) => ENTRY_ROUTES.slice(i * K, (i + 1) * K)
);

const ROUNDS: ReadonlyArray<Round> = ['first', 'second'];

/**
 * reason: the probe's own ceiling, derived from its budgets so it measures rather than cuts: per round, per wave, the largest per-route sum of capped legs, plus `TIMEOUTS.testMax` for context set-up, typing and closing. It is outside the gate suite and changes no suite timeout.
 */
const PROBE_TEST_MAX =
  ROUNDS.length *
    WAVES.reduce(
      (total, wave) =>
        total + Math.max(...wave.map((route) => route.legs.reduce((sum, leg) => sum + leg.budgetMs * CAP_FACTOR, 0))),
      0
    ) +
  TIMEOUTS.testMax;

test.describe.serial('@probe cold-start burst', () => {
  let cleanupBase: (() => Promise<void>) | undefined;

  test.beforeAll(async () => {
    ({ cleanup: cleanupBase } = await setupFromTemplate('e2e/base', {
      extraTeardownPrefix: ['e2e-perm-', 'e2e-bankauth-']
    }));
    const client = new SupabaseAdminClient();
    await client.unregisterUser(TEST_CANDIDATE_EMAIL);
    await client.forceRegisterUser(TEST_CANDIDATE_EMAIL, TEST_PASSWORD, {
      entityGrants: [{ entityType: 'candidate', externalId: TEST_CANDIDATE_EXTERNAL_ID }],
      acceptTermsOfUse: true
    });
  });

  test.afterAll(async () => {
    await new SupabaseAdminClient().unregisterUser(TEST_CANDIDATE_EMAIL);
    await cleanupBase?.();
  });

  test('first loads of the entry routes stay within their budgets @probe @cold-burst', async ({ browser, baseURL }) => {
    test.setTimeout(PROBE_TEST_MAX);
    const record: ColdBurstRecord = {
      k: K,
      startedAt: new Date().toISOString(),
      budgets: { slowPage: TIMEOUTS.slowPage, signInRedirect: SIGN_IN_REDIRECT_TIMEOUT },
      legs: []
    };
    const contexts: Array<BrowserContext> = [];
    try {
      for (const round of ROUNDS) {
        const pages = new Map<RouteId, Page>();
        for (const route of ENTRY_ROUTES) {
          const context = await browser.newContext({ ...devices['Desktop Chrome'], baseURL });
          contexts.push(context);
          pages.set(route.id, await context.newPage());
        }
        const t0 = now();
        for (const [index, wave] of WAVES.entries()) {
          const runs = wave.map((route) => new RouteRun(round, index + 1, route, t0));
          const settled = await Promise.allSettled(wave.map((route, i) => route.drive(pages.get(route.id)!, runs[i])));
          settled.forEach((result, i) => {
            if (result.status === 'rejected') runs[i].finish(result.reason);
            record.legs.push(...runs[i].records);
          });
        }
      }
    } finally {
      await test.info().attach('cold-burst', {
        body: JSON.stringify(record, null, 2),
        contentType: 'application/json'
      });
      for (const leg of record.legs)
        console.log(`cold-burst ${leg.round} ${leg.route}:${leg.leg} ready=${leg.readyMs} budget=${leg.budgetMs}`);
      await Promise.allSettled(contexts.map((context) => context.close()));
    }

    const overBudget = record.legs
      .filter((leg) => leg.round === 'first' && leg.overBudget)
      .map((leg) => {
        const warm = record.legs.find((l) => l.round === 'second' && l.route === leg.route && l.leg === leg.leg);
        return `${leg.route}:${leg.leg} ready=${leg.readyMs} ms budget=${leg.budgetMs} ms (second round ready=${warm?.readyMs ?? null} ms)${leg.error ? ` — ${leg.error}` : ''}`;
      });
    expect(overBudget, `First-round legs over budget at K=${K}:\n${overBudget.join('\n')}`).toEqual([]);
  });
});

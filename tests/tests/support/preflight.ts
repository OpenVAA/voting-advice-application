import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';

/**
 * E2E SERVED-APPLICATION PREFLIGHT.
 *
 * Asserts that whatever is listening on the port the specs are about to drive is THIS checkout's Vite dev server — not a sibling checkout, not a container, not a stale server from another branch. A false green produced by a foreign server is undetectable after the fact, which is why this runs before any spec body.
 *
 * The assertion is composite:
 *
 *   (a) LIVENESS — the base URL answers 2xx after following redirects. Polled, because a just-started dev server needs a few seconds. Following
 *       redirects matters: a foreign checkout was measured answering `301 -> /sv/`
 *       with an empty body, which any content check would have read as "nothing to disagree with".
 *
 *   (b) IDENTITY (load-bearing) — two measurements, both required:
 *
 *         (b1) a GET of Vite's `/@fs` endpoint plus the ABSOLUTE on-disk path of this checkout's root layout returns exactly 200. Only a Vite dev server whose `server.fs.allow` list covers this working tree will serve it; a server rooted elsewhere answers 403 (measured).
 *
 *         (b2) the ABSOLUTE module root the serving checkout emits into its own HTML — `/@fs<root>/.svelte-kit/…`, extracted by {@link extractServedModuleRoot} — equals this checkout's frontend root. Absolute filesystem paths cannot collide between checkouts, so this is what makes (b) an identity assertion rather than a willingness-to-serve one.
 *
 *       Evaluated ONCE — never polled (see `assertServedApp`).
 *
 *       (b2) replaced an earlier form that required the `/@fs` PROBE BODY to echo the probed absolute path back in Vite's `__vite__createHotContext(…)` preamble. Vite 6.4.1 still emits the preamble, but with a ROOT-RELATIVE id (`"/src/routes/+layout.svelte"`) for any module inside the Vite root — and the probe target necessarily is inside it, because SvelteKit's `server.fs.allow` excludes everything above `apps/frontend`. That made the old assertion unsatisfiable against a CORRECT checkout. The absolute-path property it was buying is preserved by reading it from the served HTML, which this Vite version still emits in absolute `/@fs` form. Relaxing (b) to accept the relative id would NOT have preserved it: a different checkout of this same repo emits a byte-identical relative id.
 *
 *   (c) TITLE SANITY — the served `<title>` has one of the application's own shapes, built from this checkout's message catalogue: a bare `appName` (the root layout's title), `<page title> – <appName>` with a non-empty page title (`MainContent` and `SingleCardContent`), or `<appName> – <maintenance title>` (the root layout under maintenance), where `appName` is any locale's `dynamic.appName` and the maintenance title any locale's `maintenance.title`. Explicitly subordinate to (b): a six-line adversary can serve a byte-identical title, and one was measured doing exactly that. Skipped when the document carries no title, because backend translationOverrides can legitimately replace it.
 *
 * Nothing here is hardcoded to a machine: the repo root is derived by the caller and every compared value is read from this checkout at runtime. CI's checkout path differs from any developer's, so a baked-in absolute path would fail in CI outright.
 */

/**
 * The repo-relative path of the file clause (b) probes.
 *
 * Repo-relative and nothing more: the absolute path is composed at runtime as `path.join(repoRoot, PROBE_RELATIVE_PATH)`.
 *
 * The path is load-bearing and was chosen by measurement, not by taste.
 * SvelteKit REPLACES Vite's default `server.fs.allow` list with six entries of its own, and the repo root is NOT among them: `/@fs<root>/package.json`,
 * `/yarn.lock`, `/.git/HEAD` and `/packages/**` all return 403 from OUR OWN
 * server. `apps/frontend/src/routes` is inside the allow list because it is SvelteKit's `kit.files.routes`, and `+layout.svelte` is a committed source file that cannot vanish (the app has no routes without it). Substituting a "more obvious" root marker would make the preflight fail against a correct checkout and block every E2E run in the repo.
 */
export const PROBE_RELATIVE_PATH = 'apps/frontend/src/routes/+layout.svelte';

/**
 * The repo-relative root of the frontend workspace — the Vite root, and therefore the prefix SvelteKit emits as `/@fs<root>/.svelte-kit/…` into the served HTML.
 *
 * Clause (b2) compares the served module root against `path.join(repoRoot, FRONTEND_RELATIVE_ROOT)`. Repo-relative for the same reason {@link PROBE_RELATIVE_PATH} is: CI's checkout path differs from any developer's, so a baked-in absolute path would fail in CI outright.
 */
export const FRONTEND_RELATIVE_ROOT = 'apps/frontend';

/** Inputs to {@link assertServedApp}. */
export type PreflightOptions = {
  /**
   * The exact base URL the specs will use, read from the Playwright config — never recomputed, and never rewritten. In particular the host string must be passed through verbatim: under a wildcard shadow-bind (measured on macOS with a container holding `*:<port>`) `localhost` and the numeric loopback address reach DIFFERENT servers, so normalising one to the other would validate a server the specs never touch.
   */
  baseURL: string;
  /** Absolute path of this checkout's root, derived at runtime by the caller. */
  repoRoot: string;
  /** Ceiling for the clause (a) liveness poll. */
  deadlineMs: number;
  /** Interval between liveness attempts. Defaults to {@link DEFAULT_POLL_INTERVAL_MS}. */
  pollIntervalMs?: number;
};

/**
 * Repo-relative location of the message catalogue clause (c) reads the app names and maintenance titles of its accepted title shapes from. Enumerated at runtime — the locale set grows, and hardcoding either the locales or the names is exactly what forbids.
 */
export const MESSAGES_RELATIVE_PATH = 'apps/frontend/messages';

/**
 * Modest enough that a locally-fast server costs ~3 polls rather than a fixed quantum, small enough not to dominate the deadline.
 */
const DEFAULT_POLL_INTERVAL_MS = 500;

/** Rendered in place of the served module root when the HTML carries no reference to one. */
const MODULE_ROOT_NOT_FOUND = '(not found)';

/**
 * First line of every failure. Fixed, because the shell wrappers and the runbook both grep for it.
 *
 * EXPORTED (review finding WR-09) so the shell wrappers can assert the literal they grep for still exists here. `tests/scripts/e2e-run.sh` previously bound itself to this string through a comment alone, which meant a rename here and a stale copy there would agree on "0 preflight failures" forever.
 */
export const FAILURE_HEADLINE = 'E2E PREFLIGHT FAILED';

/**
 * Printed exactly once, on success. Fixed for the same reason as {@link FAILURE_HEADLINE}, and load-bearing for a different one.
 *
 * reason (review finding WR-09): the wrappers' "preflight-confirmed" verdict was an ABSENCE check — `grep -c 'E2E PREFLIGHT FAILED' == 0`. Three different states produce that zero: the preflight passed, the preflight never executed, or the two copies of the literal drifted apart. All three were recorded identically, and the determinism ledger's evidentiary claim ("each confirmed by the served-app preflight") rested on it. Success was previously silent — this function emitted no output at all on the happy path — so a POSITIVE confirmation was not merely absent, it was impossible. It is now emitted, and the wrappers require `successes >= 1 && failures == 0`.
 */
export const SUCCESS_HEADLINE = 'E2E PREFLIGHT OK';

/** What clause (a) observed on the attempt that finally answered 2xx. */
type Liveness = {
  status: number;
  /** `res.url` — the FINAL url after redirects, which the failure message reports. */
  finalURL: string;
  body: string;
};

/** Result of the clause (a) poll: either a live 2xx response, or why there wasn't one. */
type LivenessOutcome = { live: Liveness } | { live: null; lastStatus: number | null; lastError: string | null };

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Clause (a). Polls until something answers 2xx or the deadline elapses.
 *
 * A thrown fetch (connection refused while the dev server is still booting) is a failed attempt, not a crash — that race is the whole reason this polls.
 */
async function pollForLiveness(baseURL: string, deadlineMs: number, pollIntervalMs: number): Promise<LivenessOutcome> {
  const giveUpAt = Date.now() + deadlineMs;
  let lastStatus: number | null;
  let lastError: string | null;

  for (;;) {
    try {
      const res = await fetch(baseURL, { redirect: 'follow' });
      const body = await res.text();
      lastStatus = res.status;
      lastError = null;
      if (res.ok) return { live: { status: res.status, finalURL: res.url, body } };
    } catch (e) {
      lastStatus = null;
      lastError = e instanceof Error ? e.message : String(e);
    }
    if (Date.now() + pollIntervalMs >= giveUpAt) return { live: null, lastStatus, lastError };
    await sleep(pollIntervalMs);
  }
}

/** The separator the application's title shapes join their parts with: U+2013 with a space on each side. */
const TITLE_SEPARATOR = ' – ';

/**
 * Reads one non-empty string at `<locale>/<file>` → `.<group>.<key>` for every locale of this checkout's message catalogue.
 *
 * The keys are NESTED: `dynamic.json` holds `.dynamic.appName`, and a top-level `.appName` read returns undefined for every locale. Locales are enumerated from the directory rather than listed, and a locale whose file is missing or whose value is not a non-empty string is skipped rather than thrown on — a broken catalogue entry must not take down a run.
 */
function readCatalogueValues(repoRoot: string, file: string, group: string, key: string): Set<string> {
  const values = new Set<string>();
  const messagesDir = path.join(repoRoot, MESSAGES_RELATIVE_PATH);
  let locales: Array<string>;
  try {
    locales = fs.readdirSync(messagesDir);
  } catch {
    return values;
  }
  for (const locale of locales) {
    try {
      const raw = fs.readFileSync(path.join(messagesDir, locale, file), 'utf8');
      const parsed = JSON.parse(raw) as Record<string, Record<string, unknown> | undefined>;
      const value = parsed[group] === undefined ? undefined : parsed[group][key];
      if (typeof value === 'string' && value.trim().length > 0) values.add(value.trim());
    } catch {
      // Missing or unparsable locale file — skip it.
    }
  }
  return values;
}

/** Every locale's `dynamic.appName`. */
function readAppNames(repoRoot: string): Set<string> {
  return readCatalogueValues(repoRoot, 'dynamic.json', 'dynamic', 'appName');
}

/** Every locale's `maintenance.title`. */
function readMaintenanceTitles(repoRoot: string): Set<string> {
  return readCatalogueValues(repoRoot, 'maintenance.json', 'maintenance', 'title');
}

/**
 * Whether `title` has one of the application's own shapes (see clause (c) in the module header): a bare app name, `<page title> – <appName>` with a non-empty page title, or `<appName> – <maintenance title>`.
 */
function isOwnTitle(title: string, appNames: Set<string>, maintenanceTitles: Set<string>): boolean {
  if (appNames.has(title)) return true;
  for (const appName of appNames) {
    const suffix = `${TITLE_SEPARATOR}${appName}`;
    if (title.endsWith(suffix) && title.slice(0, -suffix.length).trim().length > 0) return true;
    for (const maintenanceTitle of maintenanceTitles) {
      if (title === `${appName}${TITLE_SEPARATOR}${maintenanceTitle}`) return true;
    }
  }
  return false;
}

/** Extracts `<title>` from served HTML. `null` means the document has none — clause (c) then skips. */
function extractTitle(html: string): string | null {
  const match = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  if (!match) return null;
  const title = match[1].trim();
  return title.length > 0 ? title : null;
}

/**
 * Extracts the absolute root of the checkout that actually served the HTML, from the `/@fs…/.svelte-kit/…` module reference SvelteKit emits into the document.
 *
 * This is the single most diagnostic line in a failure ("the server that answered is rooted at /opt/frontend"). It costs nothing — the HTML was already fetched for clause (a) — and it must degrade rather than throw: a minimal adversary has no `.svelte-kit` at all.
 */
function extractServedModuleRoot(html: string): string {
  const match = /\/@fs([^"']*?)\/\.svelte-kit/.exec(html);
  return match ? match[1] : MODULE_ROOT_NOT_FOUND;
}

/** What the server that answered actually looked like — reported back to the operator on failure. */
type Observed = {
  status: number | null;
  finalURL: string | null;
  title: string | null;
  servedModuleRoot: string;
};

/**
 * Best-effort identification of whatever holds the port. Returns `null` on ANY error, which omits one line of decoration and nothing else.
 *
 * `execFileSync` with an argv array, never its shell-interpolating sibling: the port is interpolated into an argument, and a shell-free call has no injection surface even if `baseURL` were attacker-influenced. `-sTCP:LISTEN` is required — without it the output also lists ESTABLISHED client sockets and becomes noise. The timeout exists because `lsof` can block (a stale network mount, for instance) and a hung diagnostic must never outlive the failure it decorates.
 */
function findListeningProcess(port: string): string | null {
  try {
    const output = execFileSync('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN'], {
      encoding: 'utf8',
      timeout: 5000
    }).trim();
    return output.length > 0 ? output : null;
  } catch {
    // No lsof on this platform, nothing listening, or the call timed out. All three degrade to omitting the section — never to masking the real reason.
    return null;
  }
}

/**
 * Builds the operator-facing failure block.
 *
 * Front-loaded on purpose: Playwright appends a source code frame and a stack trace immediately after this text, and the operator reads roughly the first ten lines. The reason and both remedies therefore live in the message body rather than in a trailing hint.
 *
 * Interpolates ONLY the extracted title, the extracted module root, the HTTP status, the final URL, the port, the repo root, and the `lsof` output. Never the raw response body — a hostile or merely enormous foreign response would otherwise be dumped into CI logs — and never any `process.env` value.
 *
 * Localisation does not apply: this is developer-facing tooling output, not application UI, so the project's localisation rule is not in scope here.
 */
function buildFailureMessage(args: {
  reason: string;
  port: string;
  baseURL: string;
  repoRoot: string;
  observed: Observed;
}): string {
  const { observed } = args;
  const observedLine = [
    observed.status === null ? 'no response' : `HTTP ${observed.status}`,
    ` -> ${observed.finalURL ?? args.baseURL}`,
    `; <title>${observed.title ?? '(none)'}</title>`,
    `; served module root: ${observed.servedModuleRoot}`
  ].join('');

  const lines = [
    `${FAILURE_HEADLINE} — the server on port ${args.port} is not this checkout's dev server.`,
    `  reason:            ${args.reason}`,
    `  expected port:     ${args.port} (${args.baseURL})`,
    `  expected checkout: ${args.repoRoot}`,
    `  observed:          ${observedLine}`
  ];

  const listening = findListeningProcess(args.port);
  if (listening !== null) {
    lines.push('  listening process:');
    for (const line of listening.split('\n')) lines.push(`    ${line}`);
  }

  lines.push(
    '  remedies:',
    `    - stop the other server occupying port ${args.port}, then start this repo's \`yarn dev\`; or`,
    '    - re-run with FRONTEND_PORT=<port your server is actually on>'
  );

  return lines.join('\n');
}

/**
 * Failure of the preflight itself rather than of the server under test.
 *
 * Deliberately worded so it cannot be misread as "the server is foreign": if the probe target is not on disk, the guard is broken and must say so. This is the difference between a guard that fails correctly and one that fails confusingly.
 */
function buildBrokenPreflightMessage(args: { probeAbsolutePath: string; repoRoot: string }): string {
  return [
    `${FAILURE_HEADLINE} — the preflight itself is broken; this says nothing about the server.`,
    `  reason:            its probe target is not on disk: ${args.probeAbsolutePath}`,
    `  expected checkout: ${args.repoRoot}`,
    '  fix:               restore the file, or update PROBE_RELATIVE_PATH in tests/tests/support/preflight.ts'
  ].join('\n');
}

/**
 * Asserts that the application served at `baseURL` came from `repoRoot`.
 *
 * Resolves on success; throws an `Error` carrying the operator-facing failure block on any failing clause. The caller (Playwright's global setup) lets the throw propagate: that aborts the run with exit code 1 before any spec body executes, which is exactly what "cannot be skipped" means here.
 */
export async function assertServedApp(options: PreflightOptions): Promise<void> {
  const { baseURL, repoRoot, deadlineMs } = options;
  const pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;

  // Parse rather than string-slice: a malformed base URL is rejected here by the URL parser instead of silently producing a nonsense port downstream.
  const port = new URL(baseURL).port;
  const probeAbsolutePath = path.join(repoRoot, PROBE_RELATIVE_PATH);
  const origin = baseURL.replace(/\/+$/, '');

  const observed: Observed = { status: null, finalURL: null, title: null, servedModuleRoot: MODULE_ROOT_NOT_FOUND };

  function fail(reason: string): never {
    throw new Error(buildFailureMessage({ reason, port, baseURL, repoRoot, observed }));
  }

  // --- On-disk sanity, BEFORE any network work --------------------------------
  //
  // If the file clause (b) probes is not in this working tree, the preflight is broken and every server would "fail" it. Say that, do not blame the server.
  if (!fs.existsSync(probeAbsolutePath)) {
    throw new Error(buildBrokenPreflightMessage({ probeAbsolutePath, repoRoot }));
  }

  // --- Clause (a): liveness, polled ------------------------------------------
  const outcome = await pollForLiveness(baseURL, deadlineMs, pollIntervalMs);
  if (!outcome.live) {
    observed.status = outcome.lastStatus;
    const lastSeen =
      outcome.lastStatus !== null
        ? `last response was HTTP ${outcome.lastStatus}`
        : `nothing accepted a connection (${outcome.lastError ?? 'no response'})`;
    fail(`nothing answered 2xx on port ${port} within ${Math.round(deadlineMs / 1000)}s — ${lastSeen}`);
  }

  // Everything the failure message reports about the server comes from this one response: the FINAL url after redirects (which closes the measured `301 -> /sv/` empty-body hole), the title, and the serving checkout's own module root. The raw body itself is never reported — only these extracts.
  observed.status = outcome.live.status;
  observed.finalURL = outcome.live.finalURL;
  observed.title = extractTitle(outcome.live.body);
  observed.servedModuleRoot = extractServedModuleRoot(outcome.live.body);

  // --- Clause (b): identity, evaluated EXACTLY ONCE ---------------------------
  //
  // Never inside the poll. Clause (b) is deterministic given a live server (sub-millisecond, measured), so retrying it would convert a fast, correct identity failure into a full-deadline stall before the identical failure.
  const probeURL = `${origin}/@fs${probeAbsolutePath}`;
  const probe = await fetch(probeURL);
  // Strictly 200. A not-equal-to-404 comparison would be wrong: a foreign server whose serving root lies elsewhere answers 403, measured.
  if (probe.status !== 200) {
    fail(
      `the listener is not this checkout's Vite dev server (GET ${probeURL} returned ${probe.status}, expected 200)`
    );
  }
  // Clause (b2) — the ABSOLUTE identity assertion. `probe.status === 200` above proves only that SOME Vite server's fs.allow list covers this path; another checkout of this same repo satisfies it too. The absolute module root the serving checkout emits into its own HTML is what cannot collide between checkouts, so that is what identity is asserted on.
  //
  // Read from the HTML rather than from the probe body deliberately: Vite 6.4.1 emits a ROOT-RELATIVE id in the probe body's HMR preamble for any module inside the Vite root, and the probe target is necessarily inside it (see the module header). The HTML's `/@fs<root>/.svelte-kit/…` reference is still absolute, so the property survives the Vite change intact.
  const expectedModuleRoot = path.join(repoRoot, FRONTEND_RELATIVE_ROOT);
  if (observed.servedModuleRoot === MODULE_ROOT_NOT_FOUND) {
    // Fail CLOSED. A minimal adversary has no `.svelte-kit` at all, so a missing module root is the signature of exactly the server this clause exists to reject — never a reason to skip the assertion.
    fail(
      `the server answered 200 for ${probeURL} but its HTML emitted no absolute /@fs module root, ` +
        'so this checkout could not be identified as the one serving it (a foreign or minimal server, ' +
        'or a Vite version that no longer emits absolute /@fs references in the document)'
    );
  }
  if (path.resolve(observed.servedModuleRoot) !== path.resolve(expectedModuleRoot)) {
    fail(
      `the server on port ${port} is rooted at a DIFFERENT checkout — it serves modules from ` +
        `${observed.servedModuleRoot}, but this working tree's frontend root is ${expectedModuleRoot}`
    );
  }

  // --- Clause (c): title sanity, subordinate to (b) ---------------------------
  //
  // A sanity check, never the proof: the staged adversary of the negative control PASSES this clause with a byte-identical title and is caught by clause (b) alone. Absence of a title is NOT a failure — backend translationOverrides can legitimately replace it.
  if (observed.title !== null) {
    const appNames = readAppNames(repoRoot);
    if (appNames.size > 0 && !isOwnTitle(observed.title, appNames, readMaintenanceTitles(repoRoot))) {
      fail(
        `the served <title> "${observed.title}" has none of the application's title shapes built from the ` +
          `app names and maintenance titles in this checkout's message catalogue (${MESSAGES_RELATIVE_PATH})`
      );
    }
  }

  // POSITIVE confirmation, on stdout, exactly once per Playwright invocation (this runs from globalSetup). Without it "the preflight passed" and "the preflight never ran" are indistinguishable to any caller reading the run's output — see SUCCESS_HEADLINE. The served module root is carried because it is the single most diagnostic fact the preflight learned: it names the checkout that answered.
  console.log(`${SUCCESS_HEADLINE} ${observed.servedModuleRoot} (verified against ${repoRoot})`);
}

/**
 * The server's memo of the project each host serves, as `project_for_host` answers it.
 *
 * It maps hosts to project ids and holds no project data. Every piece of its state is held per host, keyed by the host normalised as the database normalises it, so one host's answer, age or pending read is never answered to another.
 *
 * A host that serves a project is kept 60 s; after that the old answer is served at once while one background read refreshes it, and a failed refresh keeps the last good answer. A host that serves no project is kept 10 s and then read again before it is answered, so a host just verified is served within 10 s. A host turned unverified, or whose project was archived, stops being served within the 60 s window. Every read is bounded at 2 s and its signal aborted when it overruns; a host whose first read fails or overruns is answered `'unavailable'` and nothing is kept for it. At most 1024 hosts are held, the oldest dropped first, and one read per host runs at a time.
 */
import { log } from '@openvaa/app-shared';
import { createSupabaseAnonClient, readProjectForHost } from '#lib/api/dataProvider.ts';
import { normaliseHost } from './hostName';

/** What the memo answers for a host: the project it serves, `null` for none, or `'unavailable'` when the host's first read failed. */
export type HostProjectAnswer = string | null | 'unavailable';

/** A source of the project each host serves. */
export type HostProjectSource = {
  /**
   * The project a host serves. Never rejects.
   * @param host - The host as the request carries it, possibly with a port.
   * @returns The project's id, `null` when the host serves no project, or `'unavailable'` when no answer could be read for it.
   */
  resolve(host: string): Promise<HostProjectAnswer>;
};

/** The options of {@link createHostProjectSource}. */
export type HostProjectSourceOptions = {
  /** Read the project one host serves, abandoning the read when `signal` aborts. */
  read: (host: string, signal: AbortSignal) => Promise<string | null>;
  /** The clock, in milliseconds. Default: `Date.now`. */
  now?: () => number;
  /** How long a host that serves a project is answered before it is refreshed. Default: 60 s. */
  positiveMaxAgeMs?: number;
  /** How long a host that serves no project is answered before it is read again. Default: 10 s. */
  negativeMaxAgeMs?: number;
  /** How many hosts are held at most. Default: 1024. */
  maxEntries?: number;
  /** How long one read may run, the first read of a host included, before it is abandoned. Default: 2 s. */
  firstReadTimeoutMs?: number;
};

/** The memo's state of one host. */
type Entry = {
  /** The last answer read for the host; `undefined` until a read has succeeded. */
  value: string | null | undefined;
  /** When the last successful read settled. */
  fetchedAt: number;
  /** The host's pending read, shared by every caller that asks while it runs. */
  inFlight?: Promise<void>;
};

/**
 * Create a host-keyed, bounded memo of the project each host serves.
 * @param options - The read, the clock, the windows, the cap and the read's bound.
 * @returns The source whose `resolve(host)` answers that host's project.
 */
export function createHostProjectSource({
  read,
  now = Date.now,
  positiveMaxAgeMs = 60_000,
  negativeMaxAgeMs = 10_000,
  maxEntries = 1024,
  firstReadTimeoutMs = 2_000
}: HostProjectSourceOptions): HostProjectSource {
  const entries = new Map<string, Entry>();
  let failing = false;

  /** Hold `entry` under `key` as the newest entry, dropping the oldest beyond the cap. */
  function hold(key: string, entry: Entry): void {
    entries.delete(key);
    entries.set(key, entry);
    while (entries.size > maxEntries) {
      const oldest = entries.keys().next().value;
      if (oldest === undefined) break;
      entries.delete(oldest);
    }
  }

  /** Read one host's project, rejecting once the read has run for `firstReadTimeoutMs` and aborting its signal then. */
  function boundedRead(host: string): Promise<string | null> {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const overrun = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error(`the read did not settle within ${firstReadTimeoutMs} ms`));
      }, firstReadTimeoutMs);
    });
    return Promise.race([Promise.resolve().then(() => read(host, controller.signal)), overrun]).finally(() =>
      clearTimeout(timer)
    );
  }

  /** Start the host's read unless one is running, and settle it into the entry. */
  function refresh(key: string, entry: Entry): Promise<void> {
    entry.inFlight ??= boundedRead(key)
      .then((value) => {
        entry.value = value;
        entry.fetchedAt = now();
        failing = false;
        if (entries.get(key) === entry) hold(key, entry);
      })
      .catch((e: unknown) => {
        // The host is attacker-chosen, so it is not logged; a run of failures is logged once.
        if (!failing) log.warn('Reading the project a host serves failed', { err: e });
        failing = true;
        if (entry.value === undefined && entries.get(key) === entry) entries.delete(key);
      })
      .finally(() => {
        entry.inFlight = undefined;
      });
    return entry.inFlight;
  }

  return {
    async resolve(host) {
      const key = normaliseHost(host);
      let entry = entries.get(key);
      if (!entry) {
        entry = { value: undefined, fetchedAt: Number.NEGATIVE_INFINITY };
        hold(key, entry);
      }
      const age = now() - entry.fetchedAt;
      if (entry.value === undefined || (entry.value === null && age >= negativeMaxAgeMs)) await refresh(key, entry);
      else if (entry.value !== null && age >= positiveMaxAgeMs) void refresh(key, entry);
      return entry.value === undefined ? 'unavailable' : entry.value;
    }
  };
}

/**
 * A `fetch` whose every request is also abandoned when `signal` aborts.
 * @param base - The `fetch` to call.
 * @param signal - The signal to add to each request's own.
 * @returns The bound `fetch`.
 */
function withSignal(base: typeof fetch, signal: AbortSignal): typeof fetch {
  return (input, init) =>
    base(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, signal]) : signal });
}

/** This server's memo of the project each host serves, read through the anonymous client. */
export const hostProjects: HostProjectSource = createHostProjectSource({
  read: (host, signal) =>
    readProjectForHost(createSupabaseAnonClient({ fetch: withSignal(fetch, signal) }), host, signal)
});

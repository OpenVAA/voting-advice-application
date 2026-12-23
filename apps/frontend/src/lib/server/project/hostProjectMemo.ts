/**
 * The server's memo of the project each host serves, as `project_for_host` answers it.
 *
 * It maps hosts to project ids and holds no project data. Every piece of its state is held per host, keyed by the host normalised as the database normalises it, so one host's answer, age or pending read is never answered to another.
 *
 * A host that serves a project is kept 60 s; after that the old answer is served at once while one background read refreshes it. An answer 120 s old is read again before it is used, so a request waits for that read. A failed read keeps the last good answer. A host that serves no project is kept 10 s and then read again before it is answered, so a host just verified is served within 10 s. A host turned unverified, or whose project was archived, stops being served within 120 s while the database can be read. Every read is bounded at 2 s and its signal aborted when it overruns; a host whose first read fails or overruns is answered `unavailable` and nothing is kept for it. At most 1024 hosts are held; beyond that the oldest host that serves no project is dropped first, so requests for made-up hosts do not push out the hosts of real projects while any other host is held. One read per host runs at a time.
 */
import { log } from '@openvaa/app-shared';
import { createSupabaseAnonClient, readProjectForHost } from '#lib/api/dataProvider.ts';
import { boundedRead } from '#lib/server/memo/boundedRead.ts';
import { normaliseHost } from './hostName';

/** What the memo answers for a host: the project it serves, `none` when it serves no project, or `unavailable` when no answer could be read for it. */
export type HostProjectAnswer = { type: 'project'; projectId: string } | { type: 'none' } | { type: 'unavailable' };

/** A source of the project each host serves. */
export type HostProjectSource = {
  /**
   * The project a host serves. Never rejects.
   * @param host - The host as the request carries it, possibly with a port.
   * @returns The project, `none` when the host serves no project, or `unavailable` when no answer could be read for it.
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
  /** How old the answer of a host that serves a project may be before a request waits for a new read. Default: 120 s. */
  staleMaxAgeMs?: number;
  /** How long a host that serves no project is answered before it is read again. Default: 10 s. */
  negativeMaxAgeMs?: number;
  /** How many hosts are held at most. Default: 1024. */
  maxEntries?: number;
  /** How long one read may run before it is abandoned. Default: 2 s. */
  readTimeoutMs?: number;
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
 * The answer for an entry's value.
 * @param value - The last answer read for the host.
 * @returns The answer.
 */
function answerOf(value: Entry['value']): HostProjectAnswer {
  if (value === undefined) return { type: 'unavailable' };
  return value === null ? { type: 'none' } : { type: 'project', projectId: value };
}

/**
 * Create a host-keyed, bounded memo of the project each host serves.
 * @param options - The read, the clock, the windows, the cap and the read's bound.
 * @returns The source whose `resolve(host)` answers that host's project.
 */
export function createHostProjectSource({
  read,
  now = Date.now,
  positiveMaxAgeMs = 60_000,
  staleMaxAgeMs = 120_000,
  negativeMaxAgeMs = 10_000,
  maxEntries = 1024,
  readTimeoutMs = 2_000
}: HostProjectSourceOptions): HostProjectSource {
  const entries = new Map<string, Entry>();
  let failing = false;

  /** Hold `entry` under `key` as the newest entry, dropping one entry for each beyond the cap. */
  function hold(key: string, entry: Entry): void {
    entries.delete(key);
    entries.set(key, entry);
    while (entries.size > maxEntries) {
      const dropped = keyToDrop(key);
      if (dropped === undefined) break;
      entries.delete(dropped);
    }
  }

  /** The oldest entry other than `held` that holds no project, or the oldest entry of all when every other one holds a project. */
  function keyToDrop(held: string): string | undefined {
    for (const [key, { value }] of entries) if (key !== held && typeof value !== 'string') return key;
    return entries.keys().next().value;
  }

  /** Start the host's read unless one is running, and settle it into the entry. */
  function refresh(key: string, entry: Entry): Promise<void> {
    entry.inFlight ??= boundedRead((signal) => read(key, signal), readTimeoutMs)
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
      const waitAgeMs = entry.value === null ? negativeMaxAgeMs : staleMaxAgeMs;
      if (entry.value === undefined || age >= waitAgeMs) await refresh(key, entry);
      else if (entry.value !== null && age >= positiveMaxAgeMs) void refresh(key, entry);
      return answerOf(entry.value);
    }
  };
}

/** This server's memo of the project each host serves, read through the anonymous client. */
export const hostProjects: HostProjectSource = createHostProjectSource({
  read: (host, signal) => readProjectForHost(createSupabaseAnonClient({ fetch }), host, signal)
});

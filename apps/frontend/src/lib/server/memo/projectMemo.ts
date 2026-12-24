/**
 * A memo of one value per project, for a value the server reads often and that rarely changes.
 *
 * One process may serve requests of several projects, so every piece of the memo's state is held per project: one project's value, age or pending read is never answered to another.
 *
 * A project's value is read at most once per window. The first call for a project waits for its first read up to a bound, later calls answer the held value at once and refresh it in the background, and a failed refresh keeps the last good value. Each read is itself bounded and aborted when it overruns, so the next call starts a new read instead of joining a hung one, and after a failed read the project is not read again until the retry backoff has passed.
 */
import { log } from '@openvaa/app-shared';
import { boundedRead } from './boundedRead';

/** A memo of one value per project. */
export interface ProjectMemo<TValue> {
  /**
   * The project's value. Never rejects.
   * @param projectId - The project.
   * @returns The last value read, or `undefined` while none has ever been read for the project.
   */
  get(projectId: string): Promise<TValue | undefined>;
  /**
   * Drop a project's entry, so its next call reads again.
   * @param projectId - The project.
   */
  forget(projectId: string): void;
}

/** The options of {@link createProjectMemo}. */
export interface ProjectMemoOptions<TValue> {
  /** Read one project's value, abandoning the read when `signal` aborts. */
  read: (projectId: string, signal: AbortSignal) => Promise<TValue>;
  /** The clock, in milliseconds. */
  now: () => number;
  /** How long a read value is used before it is refreshed. */
  maxAgeMs: number;
  /** How long a call waits for the project's first read. The read goes on after it, and its late answer serves the next call. */
  firstReadTimeoutMs: number;
  /** How long one read may run before it is abandoned and treated as failed. */
  readTimeoutMs: number;
  /** How long after a failed read the project is not read again. Default: 0, the next call reads. */
  retryBackoffMs?: number;
  /** The message logged, with the error and the project, for the first failure of a run of failures. */
  failureMessage: string;
}

/** The memo's state of one project. */
interface Entry<TValue> {
  /** The last value read for the project. */
  value?: TValue;
  /** When the last successful read settled. */
  fetchedAt: number;
  /** The project's pending read, shared by every caller that asks while it runs. */
  inFlight?: Promise<void>;
  /** Whether the last read failed, so a run of failures is logged once. */
  failing: boolean;
  /** When the last failed read settled. */
  failedAt: number;
}

/**
 * Create a project-keyed memo.
 * @param options - The read, the clock, the window, the bounds and the failure message.
 * @returns The memo.
 */
export function createProjectMemo<TValue>({
  read,
  now,
  maxAgeMs,
  firstReadTimeoutMs,
  readTimeoutMs,
  retryBackoffMs = 0,
  failureMessage
}: ProjectMemoOptions<TValue>): ProjectMemo<TValue> {
  const entries = new Map<string, Entry<TValue>>();

  function entryOf(projectId: string): Entry<TValue> {
    let entry = entries.get(projectId);
    if (!entry) {
      entry = { fetchedAt: Number.NEGATIVE_INFINITY, failing: false, failedAt: Number.NEGATIVE_INFINITY };
      entries.set(projectId, entry);
    }
    return entry;
  }

  function refresh(projectId: string, entry: Entry<TValue>): Promise<void> {
    entry.inFlight ??= boundedRead((signal) => read(projectId, signal), readTimeoutMs)
      .then((value) => {
        entry.value = value;
        entry.fetchedAt = now();
        entry.failing = false;
      })
      .catch((e: unknown) => {
        if (!entry.failing) log.warn(failureMessage, { err: e, projectId });
        entry.failing = true;
        entry.failedAt = now();
      })
      .finally(() => {
        entry.inFlight = undefined;
      });
    return entry.inFlight;
  }

  async function firstRead(projectId: string, entry: Entry<TValue>): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, firstReadTimeoutMs);
    });
    try {
      await Promise.race([refresh(projectId, entry), timeout]);
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async get(projectId) {
      const entry = entryOf(projectId);
      if (entry.failing && now() - entry.failedAt < retryBackoffMs) return entry.value;
      if (entry.fetchedAt === Number.NEGATIVE_INFINITY) await firstRead(projectId, entry);
      else if (now() - entry.fetchedAt >= maxAgeMs) void refresh(projectId, entry);
      return entry.value;
    },
    forget(projectId) {
      entries.delete(projectId);
    }
  };
}

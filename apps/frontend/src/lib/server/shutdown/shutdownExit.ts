/**
 * The bounded exit of a production server after its drain.
 *
 * adapter-node never exits the process itself. Once its drain is over, which closes every connection at `SHUTDOWN_TIMEOUT` at the latest, it emits `sveltekit:shutdown` and relies on the event loop running empty. A process whose loop empties exits by itself. One held by work that outlived the drain, such as a render still waiting on the database, would otherwise run until its container is killed, losing the analytics shutdown flush with it.
 */
import { setTimeout as nodeSetTimeout } from 'node:timers';
import { log } from '@openvaa/app-shared';
import { SHUTDOWN_EVENT } from './shutdownLog';
import { FORWARD_TIMEOUT_MS } from '../analytics/providers/posthog';
import type { SignalTarget } from './shutdownLog';

/**
 * How long a process may stay alive after its drain before it is exited: the analytics forward timeout plus one second, so the analytics shutdown flush, which forwards everything still queued in one request, completes or times out first. It stays under the 15 seconds the frontend service's stop timeout keeps after `SHUTDOWN_TIMEOUT`.
 */
export const SHUTDOWN_EXIT_GRACE_MS = FORWARD_TIMEOUT_MS + 1000;

/**
 * Exit the process `SHUTDOWN_EXIT_GRACE_MS` after the target emits `sveltekit:shutdown`, if it is still running then.
 *
 * The listener is attached with `once`, so a second event arms nothing. The timer is `unref()`'d, so it never keeps the process alive by itself: a process with nothing else left exits before it fires. When it fires, one fixed warning line is written and the process exits with 0.
 *
 * @param options.target - What emits the event; the process by default.
 * @param options.setTimer - Arms the timer and returns its handle; Node's `setTimeout` by default.
 * @param options.exit - Ends the process with the given code; `process.exit` by default.
 * @param options.emit - Where the line is written; `log.warn` by default.
 */
export function registerShutdownExit({
  target = process,
  setTimer = (callback, ms) => nodeSetTimeout(callback, ms),
  exit = (code) => process.exit(code),
  emit = (message) => log.warn(message)
}: {
  target?: Pick<SignalTarget, 'once'>;
  setTimer?: (callback: () => void, ms: number) => { unref(): unknown };
  exit?: (code: number) => void;
  emit?: (message: string) => void;
} = {}): void {
  target.once(SHUTDOWN_EVENT, () => {
    setTimer(() => {
      emit(MESSAGE);
      exit(0);
    }, SHUTDOWN_EXIT_GRACE_MS).unref();
  });
}

/** The message the line is written with. */
const MESSAGE = 'The server is still running after its drain and its exit grace, so it exits now.';

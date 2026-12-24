/**
 * Run a read that is abandoned when it takes too long: once it has run for `timeoutMs`, its signal is aborted and the returned promise rejects.
 * @param read - The read, given the signal that abandons it. A synchronous throw rejects the returned promise.
 * @param timeoutMs - How long the read may run, in milliseconds.
 * @returns The read's answer.
 */
export function boundedRead<TValue>(
  read: (signal: AbortSignal) => Promise<TValue>,
  timeoutMs: number
): Promise<TValue> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const overrun = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error(`the read did not settle within ${timeoutMs} ms`));
    }, timeoutMs);
  });
  return Promise.race([Promise.resolve().then(() => read(controller.signal)), overrun]).finally(() =>
    clearTimeout(timer)
  );
}

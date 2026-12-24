/**
 * Run every step of a teardown, including the ones after a failure, then throw: the only error as it was thrown, or an `AggregateError` naming each failed step and its message.
 *
 * For a teardown whose steps are independent and each of which, left undone, would fail later specs in the run.
 *
 * @param label - Names the teardown in the `AggregateError` message.
 * @param steps - Each step's name and body, run in order.
 */
export async function runEveryStep(
  label: string,
  steps: ReadonlyArray<readonly [string, () => Promise<void>]>
): Promise<void> {
  const failures: Array<{ name: string; error: unknown }> = [];
  for (const [name, step] of steps) {
    try {
      await step();
    } catch (error) {
      failures.push({ name, error });
    }
  }
  if (failures.length === 1) throw failures[0].error;
  if (failures.length > 1) {
    const lines = failures.map(
      ({ name, error }) => `- ${name}: ${error instanceof Error ? error.message : String(error)}`
    );
    throw new AggregateError(
      failures.map(({ error }) => error),
      `${label}: ${failures.length} of ${steps.length} steps failed:\n${lines.join('\n')}`
    );
  }
}

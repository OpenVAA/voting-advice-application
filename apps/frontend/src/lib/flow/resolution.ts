import type { FlowAvailability, FlowIntent } from './flow.type';

/** What the helpers read of a resolution, whatever the app's own resolution adds. */
type ShownResolution<TView extends string, TCondition extends string> = {
  readonly view: TView;
  readonly unmet?: TCondition;
  readonly forwarded: boolean;
  readonly pending?: PropertyKey;
  /** Set by an app whose resolution can send the user out of the app. */
  readonly leaves?: unknown;
};

/** Whether a resolution shows the asked view itself, decided on every fact it needs. */
export function showsAsked<TView extends string, TCondition extends string>(
  resolution: ShownResolution<TView, TCondition>,
  asked: FlowIntent<TView>
): boolean {
  return resolution.view === asked.view && !resolution.forwarded && !resolution.pending && !resolution.leaves;
}

/**
 * Whether each of some intents can be opened now, as the controller's own `resolve` answers: a menu and a program read this and hold no condition of their own.
 * @param resolve - The controller's decision for one intent, over the current facts.
 */
export function availabilityOf<TView extends string, TCondition extends string, TIntent extends FlowIntent<TView>>(
  resolve: (intent: TIntent) => ShownResolution<string, TCondition>,
  intents: ReadonlyArray<TIntent>
): Array<FlowAvailability<TView, TCondition>> {
  return intents.map((intent) => {
    const resolution = resolve(intent);
    const available = showsAsked(resolution, intent);
    return { view: intent.view, available, ...(!available && resolution.unmet && { unmet: resolution.unmet }) };
  });
}

/**
 * Follows a chain of forwards to its end and fails on a loop, for a controller's exhaustive test.
 * @param resolve - The controller's decision for one intent.
 * @param keyOf - What makes two intents the same.
 * @returns The intents passed, the asked one first.
 */
export function followForwards<TIntent extends FlowIntent>(
  resolve: (intent: TIntent) => { readonly via?: TIntent },
  asked: TIntent,
  keyOf: (intent: TIntent) => string = JSON.stringify
): Array<TIntent> {
  const passed = [asked];
  const seen = new Set([keyOf(asked)]);
  for (let next = resolve(asked).via; next; next = resolve(next).via) {
    const key = keyOf(next);
    if (seen.has(key)) throw new Error(`The forwards loop: ${[...seen, key].join(' -> ')}`);
    seen.add(key);
    passed.push(next);
  }
  return passed;
}

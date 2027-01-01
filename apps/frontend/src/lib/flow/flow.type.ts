/**
 * The types both apps' view controllers are written in. A controller is one pure function over facts its caller has read: it imports no Svelte, no SvelteKit and no data reader, so every decision can be tested as a table.
 */

/** What is asked for: a view, with whatever the app's own intent adds to name it (an entity, a question). An address, a link and a program all say this and nothing else. */
export type FlowIntent<TView extends string = string> = { readonly view: TView };

/**
 * Facts of which some may not have been read yet: a member left `undefined` is unread, and the controller then decides as far as the others reach. A fact read later never takes a decision back.
 */
export type StagedFacts<TFacts> = { readonly [K in keyof TFacts]?: TFacts[K] };

/** What is shown for an intent. */
export type FlowResolution<
  TView extends string,
  TIntent extends FlowIntent,
  TCondition extends string,
  TFacts = unknown
> = {
  /** The view shown: the asked one, the one an unmet condition shows in its place, or the one the intent was forwarded to. */
  readonly view: TView;
  /** The first condition of the asked view that was not met. */
  readonly unmet?: TCondition;
  /** Whether the address changes: the resolution is of another intent than the asked one. */
  readonly forwarded: boolean;
  /** The first intent the asked one leads to, when the address changes. A server answers with this one, and the next request decides again on what it reads. */
  readonly via?: TIntent;
  /** The first fact that was not read and that the decision would have needed next. */
  readonly pending?: keyof TFacts;
};

/** One condition of a view. */
export type FlowCondition<TFacts, TView extends string, TIntent extends FlowIntent> = {
  /** Whether it is met; `undefined` while a fact it needs is not read. */
  readonly met: (facts: TFacts) => boolean | undefined;
  /** The view shown in place of the asked one until the condition is met. The asked view follows by itself. */
  readonly view?: (facts: TFacts) => TView;
  /** For a condition the user cannot meet: where the asked view leads instead. */
  readonly fallback?: TIntent;
  /** What the condition asks, in words, for a program that drives the app. */
  readonly note: string;
};

/** Whether a view can be opened now, and the condition that closes it. */
export type FlowAvailability<TView extends string, TCondition extends string> = {
  readonly view: TView;
  readonly available: boolean;
  readonly unmet?: TCondition;
};

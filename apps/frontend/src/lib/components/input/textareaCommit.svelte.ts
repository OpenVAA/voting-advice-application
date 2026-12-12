/**
 * How long, in milliseconds, typing in a textarea that commits while typing must pause before `Input` reports the text.
 */
export const TEXTAREA_COMMIT_DELAY_MS = 1000;

/**
 * The text typed into a textarea that commits while typing: a string for `textarea`, the typed locales for `textarea-multilingual`.
 */
export type TypedText = string | Partial<LocalizedString>;

/**
 * The report a pending text is made to: the `onChange` read when the text was typed.
 */
export type TextareaReport = ((value: unknown) => void) | undefined;

/**
 * The options of {@link createTextareaCommit}.
 */
export type TextareaCommitOptions = {
  /** How long typing must pause before the pending text is committed. */
  delayMs: number;
  /**
   * Take the typed text in and hand it to `report`.
   * @param typed - The text typed since the last commit.
   * @param report - The `onChange` read when the text was typed.
   */
  commit: (typed: TypedText, report: TextareaReport) => void;
};

/**
 * The pending text of a textarea that commits while typing, and the functions that change it.
 */
export type TextareaCommit = {
  /** The text typed since the last commit, which the field shows while a commit is pending, or `undefined` when none is. */
  readonly pendingText: TypedText | undefined;
  /** Whether a commit is pending. */
  readonly isPending: boolean;
  /**
   * Hold `text` as the pending text and schedule its commit, to `onChange` as given now, once typing has paused for `delayMs`. A later call replaces the pending text and restarts the pause.
   * @param text - The text typed so far.
   * @param onChange - The report the commit is made to.
   */
  type(text: TypedText, onChange: TextareaReport): void;
  /**
   * Commit the pending text at once, if there is one.
   */
  flush(): void;
};

/**
 * Create the commit-while-typing state of a textarea, to be called while the component is initialised. A pending text is committed when the component is destroyed.
 * @param options - The pause and the commit to make.
 * @returns The commit state.
 */
export function createTextareaCommit({ delayMs, commit }: TextareaCommitOptions): TextareaCommit {
  // The field shows `pendingText`; the commit reads `pending`, which a teardown reads as it is now rather than as the effect last saw it.
  let pendingText = $state<TypedText | undefined>();
  let pending: { text: TypedText; onChange: TextareaReport } | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function flush(): void {
    if (!pending) return;
    clearTimeout(timer);
    timer = undefined;
    const { text, onChange } = pending;
    pending = undefined;
    pendingText = undefined;
    commit(text, onChange);
  }

  $effect(() => () => flush());

  return {
    get pendingText() {
      return pendingText;
    },
    get isPending() {
      return pending !== undefined;
    },
    type(text: TypedText, onChange: TextareaReport): void {
      pendingText = text;
      pending = { text, onChange };
      clearTimeout(timer);
      timer = setTimeout(flush, delayMs);
    },
    flush
  };
}

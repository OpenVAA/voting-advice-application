import type { CommandFormOptions } from '#lib/commands/index.ts';
import type { TranslationKey } from '#types/index.ts';

/** What a form of the contestant page asks for, by which the page words the outcome. */
export type ContestantWrite =
  | 'saveNames'
  | 'uploadImage'
  | 'setConfirmed'
  | 'changeEmail'
  | 'detach'
  | 'removeSecondFactor'
  | 'reveal'
  | 'invite'
  | 'replaceInvitation'
  | 'createCode'
  | 'sendLink'
  | 'confirmNomination'
  | 'unconfirmNomination'
  | 'confirmAllNominations'
  | 'saveSymbol';

/** What the page says of a write that landed. */
export type ContestantAnnouncement = {
  key: TranslationKey;
  params?: Record<string, string>;
  /** Whether the write did not do all it was asked. */
  error?: boolean;
  /** `false` when the write changed nothing that the page shows. By default the page's data is read again before the announcement. */
  reload?: boolean;
};

/** What the page reads of a refused write. */
export type ContestantWriteFailure = {
  type: string;
  reason?: unknown;
  outcome?: string;
  errors?: ReadonlyArray<{ code: string }>;
};

/**
 * Gives a form of the contestant page its Command. The page tells the outcome and reads its data again.
 * @param write - What the form asks for.
 * @param run - Calls the Command.
 * @param onDone - Called with the answer once the write has landed, before the page's data is read again. It returns the announcement, if there is one. Without it the page has its own words for the write.
 */
export type ContestantFormSend = <TSuccess, TFailure extends ContestantWriteFailure>(
  write: ContestantWrite,
  run: CommandFormOptions<TSuccess, TFailure>['run'],
  onDone?: (data: TSuccess) => ContestantAnnouncement | undefined
) => CommandFormOptions<TSuccess, TFailure>;

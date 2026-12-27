import type { NominationAction, NominationActionResult, ParentEntity, PendingTask } from '@openvaa/app-shared';

/** A requested-parent group: a party asked for by candidates, or an alliance asked for by parties. */
export type RequestGroupRow = Extract<PendingTask, { kind: 'requested-party' | 'requested-alliance' }>;

/** The project's parties and alliances a link or a merge chooses from. */
export type ParentEntityLists = {
  organization: ReadonlyArray<ParentEntity>;
  alliance: ReadonlyArray<ParentEntity>;
};

/** Sends one action. Answers its result, or `undefined` when the call as a whole was refused or failed. */
export type SubmitNominationAction = (action: NominationAction) => Promise<NominationActionResult | undefined>;

/** Uploads a created party's logo to the party's id at its version. Answers whether the logo was saved, and when it was not, whether there was no room left for it. */
export type UploadPartyImage = (
  id: string,
  version: string,
  file: File
) => Promise<'saved' | 'storage-full' | 'failed'>;

export type ResolveRequestDialogProps = {
  /**
   * The project's parties and alliances, which a link chooses from, or null when they could not be read or the user may not resolve nominations.
   */
  parents: ParentEntityLists | null;
  /**
   * The project's default locale, which a created party's name must be given in.
   */
  defaultLocale: string;
  /**
   * Sends one action and answers its result.
   */
  onSubmit: SubmitNominationAction;
  /**
   * Uploads a created party's logo.
   */
  onUploadImage: UploadPartyImage;
  /**
   * The Admin App page of a party, by its id.
   */
  partyHref: (id: string) => string | undefined;
  /**
   * Called when the create dialog closes after the party was created, once focus has returned from it.
   */
  onCreated?: () => void;
};

import type { SubmitNominationAction, UploadPartyImage } from './ResolveRequestDialog.type';

export type CreatePartyDialogProps = {
  /**
   * What is created: a party for candidates' request, an alliance for parties' request. An alliance is offered no logo.
   */
  entity: 'party' | 'alliance';
  /**
   * The name the contestants asked for, prefilled under the default locale.
   */
  requestedName: string;
  /**
   * The nominations the created party is linked to, with the versions the queue read them at.
   */
  members: ReadonlyArray<{ id: string; version: string }>;
  /**
   * The project's default locale, which the name must be given in.
   */
  defaultLocale: string;
  /**
   * Sends the `create` action and answers its result.
   */
  onSubmit: SubmitNominationAction;
  /**
   * Uploads the created party's logo.
   */
  onUploadImage: UploadPartyImage;
  /**
   * The Admin App page of a party, by its id.
   */
  partyHref: (id: string) => string | undefined;
  /**
   * Called when the dialog closes after the party was created. @default undefined
   */
  onCreated?: () => void;
};

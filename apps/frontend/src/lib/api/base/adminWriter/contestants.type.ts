import type {
  ContestantAccountState,
  ContestantAccountSummary,
  ContestantAdminResults,
  ContestantLastSignIn,
  ContestantLinkMail,
  ContestantListPage,
  ContestantNameRow,
  ContestantUnanswered,
  LocalizedString,
  ServedEntityType,
  StoredImage
} from '@openvaa/app-shared';
import type { Image } from '@openvaa/data';
import type { PREVIEW_LINK_DAYS } from '#lib/preview/preview.ts';
import type { AdminRefusal, ContestantAdminOutcome } from './outcomes.type';

/** Reading and managing the candidates and organizations of this writer's project, their accounts and their invitations. */
export interface ContestantAdminWriter {
  /**
   * One page of the contestant list.
   * @param options - The list query and the locale names are sorted in.
   * @returns The page and the image of each of its rows that has one, by the row's id, or a refusal or a failure.
   */
  listContestants(
    options: ListContestantsOptions
  ): Promise<ContestantAdminOutcome<{ page: ContestantListPage; portraits: Record<string, Image> }>>;
  /**
   * The ids of every contestant a search of the list finds, on every page, in one answer.
   * @param search - The list query without its page.
   * @returns The ids, or a refusal or a failure.
   */
  listContestantIds(search: ContestantSearch): Promise<ContestantAdminOutcome<{ ids: Array<string> }>>;
  /**
   * Read what names each of the given entities, those of the project that the admin can see.
   * @param type - The entities' type.
   * @param ids - The entities.
   */
  listContestantNames(
    type: ServedEntityType,
    ids: ReadonlyArray<string>
  ): Promise<{ type: 'success'; contestants: Array<ContestantNameRow> } | { type: 'failure' }>;
  /**
   * The support summary of an entity's accounts, invitations and history.
   * @param type - The entity type.
   * @param id - The entity.
   * @returns The summary, `refused` with `not-found` for an entity that is not the project's, or a failure.
   */
  getContestantAccount(
    type: ServedEntityType,
    id: string
  ): Promise<ContestantAdminOutcome<{ summary: ContestantAccountSummary }>>;
  /**
   * The full identifier of one account of the entity. The backend records the reveal.
   * @param type - The entity type.
   * @param id - The entity.
   * @param userId - The account.
   * @returns `{ value }`, null when the account has none, or a refusal or a failure.
   */
  revealIdentifier(
    type: ServedEntityType,
    id: string,
    userId: string
  ): Promise<ContestantAdminOutcome<ContestantAdminResults['reveal']>>;
  /**
   * Change the address of one account of the entity, and mail a notice to the old and the new address.
   * @param type - The entity type.
   * @param id - The entity.
   * @param userId - The account.
   * @param email - The new address.
   * @returns The address now set and whether a notice failed, or `taken`, `placeholder`, `privileged` or `not-found`, or a failure.
   */
  changeAccountEmail(
    type: ServedEntityType,
    id: string,
    userId: string,
    email: string
  ): Promise<ContestantAdminOutcome<{ email: string; noticeFailed: boolean; auditFailed: boolean }>>;
  /**
   * Mail a password reset or a sign-in link to an account of the entity, or a sign-in link to an open invitation of it.
   * @param type - The entity type.
   * @param id - The entity.
   * @param target - The account or the invitation.
   * @returns The mail sent, or `throttled`, `no-address`, `privileged` or `not-found`, or a failure.
   */
  sendLink(
    type: ServedEntityType,
    id: string,
    target: ContestantLinkTarget
  ): Promise<ContestantAdminOutcome<{ mail: ContestantLinkMail }>>;
  /**
   * Make the link {@link sendLink} would mail and return it instead, once. The link is as good as a password: it is returned only inside the `success` arm and is never logged.
   * @param type - The entity type.
   * @param id - The entity.
   * @param target - The account or the invitation.
   * @returns The mail kind and the link, or the refusals of {@link sendLink}, or a failure.
   */
  copyLink(
    type: ServedEntityType,
    id: string,
    target: ContestantLinkTarget
  ): Promise<ContestantAdminOutcome<ContestantAdminResults['copy-link']>>;
  /**
   * Read an entity for the admin page.
   * @param type - The entity type.
   * @param id - The entity.
   * @returns The entity, `not-found` when no row is visible, or a failure.
   */
  getContestantEntity(type: ServedEntityType, id: string): Promise<AdminContestantEntityOutcome>;
  /**
   * Remove one user's editor grant on the entity. The user's account stays.
   * @param type - The entity type.
   * @param id - The entity.
   * @param userId - The editor.
   * @returns `success`, `not-found` when the user is no editor of the entity, `forbidden`, `invalid` or a failure.
   */
  detachAccount(type: ServedEntityType, id: string, userId: string): Promise<EditorAccountOutcome>;
  /**
   * Remove the second factor of an editor account of the entity, so that it signs in without one. The account's owner is told by mail.
   * @param type - The entity type.
   * @param id - The entity.
   * @param userId - The editor.
   * @returns `success`, `not-found` when the user is no editor of the entity or has no factor, `forbidden` when the caller does not manage the project's accounts or the account holds more than contestant editing, `invalid` or a failure.
   */
  removeAccountSecondFactor(type: ServedEntityType, id: string, userId: string): Promise<EditorAccountOutcome>;
  /**
   * Replace an unclaimed invitation of the entity, in the project this writer serves: an email invitation by one to the given or the same address, a code invitation by one with a new code.
   * @param type - The entity type.
   * @param id - The entity the invitation must be to.
   * @param invitationId - The invitation.
   * @param options.email - The new address of an email invitation.
   * @param options.expiresAt - When the new invitation expires. Absent, an email invitation never expires and a code invitation expires in 30 days.
   * @returns The new invitation and its code, once, or `forbidden` (an invitation of another entity or project included), `invalid` or a failure.
   */
  replaceInvitation(
    type: ServedEntityType,
    id: string,
    invitationId: string,
    options?: { email?: string; expiresAt?: string }
  ): Promise<ReplaceInvitationOutcome>;
  /**
   * Invite an address to edit the entity. Nothing is mailed: {@link sendLink} mails the invitation's link.
   * @param type - The entity type.
   * @param id - The entity.
   * @param email - The address.
   * @param expiresAt - When the invitation expires; never when absent.
   * @returns The invitation, `duplicate` when the address holds an unclaimed invitation to the entity, expired or not, `invalid` for an address no invitation can go to, `forbidden`, or a failure.
   */
  createInvitation(
    type: ServedEntityType,
    id: string,
    email: string,
    expiresAt?: string
  ): Promise<CreateInvitationOutcome>;
  /**
   * The project's test candidates and organizations, the invented ones made for trying the apps, by name.
   * @returns Both lists, or a failure.
   */
  listTestContestants(): Promise<TestContestantsOutcome>;
  /**
   * Create test organizations and candidates with their nominations: all of them or none. Each is confirmed, marked as a test one and public nowhere.
   * @param input - The organizations and the candidates.
   * @returns How many of each were created, `test-contestant-limit` when the project would hold too many, `feature-not-allowed` when its plan leaves trying the apps out, `invalid`, `forbidden`, or a failure.
   */
  addTestContestants(input: NewTestContestants): Promise<AddTestContestantsOutcome>;
  /**
   * Delete every test candidate and organization of the project, with their nominations.
   * @returns How many were deleted, `forbidden`, or a failure.
   */
  removeTestContestants(): Promise<{ type: 'success'; removed: number } | AdminRefusal>;
  /**
   * List the project's preview links that have not run out, the newest first. A link's secret is not among what is read.
   * @returns The links, `forbidden`, or a failure.
   */
  listPreviewLinks(): Promise<{ type: 'success'; links: Array<PreviewLink> } | AdminRefusal>;
  /**
   * Make a preview link: an address that opens the project's apps to a visitor with no account while the public may not open them.
   * @param name - What the administrators call the link.
   * @param days - How long the link works.
   * @returns The link's id, its secret, which is told here alone, and when it runs out; `preview-link-limit` when the project holds as many as it may, `feature-not-allowed` when its plan leaves trying the apps out, `invalid`, `forbidden`, or a failure.
   */
  createPreviewLink(name: string, days: PreviewLinkDays): Promise<CreatePreviewLinkOutcome>;
  /**
   * Withdraw a preview link, which stops working at once.
   * @param id - The link.
   * @returns Whether there was such a link, `forbidden`, or a failure.
   */
  removePreviewLink(id: string): Promise<{ type: 'success'; removed: boolean } | AdminRefusal>;
}

/** A preview link, as the administrators see it. */
export type PreviewLink = {
  id: string;
  name: string;
  /** When the link stops working, as an ISO timestamp. */
  expiresAt: string;
  /** How many times the link was opened. */
  opened: number;
  createdAt: string;
};

/** How many days a preview link can work. */
export type PreviewLinkDays = (typeof PREVIEW_LINK_DAYS)[number];

/** The outcome of making a preview link. */
export type CreatePreviewLinkOutcome =
  | { type: 'success'; id: string; secret: string; expiresAt: string }
  | { type: 'preview-link-limit' }
  | { type: 'feature-not-allowed' }
  | AdminRefusal;

/** A contest: a constituency of an election. */
export type TestContest = { election_id: string; constituency_id: string };

/** A test organization to create. */
export type NewTestOrganization = {
  /** What a candidate of the same call names it by. */
  key: string;
  name: LocalizedString;
  short_name?: LocalizedString;
  color?: { normal: string; dark?: string };
  info?: LocalizedString;
  answers?: Record<string, { value: unknown }>;
  /** Where it is nominated, as far as each election's nomination shape has a place for an organization. */
  contests?: Array<TestContest>;
};

/** A test candidate to create. It stands under the organization of the same call that `organization_key` names, under the stored test organization that `organization_id` names, or under none. */
export type NewTestCandidate = {
  first_name: string;
  last_name: string;
  info?: LocalizedString;
  answers?: Record<string, { value: unknown }>;
  organization_key?: string;
  organization_id?: string;
  contests?: Array<TestContest>;
};

/** What `addTestContestants` creates. */
export type NewTestContestants = {
  organizations: Array<NewTestOrganization>;
  candidates: Array<NewTestCandidate>;
};

/** The test contestants of a project. */
export type TestContestants = {
  organizations: Array<{ id: string; name: LocalizedString | null }>;
  candidates: Array<{ id: string; firstName: string; lastName: string }>;
};

/** The outcome of reading the test contestants. */
export type TestContestantsOutcome = ({ type: 'success' } & TestContestants) | { type: 'failure' };

/** The outcome of creating test contestants. */
export type AddTestContestantsOutcome =
  | { type: 'success'; organizations: number; candidates: number }
  | { type: 'test-contestant-limit' }
  | { type: 'feature-not-allowed' }
  | AdminRefusal;

/** What one list page is asked with. The page size is the backend's. */
export interface ListContestantsOptions extends ContestantSearch {
  /** The page, from 1. */
  page: number;
  /** The locale names are sorted in; the project's default when absent. */
  locale?: string;
}

/** A search of the contestant list. */
export interface ContestantSearch {
  /** The entity type listed. */
  entityType: ServedEntityType;
  /** The search text. */
  q?: string;
  filters: ContestantListFilters;
}

/** The list's filters as the list query holds them. An absent filter does not narrow the list. */
export interface ContestantListFilters {
  state?: ContestantAccountState;
  lastSignIn?: ContestantLastSignIn;
  confirmed?: boolean;
  /** Whether the contestant has a nomination. */
  nominated?: boolean;
  /** Whether information the Contestant App requires of the contestant is missing. */
  infoMissing?: boolean;
  /** How many of the opinion questions the Contestant App asks the contestant are unanswered. */
  unanswered?: ContestantUnanswered;
  /** An election id. */
  election?: string;
  /** A constituency id. */
  constituency?: string;
  /** The id of the party a candidate is nominated by, itself or through a faction. */
  party?: string;
}

/** What a link is made for: an account, with the kind of link it gets, or an open invitation, which only gets a sign-in link. */
export type ContestantLinkTarget = { userId: string; mail: ContestantLinkMail } | { invitationId: string };

/** The outcome of reading an entity for the admin page. `not-found` is an entity the caller cannot see in this project. */
export type AdminContestantEntityOutcome =
  { type: 'success'; entity: AdminContestantEntity } | { type: 'not-found' } | { type: 'failure' };

/** An entity as the admin page edits it, with `version` the version every write of it carries. */
export type AdminContestantEntity =
  | ({ entityType: 'candidate' } & AdminEntityFields & { firstName: string; lastName: string })
  | ({ entityType: 'organization' } & AdminEntityFields & { name: LocalizedString | null });

/** The fields every entity the admin page edits has. */
export interface AdminEntityFields {
  id: string;
  shortName: LocalizedString | null;
  image: StoredImage | null;
  /** The public address of `image`, or null when the entity has none. */
  imageUrl: string | null;
  confirmed: boolean;
  externalId: string | null;
  version: string;
}

/** The outcome of a write on an editor's account: taking its access to the entity away, or removing its second factor. `not-found`: the user is no editor of the entity. */
export type EditorAccountOutcome = { type: 'success' } | { type: 'not-found' } | AdminRefusal;

/** The outcome of replacing an invitation: the new invitation, and its code once for a code invitation. */
export type ReplaceInvitationOutcome = { type: 'success'; invitationId: string; code: string | null } | AdminRefusal;

/** The outcome of creating an invitation. `duplicate`: the address already holds an unclaimed invitation to the entity, expired or not. */
export type CreateInvitationOutcome = { type: 'success'; invitationId: string } | { type: 'duplicate' } | AdminRefusal;

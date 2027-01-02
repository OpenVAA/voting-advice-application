import {
  CONTESTANT_LINK_MAILS,
  EXISTING_INVITATION_CHOICES,
  MAX_ANNOUNCED_ENTITIES,
  MAX_ELECTION_SYMBOL_LENGTH,
  SERVED_ENTITY_TYPES,
  VersionedIdsSchema
} from '@openvaa/app-shared';
import { z } from 'zod';
import { CODES_BATCH_SIZE } from '#lib/admin/contestants/contestantTargets.ts';
import { MAX_TEST_LIST_SIZE, MAX_TEST_ORGANIZATIONS, TEST_LEVELS } from '#lib/admin/testContestants/testContestants.ts';
import { MAX_PREVIEW_LINK_NAME, PREVIEW_LINK_DAYS } from '#lib/preview/preview.ts';
import { NOT_PREVIEWED } from './notPreviewed';
import { ContestantSchema, EmailSchema, IdSchema, VersionedRowSchema } from '../schemas';
import type { CommandRegistry } from '../command.type';

/** Several contestants of one type, each once. */
export function contestantsSchema(max: number) {
  return z.strictObject({
    entityType: z.enum(SERVED_ENTITY_TYPES),
    ids: z
      .array(IdSchema)
      .min(1)
      .max(max)
      .transform((ids) => [...new Set(ids)])
  });
}

/** What a link is made for: an account and the kind of link, or an invitation. */
const LinkTargetSchema = z.union([
  z.strictObject({ userId: IdSchema, mail: z.enum(CONTESTANT_LINK_MAILS) }),
  z.strictObject({ invitationId: IdSchema })
]);

const AccountOfSchema = z.strictObject({ contestant: ContestantSchema, userId: IdSchema });

const LinkOfSchema = z.strictObject({ contestant: ContestantSchema, target: LinkTargetSchema });

/** Why a Command that answers a secret is no program's tool. */
const SECRET = 'The answer lets anyone who has it act as the contestant, so it is told to the administrator alone.';

/** The Commands on the accounts, invitations and links of candidates and parties, and on their nominations' confirmation. A contestant's own fields are saved with `saveRow`. */
export const CONTESTANT_COMMANDS = {
  findContestants: {
    description: 'Find every candidate or party that a search of the list matches.',
    payload: z.strictObject({ query: z.string() }),
    effect: 'read',
    programUse: { tool: false, reason: 'It takes the address of the list as the page shows it.' }
  },
  confirmNominations: {
    description: 'Confirm nominations, or remove their confirmation.',
    payload: z.strictObject({
      nominations: VersionedIdsSchema.refine((nominations) =>
        nominations.every((nomination) => VersionedRowSchema.safeParse(nomination).success)
      ),
      confirmed: z.boolean(),
      withParents: z.boolean().default(false)
    }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  saveNominationSymbol: {
    description: 'Give a nomination its election symbol, or clear it with an empty one.',
    payload: VersionedRowSchema.extend({ symbol: z.string().trim().max(MAX_ELECTION_SYMBOL_LENGTH) }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  detachAccount: {
    description: 'Take away an account’s access to edit a candidate or a party. The account stays.',
    payload: AccountOfSchema,
    effect: 'delete',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  removeAccountSecondFactor: {
    description:
      'Remove the second sign-in step of a candidate’s or a party’s account that lost it. The account’s owner is told by mail.',
    payload: AccountOfSchema,
    effect: 'delete',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  createInvitation: {
    description: 'Invite an address to edit a candidate or a party. Nothing is mailed yet.',
    payload: z.strictObject({ contestant: ContestantSchema, email: EmailSchema }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  replaceInvitation: {
    description: 'Replace an unused invitation with a new one, to another address when one is given.',
    payload: z.strictObject({ contestant: ContestantSchema, invitationId: IdSchema, email: EmailSchema.optional() }),
    effect: 'change',
    programUse: { tool: false, reason: SECRET }
  },
  createCodes: {
    description: 'Make a registration code for each of the given candidates or parties.',
    payload: contestantsSchema(CODES_BATCH_SIZE).extend({ existing: z.enum(EXISTING_INVITATION_CHOICES) }),
    effect: 'change',
    programUse: { tool: false, reason: SECRET }
  },
  changeAccountEmail: {
    description: 'Change the address a contestant’s account signs in with, and tell the old and the new address.',
    payload: AccountOfSchema.extend({ email: EmailSchema }),
    effect: 'send',
    programUse: { tool: false, reason: 'Whoever has the new address can sign in as the contestant.' }
  },
  revealIdentifier: {
    description: 'Tell the full personal identifier of a contestant’s account.',
    payload: AccountOfSchema,
    effect: 'read',
    programUse: { tool: false, reason: 'A personal identifier is told to the administrator alone.' }
  },
  getLinkChoices: {
    description: 'Tell which accounts and invitations of a contestant a link can be made for.',
    payload: z.strictObject({ contestant: ContestantSchema }),
    effect: 'read',
    programUse: {
      tool: false,
      reason: 'It answers the addresses of accounts and invitations, which no program is told.'
    }
  },
  sendLink: {
    description: 'Mail a password reset link or a sign-in link to a contestant’s account or invited address.',
    payload: LinkOfSchema,
    effect: 'send',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  copyLink: {
    description: 'Make a password reset link or a sign-in link for the administrator to pass on.',
    payload: LinkOfSchema,
    effect: 'change',
    programUse: { tool: false, reason: SECRET }
  },
  getInvitationAudience: {
    description: 'Tell how many invited addresses an announcement to the given candidates or parties would reach.',
    payload: contestantsSchema(MAX_ANNOUNCED_ENTITIES),
    effect: 'read',
    programUse: { tool: false, reason: 'It prepares a mail to contestants, which no program can send.' }
  },
  announceInvitations: {
    description: 'Mail the people invited to edit the given candidates or parties where to ask for a sign-in link.',
    payload: contestantsSchema(MAX_ANNOUNCED_ENTITIES).extend({ requestId: IdSchema }),
    effect: 'send',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  addTestContestants: {
    description:
      'Add invented test parties, each nominated in every constituency of every election, with candidates of each in each constituency. Voters never see a test candidate or party.',
    payload: z.strictObject({
      organizations: z.number().int().min(0).max(MAX_TEST_ORGANIZATIONS),
      listSize: z.number().int().min(0).max(MAX_TEST_LIST_SIZE)
    }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  addTestContestant: {
    description: 'Add one invented test candidate or party, filled in as far as the level says.',
    payload: z.strictObject({ entityType: z.enum(SERVED_ENTITY_TYPES), level: z.enum(TEST_LEVELS) }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  removeTestContestants: {
    description: 'Remove every test candidate and party of the project.',
    payload: z.strictObject({}),
    effect: 'delete',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  createPreviewLink: {
    description:
      'Make a preview link: an address that shows the apps of the project to somebody with no account while the public may not open them. The address is told once.',
    payload: z.strictObject({
      name: z.string().trim().min(1).max(MAX_PREVIEW_LINK_NAME),
      days: z.union(PREVIEW_LINK_DAYS.map((days) => z.literal(days)))
    }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  removePreviewLink: {
    description: 'Withdraw a preview link, which stops working at once.',
    payload: z.strictObject({ id: IdSchema }),
    effect: 'delete',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  }
} as const satisfies CommandRegistry;

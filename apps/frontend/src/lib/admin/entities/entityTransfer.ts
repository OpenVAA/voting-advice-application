import { CODE_INVITATION, ENTITY_FORMAT } from '@openvaa/app-shared';
import { defineCollectionTransfer } from '#lib/admin/collections/collectionTransfer.ts';
import { joinWords } from '#lib/admin/utils/joinWords.ts';
import { ALLIANCES, CANDIDATES, FACTIONS, ORGANIZATIONS } from './entities';
import { entityRules } from './import/entityRules';
import type { ExportOption, OwnMessage, TransferTexts } from '#lib/admin/collections/import/importDescription.type.ts';
import type { ImportIssue, ImportNotice } from '#lib/admin/collections/import/importPlan.type.ts';
import type { TranslationKey } from '#types/index.ts';
import type { EntityIssueCode, EntityNoticeCode } from './import/entityImportCodes';
import type { EntityImportContext } from './import/entityImportContext';

/**
 * The export and import of the entities, one file for all four collections with their nominations, answers and invitations, which the pages of each of them offer.
 */

const COLLECTIONS = [ORGANIZATIONS, CANDIDATES, FACTIONS, ALLIANCES];

/** The export options besides the four collections, which are chosen by their names. An address is personal data, so none is in a file that was not asked for it. */
export const ENTITY_EXPORT_OPTIONS = { answers: 'answers', addresses: 'addresses' } as const;

/** The options that say what an entity's row holds in the file. */
export const ENTITY_CONTENT_OPTIONS: ReadonlyArray<ExportOption> = [
  {
    key: ENTITY_EXPORT_OPTIONS.answers,
    label: 'adminApp.entities.transfer.options.answers',
    hint: 'adminApp.entities.transfer.options.answersHint',
    initial: false
  },
  {
    key: ENTITY_EXPORT_OPTIONS.addresses,
    label: 'adminApp.entities.transfer.options.addresses',
    hint: 'adminApp.entities.transfer.options.addressesHint',
    initial: false
  }
];

/** The labels of a nomination's members. */
export const NOMINATION_LABELS: Readonly<Record<string, TranslationKey>> = {
  'nominations.election': 'common.election',
  'nominations.constituency': 'common.constituency',
  'nominations.organization': 'adminApp.entities.organizations.kind',
  'nominations.faction': 'adminApp.entities.factions.kind',
  'nominations.alliance': 'adminApp.entities.alliances.kind',
  'nominations.election_round': 'adminApp.nominations.round',
  'nominations.election_symbol': 'adminApp.contestants.nominations.fields.symbol',
  'nominations.confirmed': 'adminApp.entities.fields.confirmed'
};

/** A message that takes the issue's own parameters. */
function own(key: TranslationKey): OwnMessage<ImportIssue> {
  return { key, params: ({ params }) => ({ ...params }) };
}

/** Stands in a message for a limit that is not set. */
const NO_LIMIT = '–';

/** The words that the rules of entities add. Every code is listed, so a new code fails to compile until it is mapped. */
export const ENTITY_TRANSFER_TEXTS = {
  issues: {
    nomination_ambiguous: own('adminApp.entities.transfer.issues.nomination_ambiguous'),
    nomination_duplicate: own('adminApp.entities.transfer.issues.nomination_duplicate'),
    nomination_not_admitted: own('adminApp.entities.transfer.issues.nomination_not_admitted'),
    constituency_not_in_election: own('adminApp.entities.transfer.issues.constituency_not_in_election'),
    nomination_two_parents: own('adminApp.entities.transfer.issues.nomination_two_parents'),
    nomination_parent_refused: own('adminApp.entities.transfer.issues.nomination_parent_refused'),
    nomination_parent_required: own('adminApp.entities.transfer.issues.nomination_parent_required'),
    symbol_too_long: own('adminApp.entities.transfer.issues.symbol_too_long'),
    confirm_not_allowed: own('adminApp.entities.transfer.issues.confirm_not_allowed'),
    unknown_question: own('adminApp.entities.transfer.issues.unknown_question'),
    draft_question: own('adminApp.entities.transfer.issues.draft_question'),
    image_answer: own('adminApp.entities.transfer.issues.image_answer'),
    invalid_answer: own('adminApp.entities.transfer.issues.invalid_answer'),
    answer_outside_limit: {
      key: 'adminApp.entities.transfer.issues.answer_outside_limit',
      params: ({ params }) => ({ id: params?.id, min: params?.min ?? NO_LIMIT, max: params?.max ?? NO_LIMIT })
    },
    comment_without_answer: own('adminApp.entities.transfer.issues.comment_without_answer'),
    invalid_invitation: {
      key: 'adminApp.entities.transfer.issues.invalid_invitation',
      params: () => ({ code: CODE_INVITATION })
    },
    invitation_email_off: own('adminApp.entities.transfer.issues.invitation_email_off'),
    invitation_code_off: own('adminApp.entities.transfer.issues.invitation_code_off')
  } satisfies Record<EntityIssueCode, OwnMessage<ImportIssue>>,
  notices: {
    nominationsKept: {
      key: 'adminApp.entities.transfer.notices.nominationsKept',
      params: ({ params }) => ({ count: params.count })
    },
    invitationsSkipped: {
      key: 'adminApp.entities.transfer.notices.invitationsSkipped',
      params: ({ params }) => ({ count: params.count })
    },
    parentsCreated: {
      key: 'adminApp.import.notices.parentsCreated',
      params: ({ params }, { locale }) => ({
        count: params.count,
        ids: joinWords(params.ids as Array<string>, locale)
      })
    }
  } satisfies Record<EntityNoticeCode, OwnMessage<ImportNotice>>,
  refusals: {
    refusedAnswers: 'adminApp.import.commit.refusedAnswers',
    'parent-unconfirmed': 'adminApp.entities.transfer.parentUnconfirmed',
    'contestant-limit': 'adminApp.common.contestantLimit'
  },
  result: {
    nominations: 'adminApp.entities.transfer.result.nominations',
    invited: 'adminApp.entities.transfer.result.invited'
  },
  pendingParents: 'adminApp.entities.transfer.pendingParents',
  codes: {
    warning: 'adminApp.entities.transfer.codes.warning',
    failed: 'adminApp.entities.transfer.codes.failed',
    download: 'adminApp.entities.transfer.codes.download'
  }
} satisfies Partial<TransferTexts>;

/** The export and import of organizations, candidates, factions and alliances. */
export const ENTITY_TRANSFER = defineCollectionTransfer({
  format: ENTITY_FORMAT,
  collections: COLLECTIONS,
  fileSlug: 'entities',
  rules: ({ checked, locales, defaultLocale }) =>
    entityRules({ context: () => checked.stored.context as EntityImportContext, locales, defaultLocale }),
  exportOptions: [
    ...COLLECTIONS.map(({ name, texts }) => ({ key: name, label: texts.title, rows: true, initial: true })),
    ...ENTITY_CONTENT_OPTIONS
  ],
  memberLabels: NOMINATION_LABELS,
  texts: {
    ...ENTITY_TRANSFER_TEXTS,
    sentences: {
      exportTitle: 'adminApp.entities.transfer.exportTitle',
      exportScope: 'adminApp.entities.transfer.exportScope',
      importTitle: 'adminApp.entities.transfer.importTitle',
      importIntro: 'adminApp.entities.transfer.importIntro'
    }
  }
});

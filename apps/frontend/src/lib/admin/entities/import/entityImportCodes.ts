import type { ItemIssue } from '#lib/admin/collections/import/planRows.ts';

/**
 * The codes that the rules of an import of entities add to the shared ones.
 */

/** The issue codes. */
export const ENTITY_ISSUE_CODES = [
  'nomination_ambiguous',
  'nomination_duplicate',
  'nomination_not_admitted',
  'constituency_not_in_election',
  'nomination_two_parents',
  'nomination_parent_refused',
  'nomination_parent_required',
  'symbol_too_long',
  'confirm_not_allowed',
  'unknown_question',
  'draft_question',
  'image_answer',
  'invalid_answer',
  'answer_outside_limit',
  'comment_without_answer',
  'invalid_invitation',
  'invitation_email_off',
  'invitation_code_off'
] as const;

/** An issue code of the rules of entities. */
export type EntityIssueCode = (typeof ENTITY_ISSUE_CODES)[number];

/** An issue that the rules of entities raise. */
export type EntityIssue = ItemIssue & { code: EntityIssueCode };

/**
 * The notice codes.
 * - `nominationsKept`: stored nominations that the file does not name.
 * - `invitationsSkipped`: invitations of contestants that have an account or an open invitation (file-level).
 * - `parentsCreated`: parents that have no nomination where the file names them, for which the database creates one (file-level).
 */
export const ENTITY_NOTICE_CODES = ['nominationsKept', 'invitationsSkipped', 'parentsCreated'] as const;

/** A notice code of the rules of entities. */
export type EntityNoticeCode = (typeof ENTITY_NOTICE_CODES)[number];

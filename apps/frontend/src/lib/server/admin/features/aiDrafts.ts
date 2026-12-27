/** The review of what a language model wrote: an administrator reads each draft and approves or discards it. Until then no reader of the published data gets it. */

import { isAiDraft, isPlainObject } from '@openvaa/app-shared';
import type { createAdminWriter } from '#lib/api/adminWriter.ts';

/** The lists of a question's custom data a language model may write. */
export const AI_DRAFT_KINDS = ['arguments', 'infoSections', 'terms'] as const;
export type AiDraftKind = (typeof AI_DRAFT_KINDS)[number];

/** The drafts of one kind a question holds in one locale, as an administrator reads them. */
export type AiDraftGroup = {
  questionId: string;
  /** The question's name in the reader's locale. */
  questionName: string;
  locale: string;
  kind: AiDraftKind;
  /** When the drafts were generated, as an ISO 8601 time, and the model that wrote them. */
  generatedAt?: string;
  model?: string;
  /** Each draft as a heading, when it has one, and its lines of plain text. */
  items: Array<{ heading?: string; lines: Array<string> }>;
};

/** What an administrator decides on the drafts of one {@link AiDraftGroup}. */
export type AiDraftDecision = 'approve' | 'discard';

/** The writer's methods the review uses. */
export type AiDraftWriter = Pick<
  ReturnType<typeof createAdminWriter>,
  'listQuestionInterchangeRows' | 'updateQuestionLocale'
>;

type StoredItem = Record<string, unknown>;

/**
 * Read every unapproved draft of the project's questions, one group for each question, locale and kind.
 * @param writer - The admin's writer.
 * @param locale - The reader's locale, for the questions' names.
 * @param kinds - The kinds to read.
 * @returns The groups in the questions' stored order, or `undefined` when the questions cannot be read.
 */
export async function readAiDrafts(
  writer: AiDraftWriter,
  locale: string,
  kinds: ReadonlyArray<AiDraftKind> = AI_DRAFT_KINDS
): Promise<Array<AiDraftGroup> | undefined> {
  const rows = await writer.listQuestionInterchangeRows();
  if (rows.type !== 'success') return undefined;
  const groups: Array<AiDraftGroup> = [];
  for (const row of rows.questions) {
    const customData = isPlainObject(row.custom_data) ? row.custom_data : {};
    for (const kind of kinds) {
      for (const [itemLocale, list] of Object.entries(storedLists(customData[kind]))) {
        const drafts = list.filter(isAiDraft);
        if (!drafts.length) continue;
        const ai = isPlainObject(drafts[0].ai) ? drafts[0].ai : {};
        groups.push({
          questionId: row.id,
          questionName: nameIn(row.name, locale),
          locale: itemLocale,
          kind,
          ...(typeof ai.generatedAt === 'string' ? { generatedAt: ai.generatedAt } : {}),
          ...(typeof ai.model === 'string' ? { model: ai.model } : {}),
          items: drafts.map((item) => draftText(kind, item))
        });
      }
    }
  }
  return groups;
}

/**
 * Approve or discard the drafts of one kind a question holds in one locale. An approved draft keeps its provenance, marked approved; a discarded one is removed. Items a person wrote, and items approved earlier, are kept as they are.
 * @returns `'done'`, `'nothing'` when the question holds no such draft, or `'failed'`.
 */
export async function resolveAiDrafts(
  writer: AiDraftWriter,
  {
    questionId,
    locale,
    kind,
    decision
  }: { questionId: string; locale: string; kind: AiDraftKind; decision: AiDraftDecision }
): Promise<'done' | 'nothing' | 'failed'> {
  const rows = await writer.listQuestionInterchangeRows();
  if (rows.type !== 'success') return 'failed';
  const row = rows.questions.find((question) => question.id === questionId);
  const customData = row && isPlainObject(row.custom_data) ? row.custom_data : {};
  const lists = storedLists(customData[kind]);
  if (!Object.hasOwn(lists, locale)) return 'nothing';
  const list = lists[locale];
  if (!list.some(isAiDraft)) return 'nothing';
  const resolved =
    decision === 'discard'
      ? list.filter((item) => !isAiDraft(item))
      : list.map((item) =>
          isAiDraft(item) ? { ...item, ai: { ...(isPlainObject(item.ai) ? item.ai : {}), approved: true } } : item
        );
  const result = await writer.updateQuestionLocale({
    id: questionId,
    locale,
    data: { customData: { [kind]: resolved } }
  });
  return result.type === 'success' ? 'done' : 'failed';
}

/**
 * Read an administrator's decision from a form: the fields `intent`, `questionId`, `locale` and `kind`.
 * @returns The decision, `undefined` when the form asks for no review, or `'invalid'` when it asks for one with a field missing or unknown.
 */
export function aiDraftDecisionOf(
  form: FormData
): { questionId: string; locale: string; kind: AiDraftKind; decision: AiDraftDecision } | 'invalid' | undefined {
  const intent = form.get('intent');
  if (intent !== 'approve' && intent !== 'discard') return undefined;
  const questionId = form.get('questionId');
  const locale = form.get('locale');
  const kind = form.get('kind');
  if (typeof questionId !== 'string' || !questionId || typeof locale !== 'string' || !locale) return 'invalid';
  if (!AI_DRAFT_KINDS.some((known) => known === kind)) return 'invalid';
  return { questionId, locale, kind: kind as AiDraftKind, decision: intent };
}

/** The lists a key stores, by locale. A list stored without locales is not a model's: the jobs write one locale at a time. */
function storedLists(stored: unknown): Record<string, Array<StoredItem>> {
  if (!isPlainObject(stored)) return {};
  const lists: Record<string, Array<StoredItem>> = {};
  for (const [locale, list] of Object.entries(stored))
    if (Array.isArray(list)) lists[locale] = list.filter((item): item is StoredItem => isPlainObject(item));
  return lists;
}

function draftText(kind: AiDraftKind, item: StoredItem): { heading?: string; lines: Array<string> } {
  if (kind === 'arguments') {
    const lines = Array.isArray(item.arguments)
      ? item.arguments.map((line) => (isPlainObject(line) ? text(line.content) : '')).filter(Boolean)
      : [];
    return { heading: [text(item.type), text(item.choiceId)].filter(Boolean).join(' '), lines };
  }
  const heading =
    text(item.title) || (Array.isArray(item.triggers) && typeof item.triggers[0] === 'string' ? item.triggers[0] : '');
  return { ...(heading ? { heading } : {}), lines: [text(item.content)].filter(Boolean) };
}

/** A question's name in a locale, or in the first locale it has one in. */
function nameIn(name: unknown, locale: string): string {
  if (!isPlainObject(name)) return '';
  return text(Object.hasOwn(name, locale) ? name[locale] : undefined) || text(Object.values(name).find(text));
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** The review of what a language model wrote: an administrator reads each draft and approves or discards it. Until then no reader of the published data gets it. */

import { AI_WRITTEN_LISTS, isAiDraft, isPlainObject } from '@openvaa/app-shared';
import type { AdminWriter } from '#lib/api/base/adminWriter/adminWriter.type.ts';
import type { JOB_COMMANDS } from '#lib/commands/admin/jobs.ts';
import type { CommandPayload } from '#lib/commands/command.type.ts';

export type AiDraftKind = (typeof AI_WRITTEN_LISTS)[number];

/** The drafts of one kind a question holds in one locale, as an administrator reads them. */
export type AiDraftGroup = {
  questionId: string;
  /** The question's version the drafts were read at, exactly as the database delivered it. */
  version: string;
  /** The question's name in the reader's locale. */
  questionName: string;
  locale: string;
  kind: AiDraftKind;
  /** When the drafts were generated, as a time `Date` reads, and the model that wrote them. */
  generatedAt?: string;
  model?: string;
  /** Each draft as a heading, when it has one, and its lines of plain text. */
  items: Array<{ heading?: string; lines: Array<string> }>;
};

/** What an administrator decides on the drafts of one {@link AiDraftGroup}. */
export type AiDraftDecision = CommandPayload<(typeof JOB_COMMANDS)['reviewAiDrafts']>['decision'];

/** The writer's methods the review uses. */
export type AiDraftWriter = Pick<AdminWriter, 'listQuestionInterchangeRows' | 'updateQuestionLocale'>;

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
  kinds: ReadonlyArray<AiDraftKind> = AI_WRITTEN_LISTS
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
          version: row.updated_at,
          questionName: nameIn(row.name, locale),
          locale: itemLocale,
          kind,
          // A connected program writes the mark itself, so the time may be any text.
          ...(typeof ai.generatedAt === 'string' && !Number.isNaN(Date.parse(ai.generatedAt))
            ? { generatedAt: ai.generatedAt }
            : {}),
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
 * @returns `'done'`; `'changed'`, with nothing written, when the question is not at `expectedVersion` or holds no such draft; or `'failed'`.
 */
export async function resolveAiDrafts(
  writer: AiDraftWriter,
  {
    questionId,
    locale,
    kind,
    expectedVersion,
    decision
  }: {
    questionId: string;
    locale: string;
    kind: AiDraftKind;
    expectedVersion: string;
    decision: AiDraftDecision;
  }
): Promise<'done' | 'changed' | 'failed'> {
  const rows = await writer.listQuestionInterchangeRows();
  if (rows.type !== 'success') return 'failed';
  const row = rows.questions.find((question) => question.id === questionId);
  if (row?.updated_at !== expectedVersion) return 'changed';
  const customData = isPlainObject(row.custom_data) ? row.custom_data : {};
  const lists = storedLists(customData[kind]);
  if (!Object.hasOwn(lists, locale)) return 'changed';
  const list = lists[locale];
  if (!list.some(isAiDraft)) return 'changed';
  const resolved =
    decision === 'discard'
      ? list.filter((item) => !isAiDraft(item))
      : list.map((item) =>
          isAiDraft(item) ? { ...item, ai: { ...(isPlainObject(item.ai) ? item.ai : {}), approved: true } } : item
        );
  const result = await writer.updateQuestionLocale({
    id: questionId,
    locale,
    data: { customData: { [kind]: resolved } },
    expectedVersion
  });
  if (result.type === 'changed') return 'changed';
  return result.type === 'success' ? 'done' : 'failed';
}

/** The lists a key stores, by locale. A list stored without locales is not a model's: the jobs write one locale at a time. */
function storedLists(stored: unknown): Record<string, Array<StoredItem>> {
  if (!isPlainObject(stored)) return {};
  const lists: Record<string, Array<StoredItem>> = {};
  for (const [locale, list] of Object.entries(stored))
    if (Array.isArray(list)) lists[locale] = list.filter((item): item is StoredItem => isPlainObject(item));
  return lists;
}

/** A draft as the reader sees it. Its texts are shown whatever their type, since the Voter App prints any value. */
function draftText(kind: AiDraftKind, item: StoredItem): { heading?: string; lines: Array<string> } {
  if (kind === 'arguments') {
    const lines = Array.isArray(item.arguments)
      ? item.arguments.map((line) => (isPlainObject(line) ? printed(line.content) : '')).filter(Boolean)
      : [];
    return { heading: [printed(item.type), printed(item.choiceId)].filter(Boolean).join(' '), lines };
  }
  const heading =
    printed(item.title) ||
    (Array.isArray(item.triggers) && typeof item.triggers[0] === 'string' ? item.triggers[0] : '');
  return { ...(heading ? { heading } : {}), lines: [printed(item.content)].filter(Boolean) };
}

/** A question's name in a locale, or in the first locale it has one in. */
function nameIn(name: unknown, locale: string): string {
  if (!isPlainObject(name)) return '';
  return text(Object.hasOwn(name, locale) ? name[locale] : undefined) || text(Object.values(name).find(text));
}

/** A value as a template prints it. */
function printed(value: unknown): string {
  return value === undefined || value === null ? '' : String(value);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

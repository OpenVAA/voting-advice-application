/** The review of what a language model wrote: an administrator reads each draft and approves or discards it. The drafts wait outside the questions, so no reader of the published data gets them. */

import { AI_WRITTEN_LISTS, aiProvenanceOf, ARGUMENT_TYPE, isPlainObject } from '@openvaa/app-shared';
import type { AdminChoice, AdminQuestionRow, ArgumentType } from '@openvaa/app-shared';
import type { AdminWriter } from '#lib/api/base/adminWriter/adminWriter.type.ts';
import type { AiWrittenList } from '#lib/api/base/adminWriter/jobs.type.ts';
import type { JOB_COMMANDS } from '#lib/commands/admin/jobs.ts';
import type { CommandPayload } from '#lib/commands/command.type.ts';

/** One of `AI_WRITTEN_LISTS`: the list of a question a draft belongs to. */
export type AiDraftKind = AiWrittenList;

/** One draft as an administrator reads it. Its texts are shown whatever their type, since the Voter App prints any value. */
export type AiDraftItem = {
  /** The title of an info section or the term of a definition, when the draft has one. */
  heading?: string;
  /** What a group of arguments argues, when the draft is one of a known type. */
  argumentType?: ArgumentType;
  /** The choice a group of arguments is about: its label as stored, or its id when the question has no such choice. */
  option?: AdminChoice['label'];
  /** The draft's lines of plain text. */
  lines: Array<string>;
};

/** The drafts of one kind a question holds in one locale, as an administrator reads them. */
export type AiDraftGroup = {
  questionId: string;
  /** The version the question's drafts were read at, exactly as the database delivered it. */
  version: string;
  /** The question's stored name. */
  name: AdminQuestionRow['name'];
  locale: string;
  kind: AiDraftKind;
  /** When the drafts were generated, as a time `Date` reads, and the model that wrote them. */
  generatedAt?: string;
  model?: string;
  items: Array<AiDraftItem>;
};

/** What an administrator decides on the drafts of one {@link AiDraftGroup}. */
export type AiDraftDecision = CommandPayload<(typeof JOB_COMMANDS)['reviewAiDrafts']>['decision'];

/** The writer's methods the review reads with. */
export type AiDraftReader = Pick<AdminWriter, 'listQuestionAiDrafts' | 'getQuestion'>;

type StoredItem = Record<string, unknown>;

/**
 * Read every draft of the project's questions, one group for each question, kind and locale.
 * @param writer - The admin's writer.
 * @param kinds - The kinds to read.
 * @returns The groups in the questions' stored order, or `undefined` when the drafts cannot be read.
 */
export async function readAiDrafts(
  writer: AiDraftReader,
  kinds: ReadonlyArray<AiDraftKind> = AI_WRITTEN_LISTS
): Promise<Array<AiDraftGroup> | undefined> {
  const listed = await writer.listQuestionAiDrafts();
  if (listed.type !== 'success') return undefined;
  const groups: Array<AiDraftGroup> = [];
  for (const { questionId, name, version, drafts } of listed.questions) {
    const choices = kinds.includes('arguments')
      ? await choicesOf(writer, questionId, Object.values(drafts.arguments ?? {}).flat())
      : [];
    for (const kind of kinds) {
      for (const [locale, items] of Object.entries(drafts[kind] ?? {})) {
        if (!items.length) continue;
        const ai = aiProvenanceOf(items[0]) ?? {};
        groups.push({
          questionId,
          version,
          name,
          locale,
          kind,
          // A connected program writes the mark itself, so the time may be any text.
          ...(typeof ai.generatedAt === 'string' && !Number.isNaN(Date.parse(ai.generatedAt))
            ? { generatedAt: ai.generatedAt }
            : {}),
          ...(typeof ai.model === 'string' && ai.model ? { model: ai.model } : {}),
          items: items.map((item) => draftText(kind, item, choices))
        });
      }
    }
  }
  return groups;
}

/** The choices of a question whose argument drafts name one. A question that cannot be read has none, and its drafts show the choice's id. */
async function choicesOf(
  writer: AiDraftReader,
  questionId: string,
  argumentDrafts: ReadonlyArray<StoredItem>
): Promise<Array<AdminChoice>> {
  if (!argumentDrafts.some((item) => typeof item.choiceId === 'string')) return [];
  const read = await writer.getQuestion(questionId);
  return read.type === 'success' ? (read.question.choices ?? []) : [];
}

/** A draft as the reader sees it. */
function draftText(kind: AiDraftKind, item: StoredItem, choices: ReadonlyArray<AdminChoice>): AiDraftItem {
  if (kind === 'arguments') {
    const lines = Array.isArray(item.arguments)
      ? item.arguments.map((line) => (isPlainObject(line) ? printed(line.content) : '')).filter(Boolean)
      : [];
    const choiceId = printed(item.choiceId);
    const option = choiceId ? (choices.find(({ id }) => id === choiceId)?.label ?? choiceId) : undefined;
    if (isArgumentType(item.type)) return { argumentType: item.type, ...(option ? { option } : {}), lines };
    const heading = [printed(item.type), choiceId].filter(Boolean).join(' ');
    return { ...(heading ? { heading } : {}), lines };
  }
  const heading =
    printed(item.title) ||
    (Array.isArray(item.triggers) && typeof item.triggers[0] === 'string' ? item.triggers[0] : '');
  return { ...(heading ? { heading } : {}), lines: [printed(item.content)].filter(Boolean) };
}

function isArgumentType(value: unknown): value is ArgumentType {
  return Object.values(ARGUMENT_TYPE).some((type) => type === value);
}

/** A value as a template prints it. */
function printed(value: unknown): string {
  return value === undefined || value === null ? '' : String(value);
}

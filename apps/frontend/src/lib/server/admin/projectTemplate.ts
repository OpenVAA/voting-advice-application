import {
  AdminQuestionCategoryInterchangeRowSchema,
  AdminQuestionInterchangeRowSchema,
  collectionsOf,
  isPlainObject,
  ORGANIZATION_COLLECTION,
  STRUCTURE_FORMAT,
  supportedLocaleCodes
} from '@openvaa/app-shared';
import { z } from 'zod';
import { columnOf } from '#lib/admin/collections/collectionDescription.ts';
import { ENTITY_PLANNER_KEYS } from '#lib/admin/entities/import/entityRules.ts';
import { OWN_SETTINGS, SOURCE_READS } from './projectCopy';
import type { RefusedRow } from '#lib/admin/collections/import/importPlan.type.ts';
import type { AdminWriter, CollectionRow, OperatorWriteOutcome } from '#lib/api/adminWriter.ts';
import type { ProjectCopySource } from './projectCopy';
import type { QuestionReadWriter } from './questionReader';

/**
 * Templates: the set-up of a project as a copy reads it, stored whole. An operator publishes one, and any administrator copies from it with {@link copyProject}, as from a project of their own, without access to the project it was taken from. It changes only when it is published again.
 */

/** The outcome of publishing a template. `refusedRows`: the project holds rows that no copy could take, such as one without an external id. */
export type PublishProjectTemplateOutcome = OperatorWriteOutcome | { type: 'refusedRows'; items: Array<RefusedRow> };

/** The template as a copy's source, or why there is none. `outdated`: it has to be published again before it can be copied. */
export type ProjectTemplateSourceOutcome =
  | { type: 'success'; source: ProjectCopySource }
  | { type: 'not-found' }
  | { type: 'outdated' }
  | { type: 'forbidden' }
  | { type: 'failure' };

/**
 * Publish the set-up of a project as a template. It holds what a copy can take of the project and nothing else: no candidate, test party, answer, nomination, person, or setting that belongs to the project alone.
 * @param writer - The caller's writer of the project, who operates the deployment.
 * @param description - What the template holds, for those who choose one.
 */
export async function publishProjectTemplate(
  writer: AdminWriter,
  description: string
): Promise<PublishProjectTemplateOutcome> {
  const content = await contentOf(writer);
  if ('type' in content) return content;
  return writer.writeProjectTemplate(writer.projectId, description, { version: TEMPLATE_VERSION, content });
}

/** The version of {@link TemplateContentSchema}, raised when a migration rewrites stored settings, texts or the values of the rows a template holds. A template of another version has to be published again. */
const TEMPLATE_VERSION = 1;

async function contentOf(
  writer: AdminWriter
): Promise<TemplateContent | Extract<PublishProjectTemplateOutcome, { type: 'refusedRows' }> | { type: 'failure' }> {
  const byTable = new Map<string, Map<string, CollectionRow>>();
  const questionRows = writer.listQuestionInterchangeRows();
  /** Reads as the writer does and keeps every column read of each row but the test ones, of an image only whether there is one. */
  const recorder: QuestionReadWriter & Pick<AdminWriter, 'listCollectionRows'> = {
    async listCollectionRows(table, columns) {
      const read = await writer.listCollectionRows(table, columns);
      if (read.type !== 'success') return read;
      const kept = byTable.get(table) ?? new Map<string, CollectionRow>();
      for (const row of read.rows.filter(({ is_test }) => is_test !== true))
        kept.set(row.id, {
          ...kept.get(row.id),
          ...row,
          ...('image' in row && { image: row.image == null ? null : true })
        });
      byTable.set(table, kept);
      return read;
    },
    listQuestionInterchangeRows: () => questionRows,
    listScopeExternalIds: () => writer.listScopeExternalIds(),
    getQuestionAnswerCounts: () => writer.getQuestionAnswerCounts(),
    questionAnswersFit: (items) => writer.questionAnswersFit(items)
  };
  const locales = supportedLocaleCodes();
  const [project, questions, settings, texts, reads] = await Promise.all([
    writer.getProjectSettings(),
    questionRows,
    writer.getStoredSettings(),
    writer.getStoredCustomization(),
    Promise.all(Object.values(SOURCE_READS).map((read) => read(recorder, locales)))
  ]);
  const refused = reads.filter((read) => read.type === 'refusedRows');
  if (refused.length > 0) return { type: 'refusedRows', items: refused.flatMap(({ items }) => items) };
  if (
    project.type !== 'success' ||
    settings.type !== 'success' ||
    texts.type !== 'success' ||
    questions.type !== 'success' ||
    reads.some(({ type }) => type !== 'success')
  )
    return { type: 'failure' };
  const { default_locale, locales: offered } = project.project;
  const { translationOverrides } = texts.customization;
  return {
    project: { default_locale, locales: offered },
    rows: Object.fromEntries([...byTable].map(([table, rows]) => [table, [...rows.values()]])),
    categories: questions.categories,
    questions: questions.questions,
    questionImages: questions.imageCount,
    settings: Object.fromEntries(
      Object.entries(isPlainObject(settings.settings) ? settings.settings : {}).filter(
        ([key]) => !OWN_SETTINGS.includes(key)
      )
    ),
    texts: isPlainObject(translationOverrides) ? translationOverrides : {}
  };
}

const RowSchema = z.looseObject({ id: z.string(), external_id: z.string().nullable(), updated_at: z.string() });

/** What a template holds. `rows` are those of the electoral structure and the organizations, by table, each with every column that a copy reads. */
const TemplateContentSchema = z.strictObject({
  project: z.strictObject({ default_locale: z.string(), locales: z.array(z.string()).nullable() }),
  rows: z.record(z.string(), z.array(RowSchema)).refine(hasEveryColumn),
  categories: z.array(AdminQuestionCategoryInterchangeRowSchema.omit({ image: true })),
  questions: z.array(AdminQuestionInterchangeRowSchema.omit({ image: true })),
  questionImages: z.number().int(),
  settings: z.record(z.string(), z.unknown()),
  texts: z.record(z.string(), z.unknown())
});

type TemplateContent = z.infer<typeof TemplateContentSchema>;

function hasEveryColumn(rows: Readonly<Record<string, ReadonlyArray<object>>>): boolean {
  return [...collectionsOf(STRUCTURE_FORMAT), ['organizations', ORGANIZATION_COLLECTION] as const].every(
    ([name, collection]) => {
      const columns = Object.keys(collection.fields)
        .filter((key) => !ENTITY_PLANNER_KEYS.includes(key))
        .map((key) => columnOf(collection, key));
      return (rows[name] ?? []).every((row) => columns.every((column) => Object.hasOwn(row, column)));
    }
  );
}

/**
 * The template that a project publishes, to copy from with {@link copyProject}.
 * @param writer - The caller's writer of any project.
 * @param projectId - The project the template was taken from.
 */
export async function projectTemplateSource(
  writer: Pick<AdminWriter, 'getProjectTemplate'>,
  projectId: string
): Promise<ProjectTemplateSourceOutcome> {
  const read = await writer.getProjectTemplate(projectId);
  if (read.type !== 'success') return read;
  if (read.template.version !== TEMPLATE_VERSION) return { type: 'outdated' };
  const parsed = TemplateContentSchema.safeParse(read.template.content);
  return parsed.success ? { type: 'success', source: sourceOf(parsed.data) } : { type: 'outdated' };
}

/** The reads of a copy, answered from a template, which has no answers to its questions. */
function sourceOf({
  project,
  rows,
  categories,
  questions,
  questionImages,
  settings,
  texts
}: TemplateContent): ProjectCopySource {
  function externalIdsOf(table: string) {
    return (rows[table] ?? []).map(({ id, external_id }) => ({ id, external_id }));
  }
  return {
    getProjectSettings: async () => ({ type: 'success', project }),
    getStoredSettings: async () => ({ type: 'success', settings }),
    getStoredCustomization: async () => ({
      type: 'success',
      customization: { translationOverrides: texts },
      version: null
    }),
    listCollectionRows: async (table) => ({ type: 'success', rows: structuredClone(rows[table] ?? []) }),
    listQuestionInterchangeRows: async () => ({
      type: 'success',
      categories: structuredClone(categories),
      questions: structuredClone(questions),
      imageCount: questionImages
    }),
    listScopeExternalIds: async () => ({
      type: 'success',
      elections: externalIdsOf('elections'),
      constituencies: externalIdsOf('constituencies')
    }),
    getQuestionAnswerCounts: async () => ({ type: 'success', counts: new Map() }),
    questionAnswersFit: async () => ({ type: 'success', fits: {} })
  };
}

import { isPlainObject, STRUCTURE_FORMAT, supportedLocaleCodes } from '@openvaa/app-shared';
import { z } from 'zod';
import { ENTITY_PLANNER_KEYS } from '#lib/admin/entities/import/entityRules.ts';
import { ORGANIZATION_FORMAT, OWN_SETTINGS } from './projectCopy';
import { readStoredRows } from './storedRows';
import type {
  AccountOperationOutcome,
  AdminWriter,
  CollectionRow,
  QuestionCategoryInterchangeRow,
  QuestionInterchangeRow
} from '#lib/api/adminWriter.ts';
import type { ProjectCopySource } from './projectCopy';

/**
 * Templates: the set-up of a project as a copy reads it, stored whole. An operator publishes one, and any administrator copies from it with {@link copyProject}, as from a project of their own, without access to the project it was taken from. It changes only when it is published again.
 */

/** The version of {@link TemplateContentSchema}. A template of another version has to be published again. */
const TEMPLATE_VERSION = 1;

const RowSchema = z.looseObject({ id: z.string(), external_id: z.string().nullable(), updated_at: z.string() });

/** What a template holds. `rows` are those of the electoral structure and the organizations, by table. */
const TemplateContentSchema = z.strictObject({
  project: z.strictObject({ default_locale: z.string(), locales: z.array(z.string()).nullable() }),
  rows: z.record(z.string(), z.array(RowSchema)),
  categories: z.array(RowSchema),
  questions: z.array(RowSchema),
  questionImages: z.number().int(),
  settings: z.record(z.string(), z.unknown()),
  texts: z.record(z.string(), z.unknown())
});

type TemplateContent = z.infer<typeof TemplateContentSchema>;

/** The outcome of publishing a template. `unfit`: the project holds something that no copy could take, such as two rows with one external id. */
export type PublishTemplateOutcome = AccountOperationOutcome | { type: 'unfit' };

/** The template as a copy's source, or why there is none. `outdated`: it has to be published again before it can be copied. */
export type ProjectTemplateSourceOutcome =
  | { type: 'success'; source: ProjectCopySource }
  | { type: 'not-found' }
  | { type: 'outdated' }
  | { type: 'forbidden' }
  | { type: 'failure' };

/**
 * Publish the set-up of a project as a template. It holds what a copy can take of the project and nothing else: no candidate, answer, nomination, person, or setting that belongs to the project alone.
 * @param writer - The caller's writer of the project, who operates the deployment.
 * @param projectId - The writer's project.
 * @param description - What the template holds, for those who choose one.
 */
export async function publishProjectTemplate(
  writer: AdminWriter,
  projectId: string,
  description: string
): Promise<PublishTemplateOutcome> {
  const content = await contentOf(writer);
  if ('type' in content) return content;
  return writer.writeProjectTemplate(projectId, description, { version: TEMPLATE_VERSION, content });
}

async function contentOf(writer: AdminWriter): Promise<TemplateContent | { type: 'failure' | 'unfit' }> {
  const byTable = new Map<string, Map<string, CollectionRow>>();
  /** Reads as the writer does and keeps every column read of each row. */
  const recorder: Pick<AdminWriter, 'listCollectionRows'> = {
    async listCollectionRows(table, columns) {
      const read = await writer.listCollectionRows(table, columns);
      if (read.type !== 'success') return read;
      const kept = byTable.get(table) ?? new Map<string, CollectionRow>();
      for (const row of read.rows) kept.set(row.id, { ...kept.get(row.id), ...row });
      byTable.set(table, kept);
      return read;
    }
  };
  const locales = supportedLocaleCodes();
  const [project, structure, organizations, questions, settings, texts] = await Promise.all([
    writer.getProjectSettings(),
    readStoredRows(STRUCTURE_FORMAT, recorder, locales),
    readStoredRows(ORGANIZATION_FORMAT, recorder, locales, {
      virtual: ENTITY_PLANNER_KEYS,
      complete: () => ({ type: 'success' })
    }),
    writer.listQuestionInterchangeRows(),
    writer.getStoredSettings(),
    writer.getStoredCustomization()
  ]);
  if (structure.type === 'refusedRows' || organizations.type === 'refusedRows') return { type: 'unfit' };
  if (
    project.type !== 'success' ||
    structure.type !== 'success' ||
    organizations.type !== 'success' ||
    questions.type !== 'success' ||
    settings.type !== 'success' ||
    texts.type !== 'success'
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
  if (read.type !== 'success') return read.type === 'invalid' ? { type: 'failure' } : read;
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
      categories: structuredClone(categories) as Array<QuestionCategoryInterchangeRow>,
      questions: structuredClone(questions) as Array<QuestionInterchangeRow>,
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

/**
 * What the Admin App's page for trying the apps does on the server: read the test candidates and parties, invent new ones from the project's own elections and questions, and remove them all.
 */

import { fail } from '@sveltejs/kit';
import {
  manyTestContestants,
  MAX_TEST_CONTESTANTS,
  oneTestContestant
} from '#lib/admin/testContestants/testContestants.ts';
import { catalogMessageIn, catalogMessageInEach } from '#lib/i18n/wrapper.ts';
import { adminRpcFailure, internalError } from './actionFailures';
import { constituenciesByElection } from './structureRows';
import type { ServedEntityType } from '@openvaa/app-shared';
import type { QuestionType } from '@openvaa/data';
import type { TestLevel, TestSource } from '#lib/admin/testContestants/testContestants.ts';
import type { AdminWriter } from '#lib/api/adminWriter.ts';
import type { NewTestContestants, TestContestants } from '#lib/api/base/adminWriter/contestants.type.ts';

const LOG_PREFIX = '[Admin App test contestants]';

type Reader = Pick<AdminWriter, 'listCollectionRows' | 'listQuestionInterchangeRows' | 'listTestContestants'>;
type Writer = Reader & Pick<AdminWriter, 'addTestContestants'>;

/**
 * Add test parties, each nominated in every contest, with candidates of each in each constituency, as far as there is room.
 * @param writer - The admin's writer.
 * @param locales - The languages of the project, its default first, in which the stored texts are written.
 * @param options - How many parties, and how many candidates of each in one constituency.
 * @returns `{ type: 'added', organizations, candidates }`, 422 `test-contestant-limit` when there is no room, 409 `feature-not-allowed`, 409 `no-contests` when the project has no constituency of an election, 403 or 500.
 */
export async function addManyTestContestants(
  writer: Writer,
  locales: ReadonlyArray<string>,
  { organizations, listSize }: { organizations: number; listSize: number }
) {
  const read = await readSource(writer, locales);
  if (!read) return internalError(LOG_PREFIX, 'addTestContestants.read');
  if (read.room <= 0) return fail(422, { type: 'test-contestant-limit' as const });
  if (read.source.elections.every(({ constituencyIds }) => constituencyIds.length === 0)) {
    return fail(409, { type: 'no-contests' as const });
  }
  return add(
    writer,
    manyTestContestants(read.source, { organizations, listSize, room: read.room }),
    'addTestContestants'
  );
}

/**
 * Add one test candidate or party, filled in as far as the level says. A candidate stands under the first test party the project holds, if any.
 * @param writer - The admin's writer.
 * @param locales - The languages of the project, its default first.
 * @param options - The entity type and the level.
 * @returns As {@link addManyTestContestants}, without `no-contests`.
 */
export async function addOneTestContestant(
  writer: Writer,
  locales: ReadonlyArray<string>,
  { entityType, level }: { entityType: ServedEntityType; level: TestLevel }
) {
  const read = await readSource(writer, locales);
  if (!read) return internalError(LOG_PREFIX, 'addTestContestant.read');
  if (read.room <= 0) return fail(422, { type: 'test-contestant-limit' as const });
  return add(
    writer,
    oneTestContestant(read.source, { entityType, level, organizationId: read.held.organizations[0]?.id }),
    'addTestContestant'
  );
}

/**
 * Remove every test candidate and party of the project.
 * @param writer - The admin's writer.
 * @returns `{ type: 'removed', removed }`, 403 or 500.
 */
export async function removeTestContestants(writer: Pick<AdminWriter, 'removeTestContestants'>) {
  const outcome = await writer.removeTestContestants();
  if (outcome.type !== 'success') return adminRpcFailure(outcome, LOG_PREFIX, 'removeTestContestants');
  return { type: 'removed' as const, removed: outcome.removed };
}

async function add(writer: Writer, contestants: NewTestContestants, call: string) {
  const outcome = await writer.addTestContestants(contestants);
  if (outcome.type === 'test-contestant-limit') return fail(422, { type: outcome.type });
  if (outcome.type === 'feature-not-allowed') return fail(409, { type: outcome.type });
  if (outcome.type !== 'success') return adminRpcFailure(outcome, LOG_PREFIX, call);
  return { type: 'added' as const, organizations: outcome.organizations, candidates: outcome.candidates };
}

/** What new test contestants are drawn from, those the project holds, and how many more it has room for; nothing when a read fails. */
async function readSource(
  writer: Reader,
  locales: ReadonlyArray<string>
): Promise<{ source: TestSource; held: TestContestants; room: number } | undefined> {
  const [elections, groups, questions, held] = await Promise.all([
    writer.listCollectionRows('elections', ['id', 'constituency_group_ids']),
    writer.listCollectionRows('constituency_groups', ['id', 'constituency_ids']),
    writer.listQuestionInterchangeRows(),
    writer.listTestContestants()
  ]);
  if (
    elections.type !== 'success' ||
    groups.type !== 'success' ||
    questions.type !== 'success' ||
    held.type !== 'success'
  ) {
    return undefined;
  }

  const constituencies = constituenciesByElection(elections.rows, groups.rows);
  const infoCategories = new Set(
    questions.categories.filter(({ category_type }) => category_type === 'info').map(({ id }) => id)
  );

  return {
    held,
    room: MAX_TEST_CONTESTANTS - held.organizations.length - held.candidates.length,
    source: {
      elections: elections.rows.map(({ id }) => ({ id, constituencyIds: constituencies.get(id) ?? [] })),
      questions: questions.questions
        .filter(({ draft }) => !draft)
        .map(({ id, type, category_id, choices, custom_data, entity_type }) => ({
          id,
          type: type as QuestionType,
          info: infoCategories.has(category_id),
          choices,
          customData: custom_data,
          entityType: entity_type
        })),
      texts: {
        organizationName: (letter) => catalogMessageInEach('adminApp.tryApps.generated.partyName', { letter }, locales),
        organizationShortName: (letter) =>
          catalogMessageInEach('adminApp.tryApps.generated.partyShortName', { letter }, locales),
        lastNames: catalogMessageIn('adminApp.tryApps.generated.lastNames', {}, locales[0]).split('|'),
        info: catalogMessageInEach('adminApp.tryApps.generated.info', {}, locales),
        answer: catalogMessageInEach('adminApp.tryApps.generated.answer', {}, locales)
      },
      organizationsHeld: held.organizations.length,
      random: Math.random
    }
  };
}

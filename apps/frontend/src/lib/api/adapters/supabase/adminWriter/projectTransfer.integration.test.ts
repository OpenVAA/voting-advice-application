// @vitest-environment node
/**
 * The export and import of a project against a live local Supabase, called as any server code can call them: with a writer of an explicit project, and with no page and no request.
 *
 * What it proves, with `A`, `B`, `C` and `D` empty projects the file creates and `ADMIN` an administrator of each:
 *
 * 1. **One file fills an empty project**, in one commit: a structure, questions and entities that name each other, with nominations, answers, an invitation by email and a registration code.
 * 2. **An export holds no code, no identifier and no address that was not asked for.** The export of `A` with its answers is searched as text for each.
 * 3. **An export holds the addresses when they are asked for, and never a code.**
 * 4. **The export of `A` imported into `B` shows voters the same content**, read as an anonymous voter through the app's own data provider, and `B` exports the same document.
 * 5. **Importing the file again changes nothing.**
 * 6. **A copy of the set-up of `A` into `C` holds the structure, the questions, the organizations, the settings and the texts**, the settings naming the rows of `C`, the organizations without answers, and no candidate, nomination or invitation. A candidate without an external id does not stop it. Copying again changes nothing.
 * 7. **A template of `A` holds the questions as `A` does**: a copy from it into `D`, an empty project, exports the categories and questions that `A` exports.
 * 8. **A published question arrives as a draft in a project with a language it is not written in**, its category too, and stays so when copied again. A copy that its answers would not fit is refused.
 *
 * Gating and cleaning up are those of `supabaseAdminWriter.integration.test.ts`: the file skips without `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY`, throws instead when `ADMIN_WRITER_INTEGRATION_REQUIRED=1`, and deletes its projects and its user at the end.
 */

import { PROJECT_FORMAT } from '@openvaa/app-shared';
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { exportProject, importProject } from '#lib/server/admin/projectContent.ts';
import { copyProject, PROJECT_COPY_PARTS } from '#lib/server/admin/projectCopy.ts';
import { projectTemplateSource, publishProjectTemplate } from '#lib/server/admin/projectTemplate.ts';
import { SupabaseAdminWriter } from './supabaseAdminWriter';
import { SupabaseDataProvider } from '../dataProvider/supabaseDataProvider';
import type { Database } from '@openvaa/supabase-types';
import type { SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL ?? '';
const PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY ?? '';
const SECRET_KEY = process.env.SUPABASE_SECRET_KEY ?? '';
const hasSupabase = Boolean(SUPABASE_URL && PUBLISHABLE_KEY && SECRET_KEY);

if (process.env.ADMIN_WRITER_INTEGRATION_REQUIRED === '1' && !hasSupabase)
  throw new Error(
    'ADMIN_WRITER_INTEGRATION_REQUIRED=1 but SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY or SUPABASE_SECRET_KEY is unset, so this file would skip instead of running.'
  );

/** The project `seed.sql` creates. */
const DEFAULT_PROJECT_ID = '00000000-0000-0000-0000-000000000001';
const HANG_GUARD_MS = 120_000;
const LOCALES = ['en', 'fi'];
const RUN_ID = crypto.randomUUID();
const PASSWORD = `Pw-${RUN_ID}`;
const INVITED_ADDRESS = `transfer-invited-${RUN_ID}@example.test`;

/** A small project whose every kind of row names another one of the same file. */
const DOCUMENT = {
  format: PROJECT_FORMAT.format,
  version: PROJECT_FORMAT.version,
  elections: [
    {
      external_id: 'el-council',
      name: { en: 'Council election', fi: 'Valtuustovaalit' },
      election_date: '2027-04-18',
      nomination_shape: 'organization_list',
      current_round: 1,
      constituency_groups: ['cg-towns'],
      sort_order: 1
    }
  ],
  constituency_groups: [
    { external_id: 'cg-towns', name: { en: 'Towns', fi: 'Kaupungit' }, constituencies: ['co-north', 'co-south'] }
  ],
  constituencies: [
    { external_id: 'co-north', name: { en: 'North', fi: 'Pohjoinen' }, sort_order: 1 },
    { external_id: 'co-south', name: { en: 'South', fi: 'Etelä' }, sort_order: 2 }
  ],
  question_categories: [
    {
      external_id: 'qc-taxes',
      name: { en: 'Taxes', fi: 'Verot' },
      category_type: 'opinion',
      draft: false,
      sort_order: 1
    }
  ],
  questions: [
    {
      external_id: 'q-lower',
      type: 'singleChoiceOrdinal',
      category: 'qc-taxes',
      name: { en: 'Taxes should be lowered.', fi: 'Veroja pitäisi laskea.' },
      choices: [
        { id: '1', label: { en: 'Disagree', fi: 'Eri mieltä' }, normalizableValue: 1 },
        { id: '2', label: { en: 'Agree', fi: 'Samaa mieltä' }, normalizableValue: 2 }
      ],
      allow_open: true,
      elections: ['el-council'],
      draft: false,
      sort_order: 1
    },
    {
      external_id: 'q-draft',
      type: 'text',
      category: 'qc-taxes',
      name: { en: 'Not asked yet', fi: 'Ei vielä kysytty' },
      draft: true,
      sort_order: 2
    }
  ],
  organizations: [
    {
      external_id: 'or-green',
      name: { en: 'Greens', fi: 'Vihreät' },
      confirmed: true,
      nominations: [{ election: 'el-council', constituency: 'co-north', confirmed: true }],
      answers: { 'q-lower': { value: '1' } }
    }
  ],
  candidates: [
    {
      external_id: 'ca-aino',
      first_name: 'Aino',
      last_name: 'Virtanen',
      confirmed: true,
      nominations: [
        {
          election: 'el-council',
          constituency: 'co-north',
          organization: 'or-green',
          election_symbol: '2',
          confirmed: true
        }
      ],
      answers: { 'q-lower': { value: '2', info: { en: 'Yes, soon.', fi: 'Kyllä, pian.' } } },
      invitation: INVITED_ADDRESS
    },
    {
      external_id: 'ca-otso',
      first_name: 'Otso',
      last_name: 'Niemi',
      confirmed: true,
      nominations: [
        {
          election: 'el-council',
          constituency: 'co-north',
          organization: 'or-green',
          election_symbol: '3',
          confirmed: true
        }
      ],
      invitation: 'code'
    }
  ],
  factions: [],
  alliances: []
};

describe.skipIf(!hasSupabase)('A project exported and imported against the local database', () => {
  let service: SupabaseClient<Database>;
  let client: SupabaseClient<Database>;
  let A: string;
  let B: string;
  let C: string;
  let D: string;
  let withoutFinnish: string;
  let withFinnish: string;
  let userId: string;
  let exported: Record<string, unknown>;
  let code: string;

  function writerOf(projectId: string): SupabaseAdminWriter {
    return new SupabaseAdminWriter({ fetch, client, projectId });
  }

  async function createProject(name: string, locales: Array<string> = LOCALES): Promise<string> {
    const { data: home } = await service.from('projects').select('account_id').eq('id', DEFAULT_PROJECT_ID).single();
    const { data, error } = await service
      .from('projects')
      .insert({
        account_id: home!.account_id,
        name: `${name} ${RUN_ID}`,
        default_locale: 'en',
        locales,
        open_for_voters: true
      })
      .select('id')
      .single();
    if (error) throw new Error(`insert project failed: ${error.message}`);
    const settings = {
      access: { contestantEditing: 'open' },
      contestantApp: { servedEntityTypes: { candidate: { registrationModes: ['email', 'code'] } } }
    };
    const { error: settingsError } = await service
      .from('app_settings')
      .upsert({ project_id: data.id, settings }, { onConflict: 'project_id' });
    if (settingsError) throw new Error(`write settings failed: ${settingsError.message}`);
    const { error: grantError } = await service
      .from('grants')
      .insert({ user_id: userId, scope: 'project', role: 'admin', target_id: data.id });
    if (grantError) throw new Error(`insert grant failed: ${grantError.message}`);
    return data.id;
  }

  async function exportOf(projectId: string, options: { answers?: boolean; addresses?: boolean } = {}) {
    const outcome = await exportProject(writerOf(projectId), { locales: LOCALES, ...options });
    if (outcome.type !== 'exported') throw new Error(JSON.stringify(outcome));
    return outcome.document;
  }

  function importInto(projectId: string, document: object) {
    return importProject(writerOf(projectId), document, { locales: LOCALES });
  }

  /** What an anonymous voter's app reads of a project, each row named by its external id, or by what it is where it has none. */
  async function voterContent(projectId: string): Promise<unknown> {
    const anonymous = createClient<Database>(SUPABASE_URL, PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const provider = new SupabaseDataProvider({ fetch, client: anonymous, projectId });
    const content = {
      elections: await provider.getElectionData({ locale: 'fi' }),
      constituencies: await provider.getConstituencyData({ locale: 'fi' }),
      questions: await provider.getQuestionData({ locale: 'fi' }),
      nominations: await provider.getNominationData({ locale: 'fi' })
    };
    let text = JSON.stringify(content);
    for (const table of [
      'elections',
      'constituency_groups',
      'constituencies',
      'question_categories',
      'questions',
      'organizations',
      'candidates'
    ] as const) {
      const { data } = await service.from(table).select('id, external_id').eq('project_id', projectId);
      for (const { id, external_id } of data ?? []) text = text.replaceAll(id, external_id!);
    }
    const { data: nominations } = await service.from('nominations').select('*').eq('project_id', projectId);
    for (const { id, candidate_id, organization_id } of nominations ?? []) {
      const { data } = candidate_id
        ? await service.from('candidates').select('external_id').eq('id', candidate_id).single()
        : await service.from('organizations').select('external_id').eq('id', organization_id!).single();
      text = text.replaceAll(id, `nomination of ${data!.external_id}`);
    }
    const read = JSON.parse(text.replaceAll(projectId, 'project')) as Record<string, unknown>;
    return untimed({
      ...read,
      constituencies: sorted(read.constituencies),
      nominations: sorted(read.nominations)
    });
  }

  /** Every list in the order of its values, for the nominations without an order and the members of a group, which are answered in that of their identifiers. */
  function sorted(value: unknown): unknown {
    if (Array.isArray(value)) {
      const own = value.map((each) => ({ each: sorted(each), key: JSON.stringify(sorted(each)) }));
      return own.sort((a, b) => a.key.localeCompare(b.key)).map(({ each }) => each);
    }
    if (typeof value !== 'object' || value === null) return value;
    return Object.fromEntries(Object.entries(value).map(([key, own]) => [key, sorted(own)]));
  }

  /** Without the times the rows were written at, which are the project's own. */
  function untimed(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(untimed);
    if (typeof value !== 'object' || value === null) return value;
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => key !== 'createdAt' && key !== 'updatedAt')
        .map(([key, own]) => [key, untimed(own)])
    );
  }

  beforeAll(async () => {
    const auth = { persistSession: false, autoRefreshToken: false };
    service = createClient<Database>(SUPABASE_URL, SECRET_KEY, { auth });
    const email = `transfer-admin-${RUN_ID}@example.test`;
    const { data, error } = await service.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
    if (error) throw new Error(`createUser failed: ${error.message}`);
    userId = data.user.id;
    A = await createProject('Transfer A');
    B = await createProject('Transfer B');
    C = await createProject('Transfer C');
    D = await createProject('Transfer D');
    withoutFinnish = await createProject('Transfer drafts from', ['en']);
    withFinnish = await createProject('Transfer drafts to');
    client = createClient<Database>(SUPABASE_URL, PUBLISHABLE_KEY, { auth });
    const { error: signInError } = await client.auth.signInWithPassword({ email, password: PASSWORD });
    if (signInError) throw new Error(`signInWithPassword failed: ${signInError.message}`);
  }, HANG_GUARD_MS);

  afterAll(async () => {
    const { error } = await service
      .from('projects')
      .delete()
      .in(
        'id',
        [A, B, C, D, withoutFinnish, withFinnish].filter((id) => id)
      );
    await service.auth.admin.deleteUser(userId);
    expect(error).toBeNull();
  }, HANG_GUARD_MS);

  it(
    '1. one file fills an empty project',
    async () => {
      const outcome = await importInto(A, DOCUMENT);
      expect(outcome).toMatchObject({
        type: 'imported',
        created: 10,
        updated: 0,
        nominations: 3,
        invited: 1,
        codes: [{ type: 'candidate', external_id: 'ca-otso' }]
      });
      if (outcome.type === 'imported') code = outcome.codes[0].code;
      expect(code).not.toBe('');
    },
    HANG_GUARD_MS
  );

  it(
    '2. an export holds no code, no identifier and no address',
    async () => {
      exported = await exportOf(A);
      const text = JSON.stringify(exported);
      expect(exported.candidates).toHaveLength(2);
      expect(text).toContain('Yes, soon.');
      expect(text).not.toContain(code);
      expect(text).not.toContain('@');
      expect(text).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
      expect(text).not.toContain('invitation');
    },
    HANG_GUARD_MS
  );

  it(
    '3. an export holds the addresses when they are asked for, and never a code',
    async () => {
      const text = JSON.stringify(await exportOf(A, { answers: false, addresses: true }));
      expect(text).toContain(INVITED_ADDRESS);
      expect(text).not.toContain(code);
      expect(text).not.toContain('Yes, soon.');
    },
    HANG_GUARD_MS
  );

  it(
    '4. the export imported into another project shows voters the same content',
    async () => {
      expect(await importInto(B, exported)).toMatchObject({
        type: 'imported',
        created: 10,
        nominations: 3,
        invited: 0,
        codes: []
      });
      const content = await voterContent(A);
      expect(JSON.stringify(content)).toContain('Virtanen');
      expect(await voterContent(B)).toEqual(content);
      expect(await exportOf(B)).toEqual(exported);
    },
    HANG_GUARD_MS
  );

  it(
    '5. importing the file again changes nothing',
    async () => {
      expect(await importInto(B, exported)).toEqual({ type: 'unchanged', leftOutLinks: 0, notices: [] });
    },
    HANG_GUARD_MS
  );

  it(
    '6. a copy holds the set-up and nobody of the source, and copying again changes nothing',
    async () => {
      const { data: election } = await service.from('elections').select('id').eq('project_id', A).single();
      const resultsPreview = { enabled: true, electionId: election!.id };
      const saved = await writerOf(A).saveAppSettings(
        [{ path: ['questions'] }],
        [{ path: ['questions'], value: { resultsPreview } }]
      );
      expect(saved).toEqual({ type: 'saved' });
      const texts = { 'dynamic.appName': { fi: 'Kopion nimi' } };
      expect(await writerOf(A).saveTextOverrides({ 'dynamic.appName': { fi: null } }, texts)).toEqual({
        type: 'saved'
      });

      const { error } = await service
        .from('candidates')
        .insert({ project_id: A, first_name: 'No', last_name: 'External Id' });
      expect(error).toBeNull();

      function copy() {
        return copyProject({ source: writerOf(A), target: writerOf(C), parts: PROJECT_COPY_PARTS });
      }
      const left = { drafts: 0, imageCount: 0, unservedLocales: [], references: 0 };
      expect(await copy()).toEqual(PROJECT_COPY_PARTS.map((part) => ({ part, outcome: { type: 'copied', ...left } })));
      const { elections, constituency_groups, constituencies, question_categories, questions } = exported;
      expect(await exportOf(C)).toMatchObject({
        elections,
        constituency_groups,
        constituencies,
        question_categories,
        questions,
        candidates: []
      });
      const { data: parties } = await service
        .from('organizations')
        .select('external_id, name, confirmed, answers')
        .eq('project_id', C);
      const [{ external_id, name, confirmed }] = DOCUMENT.organizations;
      expect(parties).toEqual([{ external_id, name, confirmed, answers: {} }]);
      for (const table of ['candidates', 'nominations', 'invitations'] as const) {
        const { count } = await service.from(table).select('id', { count: 'exact', head: true }).eq('project_id', C);
        expect(count, table).toBe(0);
      }
      const { data: own } = await service.from('elections').select('id').eq('project_id', C).single();
      const { data: row } = await service
        .from('app_settings')
        .select('settings, customization')
        .eq('project_id', C)
        .single();
      expect(row).toMatchObject({
        settings: { questions: { resultsPreview: { enabled: true, electionId: own!.id } } },
        customization: { translationOverrides: texts }
      });
      expect(await copy()).toEqual(
        PROJECT_COPY_PARTS.map((part) => ({ part, outcome: { type: 'unchanged', ...left } }))
      );
    },
    HANG_GUARD_MS
  );

  it(
    '7. a copy from a template holds the questions of the source',
    async () => {
      const writer = writerOf(A);
      let stored: string | undefined;
      vi.spyOn(writer, 'writeProjectTemplate').mockImplementation(async (_projectId, _description, template) => {
        stored = JSON.stringify(template);
        return { type: 'success' };
      });
      vi.spyOn(writer, 'getProjectTemplate').mockImplementation(async () =>
        stored ? { type: 'success', template: JSON.parse(stored) } : { type: 'not-found' }
      );
      expect(await publishProjectTemplate(writer, 'A council election')).toEqual({ type: 'success' });
      const template = await projectTemplateSource(writer, A);
      if (template.type !== 'success') throw new Error(template.type);
      const result = await copyProject({ source: template.source, target: writerOf(D), parts: PROJECT_COPY_PARTS });
      expect(result.map(({ part, outcome }) => [part, outcome.type])).toEqual(
        PROJECT_COPY_PARTS.map((part) => [part, 'copied'])
      );
      const { question_categories, questions } = exported;
      const document = await exportOf(D);
      expect(document.question_categories).toEqual(question_categories);
      expect(document.questions).toEqual(questions);
    },
    HANG_GUARD_MS
  );

  it(
    '8. copies what cannot be published in the target as drafts, and nothing that answers there would not fit',
    async () => {
      const { category_type, external_id, draft } = DOCUMENT.question_categories[0];
      const question = { external_id: 'q-english', type: 'boolean', category: external_id, name: { en: 'English?' } };
      const document = {
        format: PROJECT_FORMAT.format,
        version: PROJECT_FORMAT.version,
        question_categories: [{ external_id, category_type, draft, name: { en: 'Taxes' } }],
        questions: [{ ...question, draft: false }]
      };
      const imported = await importProject(writerOf(withoutFinnish), document, { locales: ['en'] });
      expect(imported.type).toBe('imported');

      async function copyOnce() {
        const [{ outcome }] = await copyProject({
          source: writerOf(withoutFinnish),
          target: writerOf(withFinnish),
          parts: ['questions']
        });
        return outcome;
      }
      expect(await copyOnce()).toMatchObject({ type: 'copied', drafts: 2 });
      expect(await exportOf(withFinnish)).toMatchObject({
        question_categories: [{ external_id, draft: true }],
        questions: [{ external_id: 'q-english', draft: true }]
      });
      expect(await copyOnce()).toMatchObject({ type: 'unchanged', drafts: 0 });

      const published = await Promise.all([
        service.from('question_categories').update({ draft: false }).eq('project_id', withFinnish),
        service.from('questions').update({ type: 'number', draft: false }).eq('project_id', withFinnish)
      ]);
      expect(published.map(({ error }) => error)).toEqual([null, null]);
      const { data: row } = await service.from('questions').select('id').eq('project_id', withFinnish).single();
      const { error: answerError } = await service
        .from('candidates')
        .insert({ project_id: withFinnish, first_name: 'A', last_name: 'B', answers: { [row!.id]: { value: 5 } } });
      expect(answerError).toBeNull();
      expect(await copyOnce()).toEqual({ type: 'failed', reason: 'answered' });
    },
    HANG_GUARD_MS
  );
});

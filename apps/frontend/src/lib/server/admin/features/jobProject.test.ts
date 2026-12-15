import { describe, expect, it, vi } from 'vitest';
import { condenseArguments } from './condenseArguments';
import { generateQuestionInfo } from './generateQuestionInfo';

/**
 * Two admin jobs started for two projects, interleaved, each read and write under the project of the request that started it.
 *
 * A job outlives its request and builds its own writer from a job source. The source must carry the starting request's own project, never one fixed for the process or one another request set. The first job's first await, its session lookup, is held on a gate while the second job runs to its end, so the first job builds its writer and makes its reads and writes after the second job did.
 *
 * The writer and the job client are faked: `createAdminWriter` records the source it was built from and answers with a writer whose every row write records the project of that source, which is the project the real writer stamps on its `admin_jobs` calls. The data load records the project of the source it reads through and then rejects, which carries each job down its error path to its last row write.
 */

/** The project a job source names, as the fakes read it. */
type ProjectSource = { projectId: string | null };

const mocks = vi.hoisted(() => {
  /** Every row write the jobs made, in order, naming the job and the project its writer was built for. */
  const writes: Array<{ jobId: string; projectId: string | null }> = [];

  /** Every data read the jobs made, in order, naming the election and the project of the source it read through. */
  const reads: Array<{ electionId: string; projectId: string | null }> = [];

  const createAdminWriter = vi.fn((source: ProjectSource) => ({
    updateJobRecord: vi.fn(async ({ jobId }: { jobId: string }) => {
      writes.push({ jobId, projectId: source.projectId });
      return 'running' as const;
    }),
    updateQuestion: vi.fn(async () => ({ type: 'success' }) as const),
    updateQuestionLocale: vi.fn(async () => ({ type: 'success' }) as const)
  }));

  const loadElectionData = vi.fn(async ({ electionId, source }: { electionId: string; source: ProjectSource }) => {
    reads.push({ electionId, projectId: source.projectId });
    throw new Error(`election data unavailable for ${electionId}`);
  });

  return {
    writes,
    reads,
    createAdminWriter,
    loadElectionData,
    createSupabaseJobClient: vi.fn(({ accessToken }: { accessToken: string | undefined }) => ({ accessToken }))
  };
});

vi.mock('#lib/admin/utils/loadElectionData.ts', () => ({ loadElectionData: mocks.loadElectionData }));

vi.mock('#lib/api/adminWriter.ts', () => ({ createAdminWriter: mocks.createAdminWriter }));

vi.mock('#lib/api/dataProvider.ts', () => ({ createSupabaseJobClient: mocks.createSupabaseJobClient }));

vi.mock('../jobs/pipelineController', () => ({
  PipelineController: class {
    error = vi.fn();
    info = vi.fn();
    report = vi.fn();
    warning = vi.fn();
    initializePipeline = vi.fn();
  }
}));

vi.mock('../../llm/llmProvider', () => ({ getLLMProvider: vi.fn() }));

vi.mock('@openvaa/argument-condensation', () => ({ handleQuestion: vi.fn() }));

vi.mock('@openvaa/question-info', () => ({ generateQuestionInfo: vi.fn() }));

const PROJECT_A = '00000000-0000-0000-0000-00000000000a';
const PROJECT_B = '00000000-0000-0000-0000-00000000000b';

/**
 * A promise opened from the outside, the one ordering mechanism of this file.
 * @returns The promise and the function that opens it.
 */
function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

/**
 * Start one job for one project, its session lookup held until `held` opens, and hand back its promise unawaited.
 * @param feature - The job feature to drive.
 * @param args - The job id, the election id, the request's project and the gate its session lookup waits on.
 * @returns The job's promise, which rejects because the data load rejects.
 */
function startJob(
  feature: 'condensation' | 'questionInfo',
  { jobId, electionId, projectId, held }: { jobId: string; electionId: string; projectId: string; held?: Promise<void> }
): Promise<unknown> {
  const source = {
    fetch: (() => Promise.reject(new Error('not a transport'))) as unknown as Fetch,
    locals: {
      projectId,
      safeGetSession: async () => {
        if (held) await held;
        return { session: { access_token: `token-of-${jobId}` }, user: { id: jobId } };
      }
    } as unknown as App.Locals
  };
  const common = { electionId, questionIds: [], source, locale: 'en', jobId };
  return feature === 'condensation' ? condenseArguments(common) : generateQuestionInfo({ ...common, operations: [] });
}

/**
 * Run job A, held at its first await, and job B inside that hold, then let A finish.
 * @param features - The features of job A and job B.
 */
async function interleave(features: ['condensation' | 'questionInfo', 'condensation' | 'questionInfo']): Promise<void> {
  mocks.writes.length = 0;
  mocks.reads.length = 0;
  mocks.createAdminWriter.mockClear();
  const gate = deferred();
  const jobA = startJob(features[0], {
    jobId: 'job-A',
    electionId: 'election-A',
    projectId: PROJECT_A,
    held: gate.promise
  }).catch(() => undefined);
  await startJob(features[1], { jobId: 'job-B', electionId: 'election-B', projectId: PROJECT_B }).catch(
    () => undefined
  );
  gate.resolve();
  await jobA;
}

describe("admin jobs write under their own request's project", () => {
  it.each([
    ['condensation', 'condensation'],
    ['questionInfo', 'questionInfo'],
    ['condensation', 'questionInfo']
  ] as const)('two interleaved jobs (%s, %s) each build, read and write for their own project', async (a, b) => {
    await interleave([a, b]);

    // The interleave happened: B read and wrote before A did.
    expect(mocks.reads.map(({ electionId }) => electionId)).toEqual(['election-B', 'election-A']);
    expect(mocks.writes.map(({ jobId }) => jobId)).toEqual(['job-B', 'job-A']);

    expect(mocks.createAdminWriter.mock.calls.map(([source]) => source.projectId)).toEqual([PROJECT_B, PROJECT_A]);
    expect(mocks.reads).toEqual([
      { electionId: 'election-B', projectId: PROJECT_B },
      { electionId: 'election-A', projectId: PROJECT_A }
    ]);
    expect(mocks.writes).toEqual([
      { jobId: 'job-B', projectId: PROJECT_B },
      { jobId: 'job-A', projectId: PROJECT_A }
    ]);
  });
});

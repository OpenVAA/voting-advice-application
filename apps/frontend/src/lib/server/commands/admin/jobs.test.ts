/**
 * The Commands on the jobs of a language model: the languages each takes, the database's answer to the start of a job, and what the job is given.
 *
 * @vitest-environment node
 */
import { log } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runTestCommand } from '#lib/testing/adminCommands.testUtils.ts';
import type { JobRequest } from '#lib/server/admin/jobs/jobSource.ts';

const jobs = vi.hoisted(() => ({ condenseArguments: vi.fn(), generateQuestionInfo: vi.fn() }));
vi.mock('#lib/server/admin/features/condenseArguments.ts', () => ({ condenseArguments: jobs.condenseArguments }));
vi.mock('#lib/server/admin/features/generateQuestionInfo.ts', () => ({
  generateQuestionInfo: jobs.generateQuestionInfo
}));

const writer = { startJobRecord: vi.fn(), stopJobs: vi.fn(), getStoredSettings: vi.fn() };
const jobRequest = { fetch, locals: {} } as unknown as JobRequest;

const ELECTION = '11111111-1111-4111-8111-111111111111';
const JOB = { electionId: ELECTION, questionIds: [], language: 'en' };
const PAYLOADS = {
  condenseArguments: JOB,
  generateQuestionInfo: {
    ...JOB,
    operations: ['terms'],
    sectionTopics: [],
    customInstructions: ' ',
    questionContext: ' Local politics '
  }
};
type JobName = keyof typeof PAYLOADS;
const JOB_NAMES = Object.keys(PAYLOADS) as Array<JobName>;

function run(name: JobName, change: object = {}) {
  return runTestCommand(name, { ...PAYLOADS[name], ...change }, { writer, jobRequest });
}

beforeEach(() => {
  for (const mock of [...Object.values(jobs), ...Object.values(writer)]) mock.mockReset();
  for (const job of Object.values(jobs)) job.mockResolvedValue({ type: 'success' });
  writer.startJobRecord.mockResolvedValue({ type: 'success', job: { id: 'job-1' } });
  writer.getStoredSettings.mockResolvedValue({ type: 'success', settings: { privacy: { aiProcessing: true } } });
});
afterEach(() => vi.restoreAllMocks());

describe.each(JOB_NAMES)('%s', (name) => {
  it("starts the job with the request's own source and answers when it has ended", async () => {
    expect(await run(name)).toMatchObject({ type: 'success', data: { type: 'done' } });
    expect(writer.startJobRecord).toHaveBeenCalledWith(expect.objectContaining({ electionId: ELECTION }));
    expect(jobs[name]).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: 'job-1', source: jobRequest, electionId: ELECTION, locale: 'en' })
    );
  });

  it.each([
    ['running', 409, 'running'],
    ['featureOff', 403, 'off']
  ])('answers what the database does: %s with %i, and runs nothing', async (type, status, code) => {
    writer.startJobRecord.mockResolvedValue({ type });
    expect(await run(name)).toMatchObject({ type: 'failure', status, data: { type: code } });
    expect(jobs[name]).not.toHaveBeenCalled();
  });

  it('refuses a language the project does not have, and starts nothing', async () => {
    expect(await run(name, { language: 'xx' })).toMatchObject({ status: 400 });
    expect(writer.startJobRecord).not.toHaveBeenCalled();
  });

  it('is refused to a caller whose request can start no job', async () => {
    expect(await runTestCommand(name, PAYLOADS[name], { writer })).toMatchObject({ type: 'failure', status: 403 });
    expect(writer.startJobRecord).not.toHaveBeenCalled();
  });

  it('names nothing internal when the job cannot be started or does not end well', async () => {
    vi.spyOn(log, 'error').mockImplementation(() => undefined);
    jobs[name].mockResolvedValue({ type: 'failure', cause: 'admin_jobs' });
    const ended = await run(name);
    writer.startJobRecord.mockRejectedValue(new Error('startJobRecord: permission denied for table "admin_jobs"'));
    const unstarted = await run(name);
    for (const result of [ended, unstarted]) {
      expect(result.status).toBe(500);
      expect(JSON.stringify(result)).not.toMatch(/admin_jobs|startJobRecord/);
    }
  });
});

describe('condenseArguments', () => {
  it('refuses a language of the project it has no prompts for', async () => {
    expect(await run('condenseArguments', { language: 'sv' })).toMatchObject({ status: 400 });
    expect(await run('generateQuestionInfo', { language: 'sv' })).toMatchObject({ type: 'success' });
  });

  it.each([{}, { privacy: {} }, { privacy: { aiProcessing: false } }, { privacy: { aiProcessing: 'true' } }, null])(
    'starts nothing while the stored settings %j do not tell candidates of the processing',
    async (settings) => {
      writer.getStoredSettings.mockResolvedValue({ type: 'success', settings });
      expect(await run('condenseArguments')).toMatchObject({
        type: 'failure',
        status: 409,
        data: { type: 'notice-off' }
      });
      expect(writer.startJobRecord).not.toHaveBeenCalled();
      expect(await run('generateQuestionInfo')).toMatchObject({ type: 'success' });
    }
  );

  it('starts nothing when the settings cannot be read', async () => {
    vi.spyOn(log, 'error').mockImplementation(() => undefined);
    writer.getStoredSettings.mockResolvedValue({ type: 'failure' });
    expect(await run('condenseArguments')).toMatchObject({ type: 'failure', status: 500 });
    expect(writer.startJobRecord).not.toHaveBeenCalled();
  });
});

describe('generateQuestionInfo', () => {
  it('leaves out what was left empty', async () => {
    await run('generateQuestionInfo');
    expect(jobs.generateQuestionInfo).toHaveBeenCalledWith(
      expect.objectContaining({
        sectionTopics: undefined,
        customInstructions: undefined,
        questionContext: 'Local politics'
      })
    );
  });
});

describe('reviewAiDrafts', () => {
  const VERSION = '2026-01-01T00:00:00.123456+00:00';
  const REVIEW = {
    questionId: ELECTION,
    language: 'fi',
    kind: 'infoSections',
    expectedVersion: VERSION,
    decision: 'approve'
  };

  function reviewWriter(outcome: 'success' | 'changed' | 'failure') {
    return { resolveQuestionAiDrafts: vi.fn(async () => ({ type: outcome })) };
  }

  it.each(['approve', 'discard'])(
    'has the database %s the drafts at the version they were read at',
    async (decision) => {
      const reviewed = reviewWriter('success');
      expect(await runTestCommand('reviewAiDrafts', { ...REVIEW, decision }, { writer: reviewed })).toMatchObject({
        type: 'success',
        data: { type: 'reviewed' }
      });
      expect(reviewed.resolveQuestionAiDrafts).toHaveBeenCalledExactlyOnceWith({
        id: ELECTION,
        locale: 'fi',
        list: 'infoSections',
        decision,
        expectedVersion: VERSION
      });
    }
  );

  it('answers a 409 when the drafts changed after the page was loaded', async () => {
    expect(await runTestCommand('reviewAiDrafts', REVIEW, { writer: reviewWriter('changed') })).toMatchObject({
      type: 'failure',
      status: 409,
      data: { type: 'changed' }
    });
  });

  it('answers a failed review with a 500 and refuses a review of no version and an unknown kind or decision', async () => {
    vi.spyOn(log, 'error').mockImplementation(() => undefined);
    const writer = reviewWriter('failure');
    for (const [change, status] of [
      [{}, 500],
      [{ expectedVersion: undefined }, 400],
      [{ kind: 'info' }, 400],
      [{ decision: 'publish' }, 400]
    ] as const)
      expect(await runTestCommand('reviewAiDrafts', { ...REVIEW, ...change }, { writer })).toMatchObject({ status });
    expect(writer.resolveQuestionAiDrafts).toHaveBeenCalledOnce();
  });
});

describe('stopJobs', () => {
  it.each([
    [{ id: 'job-1' }, 1, { type: 'success', data: { type: 'stopping', count: 1 } }],
    [{ id: 'job-1' }, 0, { type: 'failure', status: 404, data: { type: 'not-running' } }],
    [{}, 0, { type: 'success', data: { type: 'stopping', count: 0 } }]
  ])('given %j with %i jobs running', async (payload, count, answer) => {
    writer.stopJobs.mockResolvedValue(count);
    expect(await runTestCommand('stopJobs', payload, { writer })).toMatchObject(answer);
  });
});

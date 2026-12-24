import { describe, expect, it, vi } from 'vitest';
import { loadElectionData } from '#lib/admin/utils/loadElectionData.ts';
import { condenseArguments } from './condenseArguments';
import { generateQuestionInfo } from './generateQuestionInfo';

/**
 * The job-lifetime negative control — two overlapping admin jobs must not share one writer, and each job runs under its own credential.
 *
 * The control has two halves: against a shared module-scope `adminWriter` the overlap cases are RED, one job's writer call carrying the other job's configuration; against job-owned writers they are GREEN.
 *
 * **Fixture shape.** It follows the adapter specs: module mocks declared through `vi.hoisted` so a test can reconfigure them per case, and a timer-free `deferred()` gate as the only ordering mechanism.
 *
 * ## Why the writer cases interleave at `await loadElectionData(…)`
 *
 * `condenseArguments` builds its writer once, near the top, and then runs for MINUTES across many questions — so the rebind window is not the gap between two statements, it is the whole job. `generateQuestionInfo` has the identical shape. The job's first `await` after that construction is `loadElectionData`, which makes it the only place an interleave can be driven that is both AFTER the construction and BEFORE any writer call. An interleave placed earlier precedes the construction and proves nothing about a rebound writer; one placed later is unobservable, because the job has already made the writer calls that would have shown the bleed.
 *
 * ## Why the project case holds the session lookup instead
 *
 * That case asks which project each job builds its source for, not whether a built writer is rebound. Job A is therefore held at `safeGetSession`, its first `await` and ahead of its source and writer, while job B runs to its end: a project fixed for the process, or left behind by B, would show in the source A builds afterwards. The lookup waits on the `held` promise a case passes to `startJob`.
 *
 * ## The observation point, and why it is the error path
 *
 * The mocked `loadElectionData` parks on the gate and then REJECTS. That carries the job into its `catch`, and — for a non-`AbortError` — through the job recorder to the live job's last write, `updateJobRecord`. That call is the FIRST writer call the job makes after it resumes, which is exactly what a post-resume observation needs. Driving the success path instead would require standing up an LLM provider, a question set and a nomination set, none of which bears on the defect.
 *
 * ## How a writer call is attributed to a CREDENTIAL
 *
 * Each logical admin gets a `taggedSource(tag)`: a tagged fetch, a tagged client, and a verified-session helper answering with that admin's own token. `credentialOf` is the ONE reader: handed the source a writer was built from, it reports which credential that writer holds and whether that credential's client can reach the request's session store. A source naming `locals` is by construction the request's own cookie-bearing client, so it reports `request:<tag>` and a live adapter; a source naming a `client` reports that client's own tag and whatever the client carries. The reader is identical in both halves of every control below — what changes between RED and GREEN is which source the JOB hands in, never how the fake reads it. `updateJobRecord`'s payload carries `jobId`, so each recorded write names both the job that made it and the credential that carried it.
 *
 * ## Collaborators mocked, and why each one
 *
 * - `#lib/admin/utils/loadElectionData.ts` — the interleaving point itself; parks on the gate, then rejects.
 * - `#lib/api/adminWriter` — the SUBJECT, faked in BOTH shapes at once: the module-scope `adminWriter` with its single configuration slot, and the `createAdminWriter` factory whose every call closes over its own. The fake never changes between the two halves of the control; which shape the job reaches for is the job's own choice, and that choice is the thing under measurement.
 * - `#lib/api/dataProvider` — for `createSupabaseJobClient` alone, the seam through which each job obtains its own credential-bearing client. Faked so the client is an inspectable stub rather than a real one; the real factory's own contract is asserted in `lib/supabase/job.test.ts`, off the object it hands the library.
 * - `../jobs/pipelineController` — `PipelineController` is constructed with the job's `LiveJob` and `controller.report(…)` runs on the error path. The `LiveJob` itself is real: it writes through the faked writer, and its first heartbeat is a second away, after every case here has ended the job.
 * - `../../llm/llmProvider`, `@openvaa/argument-condensation` and `@openvaa/question-info` — not reached on the error path, but imported at module load; mocked so importing the two jobs under test costs nothing.
 *
 * ## Ordering discipline
 *
 * The gate is an externally-resolved promise and is the ONLY ordering mechanism this file contains. There is no timer of any kind, no fake-timer harness, no promise-race and no zero-delay scheduling; the literal names of those constructs are deliberately absent, so a text search for them finds none. The parked-then-rejects assertion below is deterministic rather than probabilistic: the promise CANNOT have settled before the gate is opened, so no microtask-queue reasoning is involved.
 */

/** One admin's identity as it rides on a request-scoped fetch. */
type TaggedFetch = { adminTag?: string };

/** What the faked `createSupabaseJobClient` hands back: a credential's name, and whether that credential's client can reach the request's session store. */
type JobClientStub = { credentialTag: string; carriesJarAdapter: boolean };

/** The two source shapes a writer can be built from: the request's own `locals`, or a client the caller supplies. Which one arrives is the job's choice and is the thing under measurement. */
type WriterSource = { fetch: TaggedFetch; client?: JobClientStub };

/** What one recorded writer call reports about the credential it executed under. */
type ObservedCredential = { observedTag: string | undefined; carriesJarAdapter: boolean };

/** The shape both features take: the initiating request's fetch and its locals, whose session helper is this application's one verification path. */
type JobSource = { fetch: Fetch; locals: App.Locals };

/** Mock handles declared through `vi.hoisted` so the factories below can close over them and a case can reconfigure any of them. */
const mocks = vi.hoisted(() => {
  /** Every `updateJobRecord` the jobs make, in the order made, each naming the job that made it and the credential the writer carried at that moment. */
  const writes: Array<{ jobId: string; observedTag: string | undefined; carriesJarAdapter: boolean }> = [];

  /** Which job entered its own data load, in order — the driver record that proves the interleaving actually happened. */
  const reached: Array<string> = [];

  /** Every call a job made to the verified-session helper, in order, naming the admin it asked as. The length is what "resolved ONCE at job start" is read off. */
  const resolutions: Array<string> = [];

  /** The module-scope writer's ONE configuration slot: the field a later job's `init` overwrites while an earlier job is still parked. */
  const shared: { tag: string | undefined } = { tag: undefined };

  /** Every `PipelineController` a job constructed, in order, naming the identifier it was constructed with — the observation point for "the guard rejected before any job machinery existed". */
  const constructed: Array<string> = [];

  /**
   * THE ONE READER. Given the source a writer was built from, report which credential that writer holds and whether that credential's client can reach the request's session store.
   *
   * The `locals` arm needs no field of its own to be read: `hooks.server.ts` puts exactly one client there, the cookie-bearing `createServerClient`, so a writer built from that arm holds the initiating REQUEST's credential and an adapter that can write to it. Naming that here rather than reading a property off the stub keeps this file free of the `.supabase` member access the adapter-boundary guard bans outside its allowlist — the attribution is a fact about which arm arrived, not about what someone remembered to tag.
   * @param source - The source the writer was constructed from.
   * @returns The credential that writer will carry on every call it makes.
   */
  function credentialOf(source: WriterSource): ObservedCredential {
    if (source.client)
      return { observedTag: source.client.credentialTag, carriesJarAdapter: source.client.carriesJarAdapter };
    return { observedTag: `request:${source.fetch.adminTag}`, carriesJarAdapter: true };
  }

  /**
   * Record one writer call and answer it the way the real writer would.
   * @param jobId - The job that made the call, read off the payload the job itself built.
   * @param credential - What the writer was holding at the moment of the call.
   * @returns The success result the job's own code branches on.
   */
  function record(jobId: string, credential: ObservedCredential): { type: 'success' } {
    writes.push({ jobId, ...credential });
    return { type: 'success' };
  }

  const updateJobRecord = vi.fn(async ({ jobId }: { jobId: string }) => {
    record(jobId, { observedTag: shared.tag, carriesJarAdapter: true });
    return 'running' as const;
  });
  const updateQuestion = vi.fn(async () => ({ type: 'success' }) as const);
  const adminWriterInit = vi.fn((config: WriterSource) => {
    shared.tag = config.fetch.adminTag;
  });

  /** The per-job factory: every call yields an instance closed over ITS OWN credential, which no later call can reach. */
  const createAdminWriter = vi.fn((source: WriterSource) => {
    const own = credentialOf(source);
    return {
      updateJobRecord: vi.fn(async ({ jobId }: { jobId: string }) => {
        record(jobId, own);
        return 'running' as const;
      }),
      updateQuestion: vi.fn(async () => ({ type: 'success' }) as const),
      updateQuestionLocale: vi.fn(async () => ({ type: 'success' }) as const)
    };
  });

  /** The seam each job obtains its own credential-bearing client through. It RAISES on an absent token exactly as the real factory does, so a job that resolved no session cannot proceed anonymously here either. */
  const createSupabaseJobClient = vi.fn(({ accessToken }: { accessToken: string | undefined }): JobClientStub => {
    if (!accessToken) throw new Error('createSupabaseJobClient: no access token supplied.');
    return { credentialTag: `job:${accessToken}`, carriesJarAdapter: false };
  });

  return {
    writes,
    reached,
    resolutions,
    shared,
    constructed,
    loadElectionData: vi.fn(),
    updateJobRecord,
    updateQuestion,
    adminWriterInit,
    createAdminWriter,
    createSupabaseJobClient,
    controllerError: vi.fn(),
    controllerInfo: vi.fn(),
    controllerReport: vi.fn()
  };
});

vi.mock('#lib/admin/utils/loadElectionData.ts', () => ({
  loadElectionData: mocks.loadElectionData
}));

vi.mock('#lib/api/adminWriter.ts', () => ({
  adminWriter: {
    init: mocks.adminWriterInit,
    updateJobRecord: mocks.updateJobRecord,
    updateQuestion: mocks.updateQuestion
  },
  createAdminWriter: mocks.createAdminWriter
}));

vi.mock('#lib/api/dataProvider.ts', () => ({
  createSupabaseJobClient: mocks.createSupabaseJobClient
}));

vi.mock('../jobs/pipelineController', () => ({
  PipelineController: class {
    constructor(job: { id: string }) {
      mocks.constructed.push(job.id);
    }
    error = mocks.controllerError;
    info = mocks.controllerInfo;
    report = mocks.controllerReport;
    warning = vi.fn();
    initializePipeline = vi.fn();
  }
}));

vi.mock('../../llm/llmProvider', () => ({
  getLLMProvider: vi.fn()
}));

vi.mock('@openvaa/argument-condensation', () => ({
  handleQuestion: vi.fn()
}));

vi.mock('@openvaa/question-info', () => ({
  generateQuestionInfo: vi.fn()
}));

/**
 * The only ordering mechanism this file may contain: a promise resolved from the outside.
 * @returns The gate promise and the function that opens it.
 */
function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

/**
 * One logical admin's request context: a tagged fetch, a tagged client, and the verified-session helper answering with that admin's own token.
 *
 * The session helper is what makes the job's credential traceable to an ADMIN rather than to a call: the token it answers with names the admin, the job's client is built from that token, and the tag the writer reports is therefore the whole chain rather than a label attached at the end.
 * @param tag - The admin's identity, as it will be read back off a writer call.
 * @param projectId - The request's project, `null` for a request that names none.
 * @param held - A promise the session lookup waits on before it answers.
 * @returns The request context, in the shape both features take.
 */
function taggedSource(tag: string, projectId: string | null = projectOf(tag), held?: Promise<void>): JobSource {
  const fetch = Object.assign(() => Promise.reject(new Error('the tagged fetch is an identity, not a transport')), {
    adminTag: tag
  }) as unknown as Fetch;
  return {
    fetch,
    locals: {
      projectId: projectId ?? undefined,
      supabase: { adminTag: tag },
      safeGetSession: async () => {
        mocks.resolutions.push(tag);
        await held;
        return { session: { access_token: `session-token-of-${tag}` }, user: { id: tag } };
      }
    }
  } as unknown as JobSource;
}

/**
 * The project a tagged admin's request names.
 * @param tag - The admin's identity.
 * @returns The project id.
 */
function projectOf(tag: string): string {
  return `project-of-${tag}`;
}

/**
 * Start one admin job for one tagged admin and hand back its promise WITHOUT awaiting it.
 *
 * THE ONLY PLACE either job's parameter shape appears. When that shape changes, this body is what changes; every assertion below is written against `mocks.writes` and `mocks.reached` and so cannot move with it.
 * @param feature - Which of the two long-running admin features to drive.
 * @param args - The admin's tag, the job id the writer call will carry, the election id the data-load mock branches on, the request's project and the promise its session lookup waits on.
 * @returns The running job's promise, which always rejects because the mocked data load rejects.
 */
function startJob(
  feature: 'condensation' | 'questionInfo',
  {
    tag,
    jobId,
    electionId,
    projectId = projectOf(tag),
    held
  }: {
    tag: string;
    jobId: string | undefined;
    electionId: string;
    projectId?: string | null;
    held?: Promise<void>;
  }
): Promise<unknown> {
  const source = taggedSource(tag, projectId, held);
  const common = { electionId, questionIds: [], source, locale: 'en', jobId: jobId as string };
  return feature === 'condensation' ? condenseArguments(common) : generateQuestionInfo({ ...common, operations: [] });
}

/** Clear the records the fakes accumulate, and the shared writer's configuration slot, so each case measures only its own drive. */
function resetRecords(): void {
  mocks.writes.length = 0;
  mocks.reached.length = 0;
  mocks.resolutions.length = 0;
  mocks.constructed.length = 0;
  mocks.shared.tag = undefined;
  mocks.createAdminWriter.mockClear();
  mocks.createSupabaseJobClient.mockClear();
  mocks.loadElectionData.mockClear();
}

describe('admin job lifetime — criterion C4, B4/D11', () => {
  // APPARATUS PROBE. It measures the interleaving mechanism rather than the job: a mock that resolved immediately, or one that never rejected, would let both cases below pass or fail for a reason that has nothing to do with which writer the job used.
  it('the mocked loadElectionData parks on the gate and only then rejects', async () => {
    const gate = deferred();
    const reached: Array<string> = [];
    const settled: Array<string> = [];

    mocks.loadElectionData.mockImplementation(async () => {
      reached.push('job parked inside its own await window');
      await gate.promise;
      throw new Error('election data unavailable');
    });

    const parked = loadElectionData({ electionId: 'e1', locale: 'en', source: taggedSource('probe') });
    const observed = parked.then(
      () => settled.push('resolved'),
      () => settled.push('rejected')
    );

    // The push above runs synchronously, before the mock's first await, so the job is provably inside its window here.
    expect(reached).toEqual(['job parked inside its own await window']);
    // It cannot have settled: nothing has opened the gate. This is program control flow, not a race that happened to be won.
    expect(settled).toEqual([]);

    gate.resolve();
    await observed;

    expect(settled).toEqual(['rejected']);
  });

  // THE OVERLAP CONTROL. Job 1 starts and parks inside `await loadElectionData(…)`, job 2 starts and rebinds the shared `adminWriter`, then job 1 resumes into its error path and reaches `updateJobRecord` — the first writer call it makes after resuming, and therefore the observation point. On a shared writer this is RED: job 1's call carries job 2's configuration.
  describe('two overlapping jobs must not share one writer', () => {
    it('each job observes its own writer at the post-resume updateJobRecord call', async () => {
      resetRecords();
      const gate = deferred();

      mocks.loadElectionData.mockImplementation(async ({ electionId }: { electionId: string }) => {
        if (electionId === 'election-A') {
          mocks.reached.push('A parked inside its own await window');
          await gate.promise;
        } else {
          mocks.reached.push('B entered its own data load');
        }
        throw new Error(`election data unavailable for ${electionId}`);
      });

      // Job A starts and runs synchronously into its own await window, where it stops.
      const jobA = startJob('condensation', { tag: 'A', jobId: 'job-A', electionId: 'election-A' });
      const settledA = jobA.then(
        () => 'resolved',
        () => 'rejected'
      );

      // Job B starts and runs to completion INSIDE that window, configuring the writer for its own admin on the way.
      await startJob('condensation', { tag: 'B', jobId: 'job-B', electionId: 'election-B' }).catch(() => undefined);

      gate.resolve();
      await settledA;

      // DRIVER: the interleaving really happened — A entered its window first, B ran its whole job inside it.
      expect(mocks.reached).toEqual(['A parked inside its own await window', 'B entered its own data load']);
      expect(mocks.writes.map(({ jobId }) => jobId)).toEqual(['job-B', 'job-A']);

      // ISOLATION: each job's writer call carried its OWN admin's credential.
      expect(mocks.writes).toEqual([
        { jobId: 'job-B', observedTag: 'job:session-token-of-B', carriesJarAdapter: false },
        { jobId: 'job-A', observedTag: 'job:session-token-of-A', carriesJarAdapter: false }
      ]);
    });

    it('a job’s writer is unaffected by a second job starting inside its await window', async () => {
      resetRecords();
      const gate = deferred();

      mocks.loadElectionData.mockImplementation(async ({ electionId }: { electionId: string }) => {
        if (electionId === 'election-A') {
          mocks.reached.push('A parked inside its own await window');
          await gate.promise;
        } else {
          mocks.reached.push('B entered its own data load');
        }
        throw new Error(`election data unavailable for ${electionId}`);
      });

      const jobA = startJob('questionInfo', { tag: 'A', jobId: 'job-A', electionId: 'election-A' });
      const settledA = jobA.then(
        () => 'resolved',
        () => 'rejected'
      );

      await startJob('questionInfo', { tag: 'B', jobId: 'job-B', electionId: 'election-B' }).catch(() => undefined);

      gate.resolve();
      await settledA;

      // DRIVER: the interleaving really happened — A entered its window first, B ran its whole job inside it.
      expect(mocks.reached).toEqual(['A parked inside its own await window', 'B entered its own data load']);
      expect(mocks.writes.map(({ jobId }) => jobId)).toEqual(['job-B', 'job-A']);

      // ISOLATION: each job's writer call carried its OWN admin's credential.
      expect(mocks.writes).toEqual([
        { jobId: 'job-B', observedTag: 'job:session-token-of-B', carriesJarAdapter: false },
        { jobId: 'job-A', observedTag: 'job:session-token-of-A', carriesJarAdapter: false }
      ]);
    });
  });

  /**
   * THE JOB-IDENTIFIER GUARD. An absent or blank identifier is refused before the live job, its controller and the job recorder are built from it. These cases run against BOTH features from one place, so a divergence between the two siblings fails rather than passing quietly in the one nobody looked at.
   *
   * The rejection point is asserted by OBSERVATION, not by position: the pipeline controller records every construction, the writer factory records every call, and the data load records every entry. All three being empty is what "before any job machinery exists" means, and it is what a guard moved below one of them would break.
   */
  describe('an invalid job identifier is refused before any job machinery exists', () => {
    const FEATURES = ['condensation', 'questionInfo'] as const;
    const INVALID = [
      { label: 'an absent', jobId: undefined },
      { label: 'an empty', jobId: '' },
      { label: 'a whitespace-only', jobId: '   ' }
    ];

    for (const feature of FEATURES) {
      it.each(INVALID)(
        `${feature}: rejects $label jobId ahead of the pipeline, the recorder and the writer`,
        async ({ jobId }) => {
          resetRecords();
          mocks.loadElectionData.mockImplementation(async () => {
            throw new Error('the data load must not be reached at all');
          });

          await expect(startJob(feature, { tag: 'A', jobId, electionId: 'election-A' })).rejects.toThrow(/jobId/);

          // No pipeline controller was constructed, so nothing downstream of it can have run.
          expect(mocks.constructed).toEqual([]);
          // No writer was built, so an invalid start did no credential work.
          expect(mocks.createAdminWriter).not.toHaveBeenCalled();
          // No writer call was made, so the job recorder was never reached either.
          expect(mocks.writes).toEqual([]);
          // And no outbound data load was attempted.
          expect(mocks.loadElectionData).not.toHaveBeenCalled();
        }
      );
    }

    it.each(FEATURES)(
      '%s: a valid jobId still reaches the pipeline, the writer and the recorder, exactly as before',
      async (feature) => {
        resetRecords();
        mocks.loadElectionData.mockImplementation(async () => {
          throw new Error('election data unavailable');
        });

        // THE POSITIVE CONTROL for the three cases above: each observation point CAN record, so the empty arrays there are the guard doing its work rather than an apparatus that never fires.
        await startJob(feature, { tag: 'A', jobId: 'job-A', electionId: 'election-A' }).catch(() => undefined);

        expect(mocks.constructed).toEqual(['job-A']);
        expect(mocks.createAdminWriter).toHaveBeenCalledTimes(1);
        expect(mocks.writes).toEqual([
          { jobId: 'job-A', observedTag: 'job:session-token-of-A', carriesJarAdapter: false }
        ]);
        expect(mocks.loadElectionData).toHaveBeenCalledTimes(1);
      }
    );
  });

  describe('a job acts for the request’s project', () => {
    const FEATURES = ['condensation', 'questionInfo'] as const;

    it.each([
      ['condensation', 'condensation'],
      ['questionInfo', 'questionInfo'],
      ['condensation', 'questionInfo']
    ] as const)('two interleaved jobs (%s, %s) each build, read and write for their own project', async (a, b) => {
      resetRecords();
      const gate = deferred();
      mocks.loadElectionData.mockImplementation(async ({ electionId }: { electionId: string }) => {
        mocks.reached.push(electionId);
        throw new Error(`election data unavailable for ${electionId}`);
      });

      // Job A stops at its session lookup, before it has a source or a writer, and job B runs to its end inside that hold.
      const jobA = startJob(a, { tag: 'A', jobId: 'job-A', electionId: 'election-A', held: gate.promise }).catch(
        () => undefined
      );
      await startJob(b, { tag: 'B', jobId: 'job-B', electionId: 'election-B' }).catch(() => undefined);

      // DRIVER: A is held at its session lookup, so only B has built a writer.
      expect(mocks.resolutions).toEqual(['A', 'B']);
      expect(mocks.createAdminWriter).toHaveBeenCalledTimes(1);

      gate.resolve();
      await jobA;

      expect(mocks.reached).toEqual(['election-B', 'election-A']);
      expect(mocks.writes).toEqual([
        { jobId: 'job-B', observedTag: 'job:session-token-of-B', carriesJarAdapter: false },
        { jobId: 'job-A', observedTag: 'job:session-token-of-A', carriesJarAdapter: false }
      ]);
      expect(
        mocks.createAdminWriter.mock.calls.map(([source]) => (source as { projectId?: unknown }).projectId)
      ).toEqual([projectOf('B'), projectOf('A')]);
      expect(
        mocks.loadElectionData.mock.calls.map(
          ([args]) => (args as { source: { projectId?: unknown } }).source.projectId
        )
      ).toEqual([projectOf('B'), projectOf('A')]);
    });

    it.each(FEATURES)(
      '%s: a request that names no project is refused before any job machinery exists',
      async (feature) => {
        resetRecords();

        await expect(
          startJob(feature, { tag: 'A', jobId: 'job-A', electionId: 'election-A', projectId: null })
        ).rejects.toThrow(/No project/);

        expect(mocks.resolutions).toEqual([]);
        expect(mocks.constructed).toEqual([]);
        expect(mocks.createAdminWriter).not.toHaveBeenCalled();
        expect(mocks.writes).toEqual([]);
        expect(mocks.loadElectionData).not.toHaveBeenCalled();
      }
    );
  });

  /**
   * THE JOB'S OWN CREDENTIAL. A job must not borrow the initiating HTTP request's client for its whole multi-minute run — the same client `hooks.server.ts` built for that request, carrying an adapter onto that request's session store, on a response the job outlives. These cases assert that it does not.
   *
   * The RED half of both is the coupling itself: were a job to build its writer from the request's `locals` rather than from a client of its own, `credentialOf` would report `request:A` and a live adapter. Nothing about the reader changes between the halves — the fake reads the same field, from the same record, in the same order. What changes is which source the JOB chose to build from, which is exactly the thing under measurement.
   *
   * Both run against BOTH features from one place, so a divergence between the two siblings fails rather than passing quietly in the one nobody looked at.
   */
  describe('a job carries its own credential, resolved once at start', () => {
    const FEATURES = ['condensation', 'questionInfo'] as const;

    /**
     * Drive one job to its observation point.
     * @param feature - Which of the two long-running admin features to drive.
     */
    async function driveOneJob(feature: (typeof FEATURES)[number]): Promise<void> {
      resetRecords();
      mocks.loadElectionData.mockImplementation(async () => {
        throw new Error('election data unavailable');
      });
      await startJob(feature, { tag: 'A', jobId: 'job-A', electionId: 'election-A' }).catch(() => undefined);
    }

    it.each(FEATURES)('%s: every writer call executes under the token the session lookup returned', async (feature) => {
      await driveOneJob(feature);

      // THE WHOLE CHAIN, asserted end to end rather than at its last link: the one verification path answered with this admin's token, the job's client was built from THAT token and from nothing else, and the write executed under the client so built. Asserting only the last of the three would pass for a client built from a token someone else supplied.
      expect(mocks.resolutions).toEqual(['A']);
      expect(mocks.createSupabaseJobClient.mock.calls).toEqual([[{ accessToken: 'session-token-of-A' }]]);
      expect(mocks.writes.map(({ jobId, observedTag }) => ({ jobId, observedTag }))).toEqual([
        { jobId: 'job-A', observedTag: 'job:session-token-of-A' }
      ]);
    });

    it.each(FEATURES)(
      '%s: the session is resolved ONCE, and the reads run on the same client as the writes',
      async (feature) => {
        await driveOneJob(feature);

        // ONCE. A second resolution mid-run would put the job's authority back on the request's clock under another name, which renames the coupling rather than removing it.
        expect(mocks.resolutions).toEqual(['A']);
        expect(mocks.createSupabaseJobClient).toHaveBeenCalledTimes(1);

        // ONE IDENTITY FOR THE WHOLE RUN. The feature's own parameter documentation says the run reads and writes as one identity; the data load is where that claim is either true or a sentence.
        const loadSources = mocks.loadElectionData.mock.calls.map(([args]) =>
          (args as { source: WriterSource }).source.client ? 'the job’s own client' : 'the initiating request’s'
        );
        expect(loadSources).toEqual(['the job’s own client']);
      }
    );

    it.each(FEATURES)('%s: no write to the request’s session store is attempted on the job’s path', async (feature) => {
      await driveOneJob(feature);

      // The second failure mode, observed rather than argued. `true` here would mean the writer holds the request's own client, whose setter `@sveltejs/kit` replaces with a thrower once the response has been generated — so a late write would raise inside the client's own renewal rather than at a call site. There is no adapter on this path for that to happen through.
      expect(mocks.writes.map(({ jobId, carriesJarAdapter }) => ({ jobId, carriesJarAdapter }))).toEqual([
        { jobId: 'job-A', carriesJarAdapter: false }
      ]);
    });
  });
});

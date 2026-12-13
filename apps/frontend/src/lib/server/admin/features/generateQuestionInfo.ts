import { generateQuestionInfo as generateQuestionInfoAPI } from '@openvaa/question-info';
import { loadElectionData } from '#lib/admin/utils/loadElectionData.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { createSupabaseJobClient } from '#lib/api/dataProvider.ts';
import { getLLMProvider } from '../../llm/llmProvider';
import { assertValidJobId } from '../jobs/assertValidJobId';
import { createJobRecorder } from '../jobs/jobRecord';
import { LiveJob } from '../jobs/jobStore';
import { PipelineController } from '../jobs/pipelineController';
import type { Id, Serializable } from '@openvaa/core';
import type { AnyQuestionVariant } from '@openvaa/data';
import type { QuestionInfoOperation, QuestionInfoResult } from '@openvaa/question-info';
import type { DataApiActionResult } from '#lib/api/base/actionResult.type.ts';
import type { QuestionLocaleCustomData } from '#lib/api/base/dataWriter.type.ts';
import type { AdapterSource } from '#lib/api/dataProvider.ts';

/**
 * Generate question info (terms and/or info sections) for selected or all opinion questions.
 * - Loads elections and questions
 * - Calls generateQuestionInfo API
 * - Saves results to question customData
 *
 * @param args.electionId - Election id to scope questions
 * @param args.questionIds - If empty, runs all opinion questions applicable to the election
 * @param args.source - The initiating admin's request context, read ONCE for its verified session and then left behind; the job's own client is built from that session's credential and carries every read and every write the run makes, so the whole run reads and writes as one identity and none of it depends on the request outliving it
 * @param args.locale - Output language
 * @param args.jobId - The id of the job's `admin_jobs` row, which the form action started as `running`
 * @param args.operations - Which operations to perform (Terms, InfoSections, or both)
 * @param args.sectionTopics - Optional custom section topics
 * @param args.customInstructions - Optional custom instructions for LLM
 * @param args.questionContext - Optional context about the election/topic
 * @returns DataApiActionResult indicating success/failure
 */
export async function generateQuestionInfo({
  electionId,
  questionIds,
  source,
  locale,
  jobId,
  operations,
  sectionTopics,
  customInstructions,
  questionContext
}: {
  electionId: Id;
  questionIds: Array<Id>;
  source: { fetch: Fetch; locals: App.Locals };
  locale: string;
  jobId: string;
  operations: Array<QuestionInfoOperation>;
  sectionTopics?: Array<string>;
  customInstructions?: string;
  questionContext?: string;
}): Promise<DataApiActionResult> {
  // THE IDENTIFIER GUARD, AND IT IS FIRST — ahead of the live job and its controller, ahead of the job recorder, and ahead of the writer construction below, so an invalid start does no credential work and makes no outbound call. Order is the property here: the same rejection placed after the writer would let exactly the same work happen and only change what is reported afterwards. This line owns whether the identifier the job was handed is usable at all; the writer construction under it owns where that writer's credentials come from — two edits, one under the other, neither inside the other.
  assertValidJobId(jobId);

  // THIS JOB'S OWN CREDENTIAL, RESOLVED ONCE AND FIXED FOR THE WHOLE RUN — after the guard above and ahead of everything else, so an invalid start still does no credential work. `locals.safeGetSession` is this application's ONE verification path: it calls `getSession()` and then the `getUser()` round-trip that checks the token against Supabase Auth, and hands back nothing when that fails. Reading a jar or a header here instead would be a second verification path and a second thing to get wrong. Nothing below resolves it again: resolving mid-run would put the job back on the request's clock.
  const { session } = await source.locals.safeGetSession();

  // The job's own source, and it names a CLIENT rather than the request's `locals`. `createSupabaseJobClient` raises if the lookup above found no session, so a job that nobody authorised does not proceed anonymously. The transport is the plain global `fetch` rather than `source.fetch`: the request's `fetch` is scoped to a response this job outlives, and nothing the job does may depend on that response still being there.
  const jobSource: AdapterSource = {
    fetch: globalThis.fetch,
    client: createSupabaseJobClient({ accessToken: session?.access_token })
  };

  // This job's own writer, over this job's own credential, constructed here and held for the whole run, so neither a second admin's job nor the initiating request's lifetime can reach it. The job's client renews no session and has no cookie adapter, so it never emits a `Set-Cookie`: a gateway that times the connection out before the job ends cannot lose a renewed session, and a write after the response has been generated, such as the job's last write after an abort, cannot meet the `cookies.set` that `@sveltejs/kit` makes throw at that point.
  // Open: what a job should do when the initiating admin's session expires partway through the run. Its row's writes then fail, and the job reads as failed once its heartbeat is stale.
  const adminWriter = createAdminWriter(jobSource);

  // The job's row, written by its own writer every second from here until the job ends; the controller reports progress and messages to it and reads abort requests from it.
  const job = new LiveJob(jobId, adminWriter);
  const controller = new PipelineController(job);

  // Input parameters for the job record
  const inputParams = {
    electionId,
    questionIds,
    operations: operations.map(String),
    locale,
    ...(sectionTopics && { sectionTopics }),
    ...(customInstructions && { customInstructions }),
    ...(questionContext && { questionContext })
  };

  let results: Array<QuestionInfoResult> | undefined;

  // The job-record half — the job's last write and the abort/fail branch — lives in `createJobRecorder`, which `condenseArguments` shares. Only the `getOutput` thunk and the failure message differ between the two features.
  const jobRecord = createJobRecorder({
    job,
    input: inputParams,
    controller,
    getOutput: () => (results ? (results as unknown as Array<Serializable>) : null),
    failureKey: 'adminApp.jobs.log.questionInfoGenerationFailed'
  });

  try {
    // 1) Load data
    controller.report('info', 'adminApp.jobs.log.loadingData');
    // THE READS MOVE ONTO THE JOB'S CLIENT TOO, and that is a decision rather than a spillover. The parameter documentation above asserts that the whole run reads and writes as one identity; leaving these reads on the request's client would have made that sentence false the moment the writer moved, and would have left half the run exposed to exactly the expiry this change removes from the other half.
    const dataRoot = await loadElectionData({
      electionId,
      locale,
      source: jobSource
    });
    controller.report('info', 'adminApp.jobs.log.dataLoaded');

    // 2) Resolve questions: selected or all applicable opinion questions for the election
    const election = dataRoot.getElection(electionId);
    const selectedQuestions = questionIds.length
      ? questionIds.map((id) => dataRoot.getQuestion(id))
      : dataRoot.findQuestions({ type: 'opinion', elections: election });

    controller.report('info', 'adminApp.jobs.log.questionsResolved', {
      count: selectedQuestions.length,
      names: selectedQuestions.map((q) => q.name).join(', ')
    });

    if (!selectedQuestions.length) {
      // Initialize with minimal pipeline for this case
      controller.initializePipeline([{ id: 'no-questions', weight: 1 }]);
      controller.report('warning', 'adminApp.jobs.log.noQuestions', { electionId });
      await jobRecord.recordCompletion({ questionsProcessed: 0 });
      return { type: 'success' };
    }

    // Create pipeline dynamically based on the questions we'll process
    const pipeline = createQuestionPipeline(selectedQuestions);
    controller.initializePipeline(pipeline);

    // 3) LLM setup
    const llm = getLLMProvider();

    // 4) Build options object
    const options = {
      runId: jobId,
      operations,
      language: locale,
      llmProvider: llm, // Model configured in llmProvider (currently gpt-4o-mini)
      controller,
      ...(sectionTopics && sectionTopics.length > 0 && { sectionTopics }),
      ...(customInstructions && { customInstructions }),
      ...(questionContext && { questionContext })
    };

    // 5) Process all questions in a single API call
    controller.report('info', 'adminApp.jobs.log.processingQuestions', { count: selectedQuestions.length });

    // Call generateQuestionInfo API once with all questions
    results = await generateQuestionInfoAPI({
      questions: selectedQuestions,
      options
    });

    // 6) Process and save results for each question
    for (let i = 0; i < selectedQuestions.length; i++) {
      const question = selectedQuestions[i];
      const result = results[i];

      // Check if result is successful and has data
      if (!result.success || !result.data) {
        controller.report('warning', 'adminApp.jobs.log.noQuestionInfo', { name: question.name });
        controller.updateOperation(`question-${question.id}`, 1.0);
        continue;
      }

      // Transform result to localized format
      const customData: QuestionLocaleCustomData = {};

      if (result.data.terms && result.data.terms.length > 0) {
        customData.terms = result.data.terms.map(({ triggers, title, content }) => ({
          triggers,
          ...(title ? { title } : {}),
          content
        }));
      }

      if (result.data.infoSections && result.data.infoSections.length > 0) {
        customData.infoSections = result.data.infoSections.map(({ title, content }) => ({ title, content }));
      }

      controller.report('info', 'adminApp.jobs.log.savingQuestionInfo', { name: question.name });

      try {
        // Only this locale's lists are replaced; the terms and sections generated in the other locales are kept.
        const saveResult = await adminWriter.updateQuestionLocale({
          id: question.id,
          locale,
          data: { customData }
        });

        if (saveResult.type === 'success') {
          controller.report('info', 'adminApp.jobs.log.questionInfoSaved', { name: question.name });
        } else {
          controller.report('warning', 'adminApp.jobs.log.questionInfoSaveFailed', {
            name: question.name,
            detail: JSON.stringify(saveResult)
          });
        }
      } catch (error) {
        const message = (error as Error).message ?? JSON.stringify(error);
        controller.report('warning', 'adminApp.jobs.log.questionInfoSaveFailed', {
          name: question.name,
          detail: message
        });
      }

      // Update pipeline progress
      controller.updateOperation(`question-${question.id}`, 1.0);
    }

    await jobRecord.recordCompletion({ questionsProcessed: results.length });

    return { type: 'success' };
  } catch (error) {
    // Ends the job as aborted, or reports the failure and ends it as failed; the branch itself is shared with `condenseArguments`.
    await jobRecord.recordFailure(error);
    throw error;
  }
}

/**
 * Create a simple pipeline with one operation per question.
 * Each question gets equal weight regardless of operations selected.
 *
 * @param questions - Questions to create pipeline for
 * @returns Pipeline array with one entry per question
 */
function createQuestionPipeline(questions: Array<AnyQuestionVariant>): Array<{ id: string; weight: number }> {
  return questions.map((question) => ({
    id: `question-${question.id}`,
    weight: 1
  }));
}

import { handleQuestion } from '@openvaa/argument-condensation';
import { ENTITY_TYPE, QUESTION_TYPE } from '@openvaa/data';
import { loadElectionData } from '#lib/admin/utils/loadElectionData.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { createSupabaseJobClient } from '#lib/api/dataProvider.ts';
import { getLLMProvider } from '../../llm/llmProvider';
import { assertValidJobId } from '../jobs/assertValidJobId';
import { createJobRecorder } from '../jobs/jobRecord';
import { LiveJob } from '../jobs/jobStore';
import { PipelineController } from '../jobs/pipelineController';
import type { QuestionArguments } from '@openvaa/app-shared';
import type { CondensationRunResult } from '@openvaa/argument-condensation';
import type { Id, Serializable } from '@openvaa/core';
import type { AnyQuestionVariant, SingleChoiceCategoricalQuestion } from '@openvaa/data';
import type { DataApiActionResult } from '#lib/api/base/actionResult.type.ts';
import type { AdapterSource } from '#lib/api/dataProvider.ts';

/**
 * Run argument condensation for selected or all opinion questions.
 * - Loads elections, constituencies, questions, nominations and entities
 * - Builds SupportedQuestion subset (boolean, ordinal, categorical)
 * - Collects nominated entities for the election
 * - Calls handleQuestion for each question sequentially
 * @param args.electionId - Election id to scope questions and nominations
 * @param args.questionIds - If empty, runs all opinion questions applicable to the election
 * @param args.source - The initiating admin's request context, read ONCE for its verified session and then left behind; the job's own client is built from that session's credential and carries every read and every write the run makes, so the whole run reads and writes as one identity and none of it depends on the request outliving it
 * @param args.locale - Language for prompts ('en'|'fi' currently supported)
 * @param args.jobId - The id of the job's `admin_jobs` row, which the form action started as `running`
 * @returns DataApiActionResult indicating success/failure
 */
export async function condenseArguments({
  electionId,
  questionIds,
  source,
  locale,
  jobId
}: {
  electionId: Id;
  questionIds: Array<Id>;
  source: { fetch: Fetch; locals: App.Locals };
  locale: string;
  jobId: string;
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
    locale
  };

  // Accumulate all condensation results across all questions
  const allCondensationResults: Array<{
    questionId: string;
    questionName: string;
    results: Array<CondensationRunResult>;
  }> = [];

  // The job-record half — the job's last write and the abort/fail branch — lives in `createJobRecorder`, which `generateQuestionInfo` shares. Only the `getOutput` thunk and the failure message differ between the two features.
  const jobRecord = createJobRecorder({
    job,
    input: inputParams,
    controller,
    getOutput: () =>
      allCondensationResults.length > 0 ? (allCondensationResults as unknown as Array<Serializable>) : null,
    failureKey: 'adminApp.jobs.log.argumentCondensationFailed'
  });

  try {
    // 1) Load data
    controller.report('info', 'adminApp.jobs.log.loadingData');
    // THE READS MOVE ONTO THE JOB'S CLIENT TOO, and that is a decision rather than a spillover. The parameter documentation above asserts that the whole run reads and writes as one identity; leaving these four reads on the request's client would have made that sentence false the moment the writer moved, and would have left half the run exposed to exactly the expiry this change removes from the other half.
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
    const supportedQuestions = selectedQuestions.filter(
      (q) =>
        q.type === QUESTION_TYPE.Boolean ||
        q.type === QUESTION_TYPE.SingleChoiceOrdinal ||
        q.type === QUESTION_TYPE.SingleChoiceCategorical
    );
    controller.report('info', 'adminApp.jobs.log.supportedQuestions', {
      count: supportedQuestions.length,
      names: supportedQuestions.map((q) => q.name).join(', ')
    });

    if (!supportedQuestions.length) {
      // Initialize with minimal pipeline for this case
      controller.initializePipeline([{ id: 'no-questions', weight: 1 }]);
      controller.report('warning', 'adminApp.jobs.log.noSupportedQuestions', { electionId });
      await jobRecord.recordCompletion({ questionsProcessed: 0 });
      return { type: 'success' };
    }

    // Create pipeline dynamically based on the questions we'll actually process
    const pipeline = createQuestionPipeline(supportedQuestions);
    controller.initializePipeline(pipeline);

    // 3) Collect nominated entities (HasAnswers) for the election
    const entities = Object.values(ENTITY_TYPE).flatMap((t) =>
      dataRoot.findNominations({
        entityType: t,
        electionId: election.id,
        electionRound: election.round
      })
    );

    if (entities.length === 0) {
      controller.report('warning', 'adminApp.jobs.log.noNominatedEntities', { electionId });
      await jobRecord.recordCompletion({ questionsProcessed: 0 });
      return { type: 'success' };
    }

    // 4) LLM setup
    const llm = getLLMProvider();

    // 5) Run condensation sequentially per question
    for (let i = 0; i < supportedQuestions.length; i++) {
      const question = supportedQuestions[i];
      const runId = `admin-${electionId}-${question.id}-${Date.now()}`;
      controller.report('info', 'adminApp.jobs.log.processingQuestion', {
        name: question.name,
        index: i + 1,
        total: supportedQuestions.length
      });

      const condensationResults = await handleQuestion({
        question,
        entities,
        options: {
          llmProvider: llm, // Model configured in llmProvider (currently gpt-4o-mini)
          language: locale,
          runId,
          maxCommentsPerGroup: 1000,
          createVisualizationData: false, // disable FS writes in server env for now
          controller
        }
      });

      // Store results for this question
      allCondensationResults.push({
        questionId: question.id,
        questionName: question.name,
        results: condensationResults
      });

      if (!condensationResults.length || condensationResults.every((r) => !r.data.arguments.length)) {
        controller.report('warning', 'adminApp.jobs.log.noArguments', { name: question.name });
        continue;
      }

      const condensedArguments: Array<QuestionArguments> = condensationResults.map(({ condensationType, data }) => ({
        type: condensationType,
        arguments: data.arguments.map(({ id, text }) => ({ id, content: text }))
      }));

      // Save the condensation results to the question's customData
      controller.report('info', 'adminApp.jobs.log.savingArguments', { name: question.name });

      try {
        // Only this locale's list is replaced; the arguments generated in the other locales are kept.
        const result = await adminWriter.updateQuestionLocale({
          id: question.id,
          locale,
          data: { customData: { arguments: condensedArguments } }
        });

        if (result.type === 'success') {
          controller.report('info', 'adminApp.jobs.log.argumentsSaved', { name: question.name });
        } else {
          controller.report('warning', 'adminApp.jobs.log.argumentsSaveFailed', {
            name: question.name,
            detail: JSON.stringify(result)
          });
        }
      } catch (error) {
        const message = (error as Error).message ?? JSON.stringify(error);
        controller.report('warning', 'adminApp.jobs.log.argumentsSaveFailed', { name: question.name, detail: message });
      }
    }

    await jobRecord.recordCompletion({ questionsProcessed: allCondensationResults.length });

    return { type: 'success' };
  } catch (error) {
    // Ends the job as aborted, or reports the failure and ends it as failed; the branch itself is shared with `generateQuestionInfo`.
    await jobRecord.recordFailure(error);
    throw error;
  }
}

/**
 * Create a pipeline of sub-operations based on the questions to be processed.
 * Each question type creates different sub-operations:
 * - Boolean: pros, cons
 * - Ordinal: pros, cons
 * - Categorical: pros for each category
 */
function createQuestionPipeline(questions: Array<AnyQuestionVariant>): Array<{ id: string; weight: number }> {
  const pipeline: Array<{ id: string; weight: number }> = [];

  // Create equal weight operations for each question, even though the number of llmCalls and their average latency will vary
  for (const question of questions) {
    switch (question.type) {
      case QUESTION_TYPE.Boolean:
        pipeline.push(
          { id: `question-${question.id}-boolean-pros`, weight: 1 },
          { id: `question-${question.id}-boolean-cons`, weight: 1 }
        );
        break;

      case QUESTION_TYPE.SingleChoiceOrdinal:
        pipeline.push(
          { id: `question-${question.id}-ordinal-pros`, weight: 1 },
          { id: `question-${question.id}-ordinal-cons`, weight: 1 }
        );
        break;

      case QUESTION_TYPE.SingleChoiceCategorical: {
        // For categorical questions, create a pros operation for each choice/category
        const categoricalQuestion = question as SingleChoiceCategoricalQuestion;
        for (const choice of categoricalQuestion.choices) {
          pipeline.push({
            id: `question-${question.id}-categorical-${choice.id}-pros`,
            weight: 1
          });
        }
        break;
      }

      default:
        // Unknown question type, create a generic operation
        pipeline.push({ id: `question-${question.id}-generic`, weight: 1 });
    }
  }

  return pipeline;
}

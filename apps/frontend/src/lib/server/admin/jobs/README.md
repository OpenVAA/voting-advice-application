# Admin jobs

An admin job is one run of an Admin App feature (`AdminFeature`: `ArgumentCondensation` or `QuestionInfoGeneration`). Its record is a row of `public.admin_jobs` (`apps/supabase/supabase/schema/108-admin-jobs.sql`), from the job's start to its end. Every frontend task reads and writes the same rows, so the job panels show the same jobs whichever task serves the request, and the jobs survive a deploy.

## The parts

- **The table** `admin_jobs`: one row per job, scoped to the project and readable and writable by holders of `project.edit_questions`. A row is _live_ while its `end_status` is `running` or `aborting`; then it holds how the job ended: `completed`, `failed` or `aborted`.
- **The admin writer** (`SupabaseAdminWriter`, obtained with `createAdminWriter` from `#lib/api/adminWriter.ts`): `startJobRecord`, `updateJobRecord`, `listJobRecords`, `getJobRecord` and `requestJobAbort`, each over the project-scoped `admin_jobs` table.
- **`createJobSource`** (`jobSource.ts`): the source a job reads and writes through, shared by both features. It refuses a blank job id and a request that names no project, then builds the job's own client from the admin's verified session.
- **`LiveJob`** (`liveJob.ts`): the running job in the task that runs it. It holds the job's progress and messages and writes them to the row every `JOB_HEARTBEAT_INTERVAL_MS` (one second); each write reads back the row's status.
- **`PipelineController`** (`pipelineController.ts`): the `Controller` handed to the LLM packages. It turns a pipeline of weighted operations and sub-operations into the job's progress, adds the job's messages, and throws an `AbortError` from `checkAbort()` once the job has been asked to stop.
- **`createJobRecorder`** (`jobRecord.ts`): the job's last write, shared by both features: `recordCompletion(metadata)` and `recordFailure(error)`, which tells a cooperative abort from a failure.
- **The endpoints** under `/api/admin/[[project=uuid]]/jobs/**`, which the Admin App's job panels poll, and the **UI components** in `#lib/admin/components/jobs/`.

## Job lifecycle

1. **Start.** The feature's form action (`routes/admin/[[project=uuid]]/(protected)/<feature>/+page.server.ts`) passes `requireAdminFeatureAction(..., 'llm')`, the admin gate and then the feature gate, then calls `startJobRecord` with the address of the verified session as the author. The row is inserted as `running`. The unique index `idx_admin_jobs_one_live_job_per_feature` admits one live job per project and feature, so a second start answers `undefined` and the action returns `409`.
2. **Run.** The action calls the feature (`#lib/server/admin/features/`) with the job's id. The feature builds its own source from the request with `createJobSource`, an admin writer over that source, a `LiveJob` over the writer and a `PipelineController` over the job.
3. **Heartbeat.** Each write moves the row's `heartbeat_at` (the `admin_jobs_heartbeat` trigger). A live row whose heartbeat is more than 30 seconds old belongs to a task that has stopped: `fail_stale_admin_jobs` sets it to `failed`. The listing endpoints call it before they read, and inserting a live row calls it first, so a stopped task's job neither shows as running nor holds its feature.
4. **Abort.** An admin's abort sets the row to `aborting`. The job's next write reads that back, `checkAbort()` throws an `AbortError` at the next check, and the recorder ends the job as `aborted`. A row that is no longer live when the job writes it (the stale rule failed it) stops the job the same way, and so do writes that have failed for longer than `JOB_STALE_AFTER_MS` (30 seconds, the stale rule's window), as they do once the admin's credential expires: the row is failed by then, so the run ends without saving further results.
5. **End.** The recorder's last write sets the end status and end time with the job's input, output, metadata, progress and messages. A finished row is not written again: the UPDATE policy reaches live rows only.

## Writing a feature

```typescript
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { createJobRecorder } from '#lib/server/admin/jobs/jobRecord.ts';
import { createJobSource } from '#lib/server/admin/jobs/jobSource.ts';
import { LiveJob } from '#lib/server/admin/jobs/liveJob.ts';
import { PipelineController } from '#lib/server/admin/jobs/pipelineController.ts';

const jobSource = await createJobSource({ jobId, source }); // the job's own client, built from the admin's session
const adminWriter = createAdminWriter(jobSource);
const job = new LiveJob(jobId, adminWriter);
const controller = new PipelineController(job);
const jobRecord = createJobRecorder({
  job,
  input,
  controller,
  getOutput: () => results,
  failureKey: 'adminApp.jobs.log.myFeatureFailed'
});

try {
  controller.initializePipeline([
    { id: 'data-loading', weight: 1 },
    { id: 'question-processing', weight: 4 }
  ]);
  controller.updateOperation('data-loading', 1); // completes the first operation and moves to the next

  controller.defineSubOperations('question-processing', [{ id: 'q1' }, { id: 'q2' }]);
  controller.updateSubOperation('question-processing', 'q1', 0.5);

  controller.report('info', 'adminApp.jobs.log.processingQuestion', { name: 'Taxes', index: 1, total: 2 });
  controller.report('warning', 'adminApp.jobs.log.noArguments', { name: 'Taxes' });
  controller.checkAbort(); // throws an AbortError when the job has been asked to stop

  await jobRecord.recordCompletion({ questionsProcessed: 2 });
} catch (error) {
  await jobRecord.recordFailure(error);
  throw error;
}
```

Every path that ends the run without throwing calls `recordCompletion`; otherwise the row stays live until its heartbeat goes stale and it reads as failed.

## API endpoints

Each endpoint is gated by `requireVerifiedAdmin` and reaches the table through an admin writer over the request's own client.

- `GET /api/admin/[<project>/]jobs/active` — the project's live jobs (`?jobType=`)
- `GET /api/admin/[<project>/]jobs/past` — the project's ended jobs, newest first (`?jobType=`, `?statuses[]=`, and `?startFrom=` for the jobs written since)
- `GET /api/admin/[<project>/]jobs/single/[jobId]/progress` — one job
- `POST /api/admin/[<project>/]jobs/single/[jobId]/abort` — ask a running job to stop; `404` when the project has no running job with the id
- `POST /api/admin/[<project>/]jobs/abort-all` — ask every running job of the project to stop

Each answers jobs as `JobInfo` (`jobInfo.type.ts`). Jobs are started by the features' form actions, not through these endpoints.

## Messages

A job's messages are stored whole in the row's `messages` column, a JSON array the database does not read. Each message is a `JobMessage`: its level, a translation key under `adminApp.jobs.log`, the values of the key's placeholders and a timestamp, so the job panels render it with `t(key, params)` in the reader's locale. A feature adds its messages with `controller.report(type, key, params)`. The LLM packages call the controller's `info`, `warning` and `error` with their own text, which is stored verbatim as the `detail` parameter of `adminApp.jobs.log.detail`, as is the text of an error the job reports. `LiveJob` keeps the newest `DEFAULT_MAX_MESSAGES` (1000) of each type, a constant of `#lib/admin/components/jobs/shared.ts`:

```typescript
import { DEFAULT_MAX_MESSAGES, DEFAULT_MESSAGES_HEIGHT } from '#lib/admin/components/jobs/shared.ts';
```

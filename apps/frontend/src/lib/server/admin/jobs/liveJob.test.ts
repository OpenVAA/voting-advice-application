import { log } from '@openvaa/app-shared';
import { AbortError } from '@openvaa/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JOB_HEARTBEAT_INTERVAL_MS, JOB_STALE_AFTER_MS, LiveJob } from './liveJob';
import { PipelineController } from './pipelineController';
import type { JobStatus } from './jobStore.type';

/** A writer whose `updateJobRecord` answers the given status, `undefined` for a row that is no longer live, and records every write. */
function fakeWriter(status: JobStatus | undefined) {
  return { updateJobRecord: vi.fn(async () => status) };
}

describe('LiveJob', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('writes its progress and messages to its row on every heartbeat, changed or not', async () => {
    const writer = fakeWriter('running');
    const job = new LiveJob('job-1', writer);
    job.setProgress(0.5);
    job.addMessage('info', 'adminApp.jobs.log.processingQuestion', { name: 'Taxes', index: 1, total: 2 });

    await vi.advanceTimersByTimeAsync(JOB_HEARTBEAT_INTERVAL_MS);
    await vi.advanceTimersByTimeAsync(JOB_HEARTBEAT_INTERVAL_MS);

    expect(writer.updateJobRecord).toHaveBeenCalledTimes(2);
    expect(writer.updateJobRecord).toHaveBeenLastCalledWith({
      jobId: 'job-1',
      data: {
        progress: 0.5,
        messages: [
          expect.objectContaining({
            type: 'info',
            key: 'adminApp.jobs.log.processingQuestion',
            params: { name: 'Taxes', index: 1, total: 2 }
          })
        ]
      }
    });
    expect(job.abortRequested).toBe(false);
    await job.finish('completed');
  });

  it('turns an abort request read back from its row into an AbortError at the controller’s next check', async () => {
    const job = new LiveJob('job-1', fakeWriter('aborting'));
    const controller = new PipelineController(job);
    expect(() => controller.checkAbort()).not.toThrow();

    await vi.advanceTimersByTimeAsync(JOB_HEARTBEAT_INTERVAL_MS);

    expect(job.abortRequested).toBe(true);
    expect(() => controller.checkAbort()).toThrow(AbortError);
    expect(job.messages.map(({ key }) => key)).toContain('adminApp.jobs.log.abortRequested');
    await job.finish('aborted');
  });

  it('stores a feature’s message by key and a package’s text as the detail of the generic key', async () => {
    const job = new LiveJob('job-1', fakeWriter('running'));
    const controller = new PipelineController(job);
    const consoleInfo = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    controller.report('info', 'adminApp.jobs.log.questionsResolved', { count: 2, names: 'A, B' });
    controller.warning('Found 3 pros!');

    expect(job.messages).toEqual([
      expect.objectContaining({
        type: 'info',
        key: 'adminApp.jobs.log.questionsResolved',
        params: { count: 2, names: 'A, B' }
      }),
      expect.objectContaining({ type: 'warning', key: 'adminApp.jobs.log.detail', params: { detail: 'Found 3 pros!' } })
    ]);
    consoleInfo.mockRestore();
    consoleWarn.mockRestore();
    await job.finish('completed');
  });

  it('stops when its row is no longer live', async () => {
    const job = new LiveJob('job-1', fakeWriter(undefined));

    await vi.advanceTimersByTimeAsync(JOB_HEARTBEAT_INTERVAL_MS);

    expect(job.abortRequested).toBe(true);
    await job.finish('aborted');
  });

  it('stops once its writes have failed for longer than the stale window, logging the failure once', async () => {
    const warn = vi.spyOn(log, 'warn').mockImplementation(() => undefined);
    const writer = { updateJobRecord: vi.fn(async (): Promise<JobStatus | undefined> => 'running') };
    const job = new LiveJob('job-1', writer);
    const controller = new PipelineController(job);
    await vi.advanceTimersByTimeAsync(JOB_HEARTBEAT_INTERVAL_MS);
    writer.updateJobRecord.mockRejectedValue(new Error('JWT expired'));

    await vi.advanceTimersByTimeAsync(JOB_STALE_AFTER_MS);
    expect(job.abortRequested).toBe(false);
    expect(() => controller.checkAbort()).not.toThrow();

    await vi.advanceTimersByTimeAsync(JOB_HEARTBEAT_INTERVAL_MS);
    expect(job.abortRequested).toBe(true);
    expect(() => controller.checkAbort()).toThrow(AbortError);
    expect(job.messages.map(({ key }) => key)).toContain('adminApp.jobs.log.endedElsewhere');
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
    await job.finish('aborted').catch(() => undefined);
  });

  it('ends once: the last write carries the end status and the record, and the heartbeat stops', async () => {
    const writer = fakeWriter('running');
    const job = new LiveJob('job-1', writer);
    job.setProgress(0.4);

    await job.finish('completed', { output: ['result'], metadata: { questionsProcessed: 1 } });
    await job.finish('failed');
    await vi.advanceTimersByTimeAsync(JOB_HEARTBEAT_INTERVAL_MS * 3);

    expect(writer.updateJobRecord).toHaveBeenCalledTimes(1);
    expect(writer.updateJobRecord).toHaveBeenCalledWith({
      jobId: 'job-1',
      data: {
        progress: 1,
        messages: [],
        endStatus: 'completed',
        output: ['result'],
        metadata: { questionsProcessed: 1 }
      }
    });
  });

  it('keeps the newest messages of each type within the limit', async () => {
    const job = new LiveJob('job-1', fakeWriter('running'));
    job.addMessage('warning', 'adminApp.jobs.log.aborted');
    for (let i = 0; i <= 1000; i++) job.addMessage('info', 'adminApp.jobs.log.detail', { detail: `info ${i}` });

    const infos = job.messages.filter(({ type }) => type === 'info');
    expect(infos).toHaveLength(1000);
    expect(infos[0].params).toEqual({ detail: 'info 1' });
    expect(job.messages.filter(({ type }) => type === 'warning')).toHaveLength(1);
    await job.finish('completed');
  });
});

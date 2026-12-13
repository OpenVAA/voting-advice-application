import { AbortError } from '@openvaa/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JOB_HEARTBEAT_INTERVAL_MS, LiveJob } from './jobStore';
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
    job.addMessage('info', 'Loading');

    await vi.advanceTimersByTimeAsync(JOB_HEARTBEAT_INTERVAL_MS);
    await vi.advanceTimersByTimeAsync(JOB_HEARTBEAT_INTERVAL_MS);

    expect(writer.updateJobRecord).toHaveBeenCalledTimes(2);
    expect(writer.updateJobRecord).toHaveBeenLastCalledWith({
      jobId: 'job-1',
      data: { progress: 0.5, messages: [expect.objectContaining({ type: 'info', message: 'Loading' })] }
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
    expect(job.messages.map(({ message }) => message)).toContain('Abort requested');
    await job.finish('aborted');
  });

  it('stops when its row is no longer live', async () => {
    const job = new LiveJob('job-1', fakeWriter(undefined));

    await vi.advanceTimersByTimeAsync(JOB_HEARTBEAT_INTERVAL_MS);

    expect(job.abortRequested).toBe(true);
    await job.finish('aborted');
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
    job.addMessage('warning', 'kept');
    for (let i = 0; i <= 1000; i++) job.addMessage('info', `info ${i}`);

    const infos = job.messages.filter(({ type }) => type === 'info');
    expect(infos).toHaveLength(1000);
    expect(infos[0].message).toBe('info 1');
    expect(job.messages.filter(({ type }) => type === 'warning')).toHaveLength(1);
    await job.finish('completed');
  });
});

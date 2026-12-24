import { flushSync } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JobStatesProvider } from './jobStates.svelte';
import type { JobInfo } from '#lib/server/admin/jobs/jobInfo.type.ts';

const pageState = vi.hoisted(() => ({ params: {} as Record<string, string | undefined> }));
vi.mock('$app/state', () => ({ page: pageState }));

function job(id: string, status: JobInfo['status']): JobInfo {
  return {
    id,
    jobType: 'ArgumentCondensation',
    author: 'admin@example.org',
    status,
    progress: 0,
    startTime: '2026-01-01T00:00:00.000Z',
    lastActivityTime: '2026-01-01T00:00:00.000Z',
    infoMessages: [],
    warningMessages: [],
    errorMessages: []
  } as JobInfo;
}

describe('JobStatesProvider across a change of project', () => {
  let cleanup: (() => void) | undefined;

  afterEach(() => {
    cleanup?.();
    vi.unstubAllGlobals();
  });

  it('drops the previous project jobs and restarts the past-jobs cursor', async () => {
    const jobsByProject: Record<string, Array<JobInfo>> = { a: [job('a-1', 'running')], b: [] };
    const pastUrls: Array<URL> = [];
    vi.stubGlobal('fetch', async (input: string) => {
      const url = new URL(input);
      const project = url.pathname.includes('/b/') ? 'b' : 'a';
      if (url.pathname.endsWith('/past')) {
        pastUrls.push(url);
        return new Response('[]');
      }
      return new Response(JSON.stringify(jobsByProject[project]));
    });
    let jobs!: JobStatesProvider;
    cleanup = $effect.root(() => {
      jobs = new JobStatesProvider();
    });

    pageState.params = { project: 'a' };
    jobs.startPolling();
    await vi.waitFor(() => expect(jobs.activeJobsByFeature.size).toBe(1));
    jobs.stopPolling();

    pageState.params = { project: 'b' };
    pastUrls.length = 0;
    jobs.startPolling();
    await vi.waitFor(() => expect(pastUrls.length).toBe(1));
    await vi.waitFor(() => {
      flushSync();
      expect(jobs.activeJobsByFeature.size).toBe(0);
    });
    jobs.stopPolling();
    expect(pastUrls[0].searchParams.has('startFrom')).toBe(false);
  });

  it('discards an answer for the previous project that arrives after the change', async () => {
    const answersOfA: Array<{ past: boolean; resolve: (response: Response) => void }> = [];
    let requestsOfB = 0;
    vi.stubGlobal('fetch', (input: string) => {
      const { pathname } = new URL(input);
      if (pathname.includes('/b/')) {
        requestsOfB += 1;
        return Promise.resolve(new Response('[]'));
      }
      return new Promise<Response>((resolve) => {
        answersOfA.push({ past: pathname.endsWith('/past'), resolve });
      });
    });
    let jobs!: JobStatesProvider;
    cleanup = $effect.root(() => {
      jobs = new JobStatesProvider();
    });

    pageState.params = { project: 'a' };
    jobs.startPolling();
    await vi.waitFor(() => expect(answersOfA.length).toBe(2));
    jobs.stopPolling();

    pageState.params = { project: 'b' };
    jobs.startPolling();
    await vi.waitFor(() => expect(requestsOfB).toBe(2));
    jobs.stopPolling();

    for (const { past, resolve } of answersOfA) {
      resolve(new Response(JSON.stringify(past ? [] : [job('a-1', 'running')])));
    }
    await new Promise((settle) => setTimeout(settle, 0));
    flushSync();
    expect(jobs.activeJobsByFeature.size).toBe(0);
  });
});

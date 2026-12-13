/**
 * `JobDetails.svelte` — one job's card, mounted for real against a fake admin context in Finnish whose `t` returns its key with its parameters.
 *
 * Every text the card shows comes from a key, and every date, time and number is formatted with `Intl` in the context's locale.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { JobInfo, JobStatus } from '#lib/server/admin/jobs/jobStore.type.ts';

const LOCALE = 'fi';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({
    t,
    abortJob: vi.fn(async () => undefined),
    get locale() {
      return LOCALE;
    }
  })
}));

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t,
    get locale() {
      return LOCALE;
    }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t, darkMode: false })
}));

const JobDetails = (await import('./JobDetails.svelte')).default;

const STATUSES: ReadonlyArray<JobStatus> = ['running', 'aborting', 'completed', 'failed', 'aborted'];

function job(status: JobStatus, overrides: Partial<JobInfo> = {}): JobInfo {
  const active = status === 'running' || status === 'aborting';
  return {
    id: 'abcdef12-3456-7890-abcd-ef1234567890',
    jobType: 'ArgumentCondensation',
    author: 'admin@openvaa.test',
    status,
    progress: 0.42,
    startTime: '2026-08-31T09:15:00.000Z',
    endTime: active ? undefined : '2026-08-31T09:20:07.000Z',
    lastActivityTime: '2026-08-31T09:19:30.000Z',
    infoMessages: [],
    warningMessages: [],
    errorMessages: [],
    ...overrides
  };
}

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

function render(info: JobInfo): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(JobDetails, { target, props: { job: info } });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

function textOf(element: Element | null | undefined): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

describe('JobDetails.svelte shows no English literal and no hand-formatted value', () => {
  it.each(STATUSES)('names the %s status by its key, never by the raw status', async (status) => {
    const target = render(job(status));
    const badge = target.querySelector('.badge');
    expect(textOf(badge)).toBe(`adminApp.jobs.status.${status}`);
    await expectNoAxeViolations(target);
  });

  it('shows the id prefix through one key with the id as its parameter', () => {
    const target = render(job('completed'));
    expect(target.textContent).toContain('adminApp.jobs.jobId{"id":"abcdef12"}');
    expect(target.textContent).not.toMatch(/adminApp\.jobs\.id(?!\w)/);
  });

  it('shows the duration through a key with minutes and seconds as parameters', () => {
    const target = render(job('completed'));
    expect(target.textContent).toContain('adminApp.jobs.durationValue{"minutes":5,"seconds":7}');
  });

  it('formats the start in the context locale inside a time element', () => {
    const info = job('completed');
    const target = render(info);
    const time = target.querySelector(`time[datetime="${info.startTime}"]`);
    expect(time).not.toBeNull();
    expect(time?.textContent?.trim()).toBe(
      new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(info.startTime))
    );
  });

  it('formats the aborting percentage in the context locale', async () => {
    const info = job('aborting');
    const target = render(info);
    expect(target.textContent).toContain(new Intl.NumberFormat(LOCALE, { style: 'percent' }).format(info.progress));
    await expectNoAxeViolations(target);
  });
});

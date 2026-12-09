import type { SvelteHTMLElements } from 'svelte/elements';
import type { JobInfo } from '#lib/server/admin/jobs/jobStore.type.ts';

export type JobDetailsProps = SvelteHTMLElements['article'] & {
  job: JobInfo;
};

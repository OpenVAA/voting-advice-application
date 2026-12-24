import type { SvelteHTMLElements } from 'svelte/elements';
import type { AdminFeature } from '#lib/admin/features.ts';

export type FeatureJobsProps = SvelteHTMLElements['section'] & {
  feature: AdminFeature;
  /** Whether to show the link to the feature's page. @default true */
  showFeatureLink?: boolean;
};

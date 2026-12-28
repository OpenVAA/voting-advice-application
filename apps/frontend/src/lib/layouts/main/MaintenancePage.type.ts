import type { SvelteHTMLElements } from 'svelte/elements';
import type { EventAttributes } from '#lib/analytics/events.schema.ts';

export type MaintenancePageProps = SvelteHTMLElements['main'] & {
  /**
   * The maintenance page title. @default t('maintenance.title')
   */
  title?: string;
  /**
   * The maintenance page content. @default t('dynamic.maintenance.content')
   */
  content?: string;
  /**
   * The hero emoji to display. @default t('dynamic.maintenance.heroEmoji')
   */
  emoji?: string;
  /**
   * Why the page is shown, sent with its `maintenance_shown` event. @default 'maintenance'
   */
  reason?: EventAttributes<'maintenance_shown'>['reason'];
};

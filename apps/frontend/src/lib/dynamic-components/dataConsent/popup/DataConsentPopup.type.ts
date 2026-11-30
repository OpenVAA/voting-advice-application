import type { AnalyticsApp } from '$lib/analytics/modes';
import type { ModalProps } from '$lib/components/modal';

export type DataConsentPopupProps = Partial<ModalProps> & {
  /** The app whose consent the dialog asks: its prompt, its title and its test id. Default: `'voter'`. */
  app?: AnalyticsApp;
};

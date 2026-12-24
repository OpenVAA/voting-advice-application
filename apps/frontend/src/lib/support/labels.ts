import type { SupportTicketCategory, SupportTicketContext } from '@openvaa/app-shared';
import type { TranslationKey } from '#types/index.ts';

/** The label of each category of a support ticket. */
export const CATEGORY_KEYS: Readonly<Record<SupportTicketCategory, TranslationKey>> = {
  'sign-in': 'support.category.signIn',
  registration: 'support.category.registration',
  profile: 'support.category.profile',
  nominations: 'support.category.nominations',
  results: 'support.category.results',
  'technical-error': 'support.category.technicalError',
  accessibility: 'support.category.accessibility',
  other: 'support.category.other'
};

/** The label of each key of a support ticket's context. */
export const CONTEXT_KEYS: Readonly<Record<keyof SupportTicketContext, TranslationKey>> = {
  app: 'support.details.key.app',
  route_id: 'support.details.key.routeId',
  locale: 'support.details.key.locale',
  build: 'support.details.key.build',
  app_version: 'support.details.key.appVersion',
  viewport: 'support.details.key.viewport',
  client_time: 'support.details.key.clientTime',
  election_ids: 'support.details.key.electionIds',
  constituency_ids: 'support.details.key.constituencyIds',
  error_status: 'support.details.key.errorStatus',
  failure: 'support.details.key.failure',
  client_errors: 'support.details.key.clientErrors',
  signed_in: 'support.details.key.signedIn',
  has_password: 'support.details.key.hasPassword'
};

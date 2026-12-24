/**
 * The consent modes analytics can run in: `gated` asks the visitor before any event other than the pageview is sent, `free` sends without asking and keeps no visit id on sensitive events. The deployment's environment sets the default mode, and a project may store its own choice in `analytics.consentMode` of its settings.
 */
export const CONSENT_MODES = ['gated', 'free'] as const;

/** One of {@link CONSENT_MODES}. */
export type ConsentMode = (typeof CONSENT_MODES)[number];

/**
 * The visit-id modes analytics can run in: `memory` keeps one visit id in memory for the life of the page, `none` sends no visit id at all. The deployment's environment sets the default mode, and a project may store its own choice in `analytics.visitIdMode` of its settings.
 */
export const VISIT_ID_MODES = ['memory', 'none'] as const;

/** One of {@link VISIT_ID_MODES}. */
export type VisitIdMode = (typeof VISIT_ID_MODES)[number];

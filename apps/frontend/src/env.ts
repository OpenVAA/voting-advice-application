import { defineEnvVars } from '@sveltejs/kit/env';

/** Reads a variable as it is set, `undefined` when it is unset. The app's own start-up rules (`#lib/server/startup/requiredEnv.ts`) decide which values are required or invalid, so no variable is validated here. */
function raw(input: string | undefined): string | undefined {
  return input;
}

/**
 * Every environment variable the frontend reads, each read at run time rather than inlined at build time, so one built image serves any deployment.
 *
 * A variable that is not declared here is not visible to the app at all. `#lib/server/privateEnv.ts` and `#lib/utils/publicEnv.ts` hand the private and the public ones to the rest of the app as one record each.
 */
export const variables = defineEnvVars({
  ANALYTICS_CONSENT_MODE: { schema: raw },
  ANALYTICS_FLUSH_INTERVAL_MS: { schema: raw },
  ANALYTICS_POSTHOG_HOST: { schema: raw },
  ANALYTICS_POSTHOG_KEY: { schema: raw },
  ANALYTICS_PROVIDER: { schema: raw },
  ANALYTICS_RESEARCH_PRIOR_CONSENT: { schema: raw },
  ANALYTICS_VISIT_ID_MODE: { schema: raw },
  CONNECTED_PROGRAMS: { schema: raw },
  CONNECTED_PROGRAMS_SECRET: { schema: raw },
  DEPLOYMENT_DIAGNOSTICS: { schema: raw },
  DEPLOYMENT_HOSTS: { schema: raw },
  HOST_HEADER: { schema: raw },
  IDENTITY_CALLBACK_SERVER_SECRET: { schema: raw },
  IDENTITY_PROVIDER_DECRYPTION_JWKS: { schema: raw },
  IDENTITY_PROVIDER_ISSUER: { schema: raw },
  IDENTITY_PROVIDER_JWKS_URI: { schema: raw },
  IDURA_DOMAIN: { schema: raw },
  IDURA_SIGNING_JWKS: { schema: raw },
  IDURA_SIGNING_KEY_KID: { schema: raw },
  LLM_BEDROCK_REGION: { schema: raw },
  LLM_JOB_TOKEN_BUDGET: { schema: raw },
  LLM_MODEL: { schema: raw },
  LLM_OPENAI_API_KEY: { schema: raw },
  LLM_PROVIDER: { schema: raw },
  ORIGIN: { schema: raw },
  PROJECT_RESOLUTION: { schema: raw },
  PUBLIC_BOT_CHECK_SITE_KEY: { public: true, schema: raw },
  PUBLIC_DEBUG: { public: true, schema: raw },
  PUBLIC_IDENTITY_PROVIDER_CLIENT_ID: { public: true, schema: raw },
  PUBLIC_IDENTITY_PROVIDER_TYPE: { public: true, schema: raw },
  PUBLIC_LOG_LEVEL: { public: true, schema: raw },
  PUBLIC_PROJECT_ID: { public: true, schema: raw },
  PUBLIC_SUPABASE_PUBLISHABLE_KEY: { public: true, schema: raw },
  PUBLIC_SUPABASE_URL: { public: true, schema: raw }
});

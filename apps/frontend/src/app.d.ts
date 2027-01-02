import type { FeatureKeyword, GrantPermission, PlanFeature, UserProject } from '@openvaa/app-shared';
import type { Session, SupabaseClient, User } from '@supabase/supabase-js';
import type { IdentityProviderArrival } from '#contestant/gates/gates.ts';
import type { AnalyticsProjection } from '#lib/analytics/modes.ts';
import type { SupabaseDatabase } from '#lib/api/adapters/supabase/supabaseAdapter.type.ts';
import type { DPReturnType } from '#lib/api/base/dataProvider.type.ts';
import type { BasicUserData, EntityUserData, UserEntity } from '#lib/api/base/dataWriter.type.ts';
import type { ActAsState } from '#lib/auth/actAs.ts';
import type { ProjectChoice } from '#lib/extension/types.ts';
import type { LocaleRouting } from '#lib/i18n/routing.ts';
import type { AppPreview } from '#lib/preview/preview.ts';
import type { HostClass } from '#lib/server/project/projectResolutionHandle.ts';

// See https://kit.svelte.dev/docs/types#app for information about these interfaces and what to do when importing types
declare global {
  namespace App {
    interface Locals {
      supabase: SupabaseClient<SupabaseDatabase>;
      safeGetSession(): Promise<{
        session: Session | null;
        user: User | null;
      }>;
      currentLocale: string;
      preferredLocale?: string;
      /** The default locale and the offered locales, in pool order, of the request's project, set by the locale handle; the static default and the whole pool while they are unknown. */
      localeRouting: LocaleRouting;
      /** Whether `localeRouting` is the request's own routing, set by the locale handle; `false` while the project's locales could not be read and the fallback stands in for them. */
      localesKnown: boolean;
      /** The project this request is served for, set by the project-resolution handle; `undefined` on a deployment host until a project is named, and on a hostless route in host mode. */
      projectId: string | undefined;
      /** How the request's host was classified. */
      hostClass: HostClass;
    }
    interface PageData {
      // Globally used data
      appCustomizationData?: DPReturnType['appCustomization'] | Promise<Error>;
      appSettingsData?: DPReturnType['appSettings'] | Promise<Error>;
      constituencyData?: DPReturnType['constituencies'] | Promise<Error>;
      electionData?: DPReturnType['elections'] | Promise<Error>;
      questionData?: DPReturnType['questions'] | Promise<Error>;
      /** Whether an analytics relay is active and in which modes, from the root loads. */
      analytics?: AnalyticsProjection;
      /** The project's default locale and the locales it offers, from the root server load; the root universal load applies both in the browser. */
      localeRouting?: LocaleRouting;
      /** The request's project, from the root server load; `null` on a deployment-host request that names no project, for which the root universal load built no adapter and its data members are empty. Every universal load builds its adapters for it. */
      projectId?: string | null;
      /** Why the visitor sees the project's apps while the public may not, from the root server load; `null` for everybody else. */
      appPreview?: AppPreview | null;

      // Voter App
      nominationData?: DPReturnType['nominations'] | Promise<Error>;

      // Contestant App and Admin App
      /** The projection of the request's session that the outermost server loads of the Contestant App and the Admin App return, or `null` when no user is signed in. */
      session?: { userId: string; expiresAt: number | null } | null;

      // Contestant App
      contestantUserData?: EntityUserData<true>;
      /** The signed-in user, from the load of the Contestant App's protected tree. */
      user?: BasicUserData;
      /** The entities the signed-in user edits, of the types the project serves, from the same load, or `null` when the list could not be read. */
      entities?: Array<UserEntity> | null;
      /** The identity provider's arrival marker, from the same load while a gate is pending. */
      arrival?: IdentityProviderArrival;
      /** The entity an admin acts as and the lock on its own users, from the same load when the route names an entity the admin does not edit. */
      actAs?: ActAsState;

      // Admin App
      /** The feature keywords known to be disabled for the project, from the protected load; the Admin App does not link to their pages. */
      disabledFeatures?: ReadonlyArray<FeatureKeyword>;
      /** The features the project's plan leaves out, from the protected load; the Admin App says so where they are set up. */
      withheldFeatures?: ReadonlyArray<PlanFeature>;
      /** The admin's permissions on the project, from the protected load, or `null` when they could not be read; the Admin App does not link to a page that needs one the admin lacks. */
      permissions?: ReadonlyArray<GrantPermission> | null;
      /** The open project's status, from the protected load, or `null` when it could not be read. */
      projectStatus?: UserProject['status'] | null;
      /** Whether the deployment lets programs act for administrators, from the protected load; the Admin App links to the page of their programs only then. */
      connectedProgramsEnabled?: boolean;
      /** Whether the project's setup waits for the admin, from the protected load; the Admin App then opens only the pages that come before it. */
      setupPending?: boolean;
      /** The projects the Admin App's project chooser, or a downstream's project selection, offers, from the protected load for a request that names a project, or `null` when they could not be read. */
      projectChoices?: ReadonlyArray<ProjectChoice> | null;
    }
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface PageState {}
    interface Error {
      message: string;
      description?: string;
      emoji?: string;
    }
    // interface Platform {}
  }
}

export {};

import type { Session, SupabaseClient, User } from '@supabase/supabase-js';
import type { IdentityProviderArrival } from '#contestant/gates/gates.ts';
import type { AnalyticsProjection } from '#lib/analytics/modes.ts';
import type { SupabaseDatabase } from '#lib/api/adapters/supabase/supabaseAdapter.type.ts';
import type { DPReturnType } from '#lib/api/base/dataProvider.type.ts';
import type { BasicUserData, EntityUserData, UserEntity } from '#lib/api/base/dataWriter.type.ts';
import type { ActAsState } from '#lib/auth/actAs.ts';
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
      /** The project's default locale the locale handle applied to this request, from `projects.default_locale`, or the static fallback while it is unknown. */
      defaultLocale: string;
      /** The locales the request's project offers, in pool order, set by the locale handle; the whole pool while they are unknown. */
      locales: ReadonlyArray<string>;
      /** Whether `defaultLocale` and `locales` are the request's own routing, set by the locale handle; `false` while the project's locales could not be read and the fallback stands in for them. */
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
      /** The project's default locale, from the root server load; the root universal load applies it in the browser. */
      defaultLocale?: string;
      /** The locales the project offers, from the root server load; the root universal load applies them in the browser. */
      locales?: ReadonlyArray<string>;
      /** The request's project, from the root server load; `null` on a deployment-host request that names no project. Every universal load builds its adapters for it. */
      projectId?: string | null;
      /** Set by the root universal load when the request names no project: it built no adapter and its data members are empty. */
      projectless?: boolean;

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

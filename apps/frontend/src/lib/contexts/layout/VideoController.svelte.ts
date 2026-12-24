import { resolveVideoContent } from '@openvaa/app-shared';
import { reportCaughtError } from '#lib/clientErrors/reporter.ts';
import { getDefaultLocale, getProjectLocales } from '#lib/i18n/index.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { hasOverlay } from '#lib/utils/viewTransition.ts';
import { page } from '$app/state';
import type { StoredVideoField } from '@openvaa/app-shared';
import type { OptionalVideoProps, Video, VideoMode } from '#lib/components/video/index.ts';
import type { VideoController as VideoControllerApi } from './layoutContext.type';

/**
 * The video player controller. `show`, `hasContent`, `mode` and `player` are public `$state` fields, so reading them tracks.
 *
 * `retainWithin` (an option of `load`, kept in the field of the same name) names a route-id prefix inside which the host's navigation hooks keep the video, through `videoNavigationAction`.
 *
 * `load` is an ARROW-FUNCTION FIELD so it survives `const { load } = video` detach (it captures `this`). It takes the stored `custom_data.video` value and resolves it with `resolveVideoContent` for the current locale, the project's default locale and the locales it offers: the locale's video, texts and caption file, with the caption file's own language. It returns `false` when there is no `player` ref, and when the stored value is refused, which it logs and reports with `reportCaughtError` without touching the player. Otherwise it awaits `player.load` with the resolved content and the optional props; on a truthy result it clears `shouldClearContent`, sets `hasContent = true`, and (default `autoshow:true`) sets `show = true`. A video loaded with `retainWithin` while the page already shows the results entity drawer, as on a direct link to an entity, is paused at once: the page under the modal drawer is inert, so the voter could not pause it there.
 *
 * There is NO `$effect` here: the navigation-driven auto-hide stays in the host's `beforeNavigate` / `afterNavigate` hooks in `initLayoutContext()`, which toggle the public `shouldClearContent` field and drive the instance. That field is NOT part of the public `VideoController` interface, so it is kept off the typed surface (the class still satisfies `implements VideoControllerApi`).
 */
export class VideoController implements VideoControllerApi {
  show = $state(false);
  hasContent = $state(false);
  mode = $state<VideoMode>('video');
  player = $state<Video | undefined>(undefined);

  /**
   * Used in connection with the timeout delay to allow for the next page to load possible video content before hiding it and setting `hasContent` to `false`, which triggers layout changes as well. Toggled by the host's `beforeNavigate`/`afterNavigate` hooks; NOT part of the public `VideoController` interface.
   */
  shouldClearContent = false;

  /**
   * The route-id prefix inside which the loaded video is kept through navigations, set by a successful `load` and cleared by one without it or by a navigation out of it. Read by the host's navigation hooks through `videoNavigationAction`; written only here and by the host's `beforeNavigate`.
   */
  retainWithin: string | undefined = undefined;

  load = async (
    content: StoredVideoField | null | undefined,
    {
      autoshow = true,
      retainWithin,
      ...optionalProps
    }: { autoshow?: boolean; retainWithin?: string } & OptionalVideoProps = {}
  ): Promise<boolean> => {
    const player = this.player;
    if (!player) return false;
    const resolved = resolveVideoContent(content, {
      locale: getLocale(),
      defaultLocale: getDefaultLocale(),
      locales: getProjectLocales()
    });
    if (!resolved.success) {
      console.warn('Invalid video content:', resolved.error);
      reportCaughtError(new Error(`Invalid video content: ${resolved.error}`));
      return false;
    }
    const result = await player.load({ ...resolved.video, ...optionalProps });
    if (!result) return false;
    this.shouldClearContent = false;
    this.retainWithin = retainWithin;
    this.hasContent = true;
    if (autoshow) this.show = true;
    if (retainWithin && hasOverlay({ params: page.params })) player.togglePlay('pause');
    return true;
  };
}

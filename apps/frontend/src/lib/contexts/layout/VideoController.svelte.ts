import { resolveVideoContent } from '@openvaa/app-shared';
import { reportClientError } from '#lib/clientErrors/reporter.ts';
import { getDefaultLocale } from '#lib/i18n/index.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import type { StoredVideoField } from '@openvaa/app-shared';
import type { OptionalVideoProps, Video, VideoMode } from '#lib/components/video/index.ts';
import type { VideoController as VideoControllerApi } from './layoutContext.type';

/**
 * The video player controller as a Svelte 5 CLASS. It is a standalone class rather than a const-ref embedded inside `initLayoutContext()`.
 *
 * The reactive core is the four PUBLIC `$state` FIELDS — `show` / `hasContent` / `mode` / `player` (a reassigned/assigned `$state` field read as `instance.show` tracks via the field accessor, so no private-field-plus-getter indirection is needed to keep the read+write API byte-identical to the old ref).
 *
 * `load` is an ARROW-FUNCTION FIELD so it survives `const { load } = video` detach (it captures `this`). It takes the stored `custom_data.video` value and resolves it with `resolveVideoContent` for the current locale and the project default locale: the locale's video, texts and caption file, with the caption file's own language. It returns `false` when there is no `player` ref, and when the stored value is refused, which it logs and reports with `reportClientError` without touching the player. Otherwise it awaits `player.load` with the resolved content and the optional props; on a truthy result it clears `shouldClearContent`, sets `hasContent = true`, and (default `autoshow:true`) sets `show = true`.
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

  load = async (
    content: StoredVideoField | null | undefined,
    { autoshow = true, ...optionalProps }: { autoshow?: boolean } & OptionalVideoProps = {}
  ): Promise<boolean> => {
    const player = this.player;
    if (!player) return false;
    const resolved = resolveVideoContent(content, { locale: getLocale(), defaultLocale: getDefaultLocale() });
    if (!resolved.success) {
      console.warn('Invalid video content:', resolved.error);
      reportClientError(new Error(`Invalid video content: ${resolved.error}`));
      return false;
    }
    const result = await player.load({ ...resolved.video, ...optionalProps });
    if (!result) return false;
    this.shouldClearContent = false;
    this.hasContent = true;
    if (autoshow) this.show = true;
    return true;
  };
}

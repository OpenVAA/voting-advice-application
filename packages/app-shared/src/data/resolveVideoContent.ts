import { pickLocalizedKey } from '@openvaa/core';
import { StoredVideoFieldSchema } from './schemas/storedVideo.schema';
import { formatIssuePath } from '../utils/formatIssuePath';
import type { PickLocalizedOptions } from '@openvaa/core';
import type { StoredVideoContent } from './schemas/storedVideo.schema';

/**
 * The caption file chosen for a locale, with the language of the file itself, which may differ from the UI's.
 */
export type ResolvedVideoCaptions = {
  /** The URL of the caption file. */
  src: string;
  /** The locale key the file was stored under. */
  lang: string;
};

/**
 * A stored video resolved for one locale: the locale-dependent fields hold the text or file chosen for it, the others are as stored.
 */
export type ResolvedVideoContent = Omit<StoredVideoContent, 'title' | 'captions' | 'description' | 'transcript'> & {
  title: string;
  /** The locale key `title` was picked from. Absent when the stored value does not tell its language. */
  titleLang?: string;
  captions?: ResolvedVideoCaptions;
  description?: string;
  /** The locale key `description` was picked from. Absent when the stored value does not tell its language. */
  descriptionLang?: string;
  transcript?: string;
  /** The locale key `transcript` was picked from. Absent when the stored value does not tell its language. */
  transcriptLang?: string;
};

/**
 * Resolve a stored video field for one locale.
 *
 * The value is parsed with {@link StoredVideoFieldSchema} first; a refused value yields `{ success: false, error }` naming the issue paths, and the function never throws.
 *
 * Every per-locale choice — the whole video of a per-locale map, the title, description and transcript, and the caption file — is made with `pickLocalizedKey` from `@openvaa/core` and follows the same order: the locale itself, its language subtag (`fi-FI` matches `fi`), the project default locale, then the first entry in key order. Empty strings are skipped, and so is, in every tier, a key that is neither one of `locales` nor of the same language family as one of them: a per-locale map with no video in those locales yields `{ success: false, error }`, a title without one is empty, and captions, a description or a transcript without one are absent. The chosen caption file's `lang` is the key it was stored under; a plain caption URL is read as the file of the per-locale video's key, or of the default locale for a single video. `titleLang`, `descriptionLang` and `transcriptLang` are the key the text was stored under, or, for a plain string of a per-locale video, the key of that video.
 *
 * @param stored - The stored value, untrusted.
 * @param options.locale - The current locale.
 * @param options.defaultLocale - The project's default locale.
 * @param options.locales - The locales the project offers.
 */
export function resolveVideoContent(
  stored: unknown,
  options: Required<PickLocalizedOptions>
): { success: true; video: ResolvedVideoContent } | { success: false; error: string } {
  const parsed = StoredVideoFieldSchema.safeParse(stored);
  if (!parsed.success) {
    const error = parsed.error.issues.map((issue) => `${formatIssuePath(issue)}: ${issue.message}`).join('; ');
    return { success: false, error };
  }
  const field = parsed.data;
  let content: StoredVideoContent;
  let videoLang: string | undefined;
  if ('sources' in field) {
    content = field as StoredVideoContent;
  } else {
    const map = field as Record<string, StoredVideoContent>;
    videoLang = pickLocalizedKey(map, options);
    if (videoLang === undefined)
      return { success: false, error: `no video in the project's locales, only in ${Object.keys(map).join(', ')}` };
    content = map[videoLang];
  }
  const { title, captions, description, transcript, ...media } = content;
  const { text: titleText, lang: titleLang = videoLang } = localizeText(title, options);
  const video: ResolvedVideoContent = { ...media, title: titleText };
  if (titleLang !== undefined) video.titleLang = titleLang;
  if (typeof captions === 'string') {
    video.captions = { src: captions, lang: videoLang ?? options.defaultLocale };
  } else if (captions !== undefined) {
    const key = pickLocalizedKey(captions, options);
    if (key !== undefined) video.captions = { src: captions[key], lang: key };
  }
  if (description !== undefined) {
    const { text, lang = videoLang } = localizeText(description, options);
    if (text) video.description = text;
    if (text && lang !== undefined) video.descriptionLang = lang;
  }
  if (transcript !== undefined) {
    const { text, lang = videoLang } = localizeText(transcript, options);
    if (text) video.transcript = text;
    if (text && lang !== undefined) video.transcriptLang = lang;
  }
  return { success: true, video };
}

/**
 * The text for the locale with the key it was picked from; a plain string has none.
 */
function localizeText(
  text: string | Record<string, string>,
  options: Required<PickLocalizedOptions>
): { text: string; lang?: string } {
  if (typeof text === 'string') return { text };
  const key = pickLocalizedKey(text, options);
  return key === undefined ? { text: '' } : { text: text[key], lang: key };
}

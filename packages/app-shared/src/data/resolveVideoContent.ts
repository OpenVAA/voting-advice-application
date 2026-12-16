import { StoredVideoFieldSchema } from './schemas/storedVideo.schema';
import type { VideoAlignment } from '../settings/videoSettings';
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
 * A stored video resolved for one locale.
 */
export type ResolvedVideoContent = {
  title: string;
  sources: Array<string>;
  poster: string;
  captions?: ResolvedVideoCaptions;
  noSpeech?: true;
  description?: string;
  transcript?: string;
  waitingSources?: Array<string>;
  aspectRatio?: number;
  alignment?: VideoAlignment;
};

/**
 * Resolve a stored `custom_data.video` value for one locale.
 *
 * The value is parsed with {@link StoredVideoFieldSchema} first; a refused value yields `{ success: false, error }` naming the issue paths, and the function never throws.
 *
 * Every per-locale choice — the whole video of a per-locale map, the title, description and transcript, and the caption file — follows the same order: the locale itself, its language subtag (`fi-FI` matches `fi`), the project default locale, then the first entry in key order. Empty strings are skipped. The chosen caption file's `lang` is the key it was stored under; a legacy caption string is read as the default locale's file.
 *
 * @param stored - The stored value, untrusted.
 * @param options.locale - The current locale.
 * @param options.defaultLocale - The project's default locale.
 */
export function resolveVideoContent(
  stored: unknown,
  { locale, defaultLocale }: { locale: string; defaultLocale: string }
): { success: true; video: ResolvedVideoContent } | { success: false; error: string } {
  const parsed = StoredVideoFieldSchema.safeParse(stored);
  if (!parsed.success) {
    const error = parsed.error.issues
      .map((issue) => `${issue.path.map(String).join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
    return { success: false, error };
  }
  const field = parsed.data;
  let content: StoredVideoContent;
  if ('sources' in field) {
    content = field as StoredVideoContent;
  } else {
    const map = field as Record<string, StoredVideoContent>;
    content = map[pickLocale(Object.keys(map), locale, defaultLocale)!];
  }
  const video: ResolvedVideoContent = {
    title: localizeText(content.title, locale, defaultLocale),
    sources: content.sources,
    poster: content.poster
  };
  if (content.captions !== undefined) {
    if (typeof content.captions === 'string') {
      video.captions = { src: content.captions, lang: defaultLocale };
    } else {
      const captions = content.captions;
      const key = pickLocale(nonEmptyKeys(captions), locale, defaultLocale);
      if (key !== undefined) video.captions = { src: captions[key], lang: key };
    }
  }
  if (content.noSpeech) video.noSpeech = true;
  if (content.description !== undefined) video.description = localizeText(content.description, locale, defaultLocale);
  if (content.transcript !== undefined) video.transcript = localizeText(content.transcript, locale, defaultLocale);
  if (content.waitingSources !== undefined) video.waitingSources = content.waitingSources;
  if (content.aspectRatio !== undefined) video.aspectRatio = content.aspectRatio;
  if (content.alignment !== undefined) video.alignment = content.alignment;
  return { success: true, video };
}

function localizeText(text: string | Record<string, string>, locale: string, defaultLocale: string): string {
  if (typeof text === 'string') return text;
  const key = pickLocale(nonEmptyKeys(text), locale, defaultLocale);
  return key === undefined ? '' : text[key];
}

function nonEmptyKeys(map: Record<string, string>): Array<string> {
  return Object.keys(map).filter((key) => map[key] !== '');
}

/**
 * Pick the key for `locale`: the exact key, a key with the same language subtag, the same two for `defaultLocale`, then the first key.
 */
function pickLocale(keys: Array<string>, locale: string, defaultLocale: string): string | undefined {
  for (const wanted of [locale, defaultLocale]) {
    if (keys.includes(wanted)) return wanted;
    const language = languageOf(wanted);
    const match = keys.find((key) => languageOf(key) === language);
    if (match !== undefined) return match;
  }
  return keys[0];
}

function languageOf(locale: string): string {
  return locale.split('-')[0].toLowerCase();
}

import type { ContentPage, FontFallbackFace, FontStyle, ResolvedTheme, StoredVideoField } from '@openvaa/app-shared';
import type { Image } from '@openvaa/data';
import type { TranslationKey } from '#types/index.ts';

/**
 * The application customization provided by `DataProvider`.
 */
export type AppCustomization = {
  /**
   * The name of the VAA publisher.
   */
  publisherName?: string;
  /**
   * The logo of the VAA publisher.
   */
  publisherLogo?: Image;
  /**
   * The frontpage poster image for the Voter App.
   */
  poster?: Image;
  /**
   * The frontpage poster image for the Contestant App.
   */
  contestantPoster?: Image;
  /**
   * Any translation overrides.
   */
  translationOverrides?: Record<TranslationKey, string>;
  /**
   * The locale of each translation override that is written in another one than the customization is read in, by key.
   */
  translationOverrideLocales?: Record<string, string>;
  /**
   * An `Array` of FAQs for the Contestant App.
   */
  contestantAppFAQ?: Array<{ question: string; answer: string }>;
  /**
   * The project's palette in both schemes, derived on read from the stored theme. Absent when none is stored or the stored one failed its schema or contrast check, in which case the build-time theme applies.
   */
  theme?: ResolvedTheme;
  /**
   * The project's font, its storage paths resolved to URLs. Absent when none is stored or the stored one failed its schema.
   */
  font?: ResolvedFont;
  /**
   * The project's favicon, with an optional dark-scheme variant.
   */
  favicon?: Image;
  /**
   * The Admin App's sign-in page poster.
   */
  adminPoster?: Image;
  /**
   * The image link previews of the Voter App show.
   */
  shareImage?: Image;
  /**
   * The partner logos of the Voter App front page, in their order, resolved for the current locale.
   */
  partnerLogos?: Array<PartnerLogo>;
  /**
   * The hero of each content page (About, Info, Privacy, intro, results), resolved for the current locale. A page without a hero is left out.
   */
  pages?: Partial<Record<ContentPage, { hero?: ResolvedPageHero }>>;
};

/**
 * The hero of a content page, resolved for the current locale: the page's emoji, an image, a video or none.
 *
 * An image carries its public URLs and its alt in the current locale. A video stays in its stored form, because the layout's video player resolves it per locale when it loads it.
 */
export type ResolvedPageHero =
  { type: 'emoji' } | { type: 'image'; image: Image } | { type: 'video'; video: StoredVideoField } | { type: 'none' };

/**
 * One partner logo of the Voter App front page, resolved for the current locale.
 */
export type PartnerLogo = {
  /** The stable identifier of the stored entry. */
  id: string;
  /** The public URL of the light image: the locale's replacement when there is one. */
  url: string;
  /** The public URL of the dark-scheme variant. */
  urlDark?: string;
  /** The alt text in the current locale; empty when none is stored. */
  alt: string;
  /** The `http:` or `https:` page the logo links to. */
  href?: string;
};

/**
 * One face of an uploaded project font, as the page head declares it.
 */
export interface ResolvedFontFace {
  /** The public URL of the woff2 file. */
  url: string;
  /** The static weight, or the range of a variable face. */
  weight: number | { min: number; max: number };
  /** Whether the face is italic. */
  italic: boolean;
}

/**
 * A project font ready for the page head: either uploaded faces with the URL to preload and a size-matched local fallback face, or a third-party stylesheet to link.
 */
export type ResolvedFont =
  | {
      source: 'upload';
      /** The family name the faces are declared under. */
      family: string;
      /** Whether the font is a sans or a serif. */
      style: FontStyle;
      /** The faces to declare. */
      faces: Array<ResolvedFontFace>;
      /** The URL of the normal-style regular face, preloaded. */
      preloadUrl: string;
      /** The local fallback face sized to the font's metrics. */
      fallback: FontFallbackFace;
    }
  | {
      source: 'stylesheet';
      /** The family name the stylesheet declares. */
      family: string;
      /** Whether the font is a sans or a serif. */
      style: FontStyle;
      /** The `https:` URL of the stylesheet. */
      stylesheetUrl: string;
    };

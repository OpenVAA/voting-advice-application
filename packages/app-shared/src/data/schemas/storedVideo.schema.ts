import { z } from 'zod';
import { VIDEO_ALIGNMENTS } from '../../settings/videoSettings';
import { isPlainObject } from '../utils/isPlainObject';

/**
 * A media or caption URL a stored video may point to: root-relative (`/…`, but not the protocol-relative `//…` or `/\…`) or absolute `http(s)://`. Every other scheme, `javascript:` and `data:` included, is refused.
 */
const VideoUrlSchema = z
  .string()
  .regex(/^(\/(?![/\\])|https?:\/\/)/, { message: 'Expected a root-relative or http(s) URL' });

/**
 * A text stored either as a plain string or as a map of locale keys to strings. At least one string must be non-empty.
 */
const VideoTextSchema = z
  .union([z.string(), z.record(z.string().min(1), z.string())])
  .refine((value) => (typeof value === 'string' ? value !== '' : Object.values(value).some((text) => text !== '')), {
    message: 'Expected at least one non-empty text'
  });

/**
 * The caption files of a video: a legacy single URL, read as the file of the per-locale video's key, or of the project's default locale for a single video, or a map of locale keys to URLs with at least one non-empty entry. An empty entry stands for a locale without a file.
 */
const VideoCaptionsSchema = z
  .union([VideoUrlSchema, z.record(z.string().min(1), z.union([z.literal(''), VideoUrlSchema]))])
  .refine((value) => typeof value === 'string' || Object.values(value).some((src) => src !== ''), {
    message: 'Expected at least one caption file'
  });

/**
 * The stored shape of one video in a stored video field.
 *
 * Every level is `z.strictObject`, because strictness does not descend: an unknown key anywhere is refused rather than silently stripped.
 *
 * A video needs caption files unless it is flagged `noSpeech: true`: it has no speech or meaningful audio. Such a video must carry a non-empty `description`, its text alternative, and must not carry captions.
 */
export const StoredVideoContentSchema = z
  .strictObject({
    /** The video's title, plain or per locale. */
    title: VideoTextSchema,
    /** The video files in order of preference. */
    sources: z.array(VideoUrlSchema).min(1),
    /** The poster image shown before playback. */
    poster: VideoUrlSchema,
    /** The caption files. Required unless `noSpeech` is set. */
    captions: VideoCaptionsSchema.optional(),
    /** Marks a video with no speech or meaningful audio, which then needs no captions but a `description`. */
    noSpeech: z.literal(true).optional(),
    /** The text alternative of a `noSpeech` video, plain or per locale. */
    description: VideoTextSchema.optional(),
    /** The transcript, plain or per locale. */
    transcript: VideoTextSchema.optional(),
    /** The looping clip shown while the voter has not started the video. */
    waitingSources: z.array(VideoUrlSchema).optional(),
    /** The width-to-height ratio of the video. */
    aspectRatio: z.number().positive().finite().optional(),
    /** The part of the video kept visible when it is cropped. */
    alignment: z.enum(VIDEO_ALIGNMENTS).optional()
  })
  .superRefine((video, ctx) => {
    if (video.noSpeech) {
      if (video.captions !== undefined)
        ctx.addIssue({ code: 'custom', path: ['captions'], message: 'A noSpeech video must not have captions' });
      if (video.description === undefined)
        ctx.addIssue({ code: 'custom', path: ['description'], message: 'A noSpeech video needs a description' });
    } else if (video.captions === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['captions'],
        message: 'A video needs caption files unless it is flagged noSpeech'
      });
    }
  });

/**
 * The stored shape of one video.
 */
export type StoredVideoContent = z.infer<typeof StoredVideoContentSchema>;

/**
 * A whole video per locale: a map of locale keys to {@link StoredVideoContentSchema} with at least one entry.
 */
export const StoredVideoLocaleMapSchema = z
  .record(z.string().min(1), StoredVideoContentSchema)
  .refine((value) => Object.keys(value).length > 0, { message: 'Expected at least one locale' })
  .meta({ minProperties: 1 });

/**
 * The shape of a stored video field.
 */
export type StoredVideoField = StoredVideoContent | z.infer<typeof StoredVideoLocaleMapSchema>;

/**
 * The shape of a stored video field: either one video ({@link StoredVideoContentSchema}) or a whole video per locale ({@link StoredVideoLocaleMapSchema}). Questions, question categories and content pages store it.
 *
 * An object with a `sources` key is the single form, anything else the per-locale map. Dispatching on that key, rather than trying both forms, keeps the issue paths of a refused value to the form it was meant as.
 */
export const StoredVideoFieldSchema: z.ZodType<StoredVideoField, unknown> = z
  .unknown()
  .transform((value, ctx): StoredVideoField => {
    const schema = isPlainObject(value) && 'sources' in value ? StoredVideoContentSchema : StoredVideoLocaleMapSchema;
    const result = schema.safeParse(value);
    if (result.success) return result.data;
    ctx.issues.push(...(result.error.issues as typeof ctx.issues));
    return z.NEVER;
  });

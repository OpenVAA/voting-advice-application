/** The image types an Admin App upload accepts, for both the server's check and the file input's `accept`. */
export const ACCEPTED_IMAGE_TYPES: ReadonlyArray<string> = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif'
];

/** The largest image an Admin App upload accepts, in bytes. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/**
 * Whether a form value is a non-empty image file of an accepted type and size.
 * @param value - The posted form value.
 */
export function isAcceptedImage(value: FormDataEntryValue | null): value is File {
  return (
    value instanceof File &&
    ACCEPTED_IMAGE_TYPES.includes(value.type) &&
    value.size > 0 &&
    value.size <= MAX_IMAGE_BYTES
  );
}

/** The name of the input that removes the stored image of a file input. */
export function removalName(name: string): string {
  return `${name}${REMOVAL_SUFFIX}`;
}

export const REMOVAL_SUFFIX = '.remove';

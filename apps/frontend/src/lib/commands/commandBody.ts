/**
 * How a Command's payload is sent: as JSON, or, when it holds files, as a form whose `payload` is that JSON with each file named by a placeholder.
 */

/** The form field that holds the JSON of a payload with files. */
const PAYLOAD_FIELD = 'payload';

/** The one key of a file's placeholder. */
const FILE_KEY = '$file';

/**
 * The request body of a payload.
 * @param payload - The payload.
 * @returns A JSON text, or a form when the payload holds a file.
 */
export function encodeCommandBody(payload: unknown): string | FormData {
  const files: Array<Blob> = [];
  const text = JSON.stringify(payload, (_key, value: unknown) => {
    if (!(value instanceof Blob)) return value;
    files.push(value);
    return { [FILE_KEY]: files.length - 1 };
  });
  if (files.length === 0) return text;
  const form = new FormData();
  form.set(PAYLOAD_FIELD, text);
  files.forEach((file, index) => form.set(String(index), file));
  return form;
}

/**
 * Read a payload from a request.
 * @param request - The request {@link encodeCommandBody} made the body of.
 * @returns The payload, or `undefined` when the body is of another type or cannot be read. A placeholder without its file is `null`.
 * @throws SvelteKit's 413 when the body is over the server's limit, so that the request is answered with it.
 */
export async function decodeCommandBody(request: Request): Promise<unknown> {
  const type = request.headers.get('content-type')?.split(';')[0].trim();
  try {
    if (type === 'application/json') return await request.json();
    if (type !== 'multipart/form-data') return undefined;
    const form = await request.formData();
    return JSON.parse(String(form.get(PAYLOAD_FIELD)), (_key, value: unknown) => {
      const index = fileIndexOf(value);
      if (index === undefined) return value;
      const file = form.get(String(index));
      return file instanceof File ? file : null;
    });
  } catch (err) {
    if ((err as { status?: unknown } | null)?.status === 413) throw err;
    return undefined;
  }
}

/** The number a file's placeholder holds. */
function fileIndexOf(value: unknown): number | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const { [FILE_KEY]: index, ...rest } = value as Record<string, unknown>;
  return typeof index === 'number' && Object.keys(rest).length === 0 ? index : undefined;
}

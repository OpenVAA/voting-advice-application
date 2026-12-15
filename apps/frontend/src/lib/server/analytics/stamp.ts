/**
 * The stamp of a usage event: which project the request was served for and on which host it was served.
 *
 * Both values are the server's own. The project is the request's, chosen by the project-resolution handle, and the host is that of the server's own origin; neither is taken from anything a browser sends, no request header is read for them, and no environment is read.
 */
import { normaliseProjectId } from '#lib/utils/projectId.ts';

/** The project and the host a usage event is stamped with. */
export type EventStamp = {
  /** The id of the request's project, trimmed and lower-cased; empty when the request has none. */
  project: string;
  /** The host of the origin the server serves the request on, with its port when that is not the scheme's default. */
  host: string;
};

/**
 * The stamp for the events of one request.
 *
 * @param projectId - The request's project, `locals.projectId`; `undefined` when the request has none.
 * @param origin - The server's own origin for the request, e.g. `https://vaa.example.org`.
 * @returns The project and the host.
 */
export function requestStamp(projectId: string | undefined, origin: string): EventStamp {
  return { project: normaliseProjectId(projectId ?? ''), host: new URL(origin).host };
}

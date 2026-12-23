/**
 * The stamp of a usage event: which project the request was served for and on which host it was served.
 *
 * Both values are the server's own. The project is the request's, chosen by the project-resolution handle, and the host is that of the request's origin as the server determines it. In `host` mode that origin comes from the host header the deployment's proxy sets, which a browser cannot choose; no other request header is read and no environment is read.
 */
import { normaliseProjectId } from '#lib/utils/projectId.ts';

/** The project and the host a usage event is stamped with. */
export type EventStamp = {
  /** The id of the request's project, trimmed and lower-cased. */
  project: string;
  /** The host of the origin the server serves the request on, with its port when that is not the scheme's default. */
  host: string;
};

/**
 * The stamp for the events of one request.
 *
 * @param projectId - The request's project, `locals.projectId`; `undefined` when the request has none.
 * @param origin - The server's own origin for the request, e.g. `https://vaa.example.org`.
 * @returns The project and the host, or `undefined` for a request with no project, whose events are never kept.
 */
export function requestStamp(projectId: string | undefined, origin: string): EventStamp | undefined {
  if (projectId === undefined) return undefined;
  return { project: normaliseProjectId(projectId), host: new URL(origin).host };
}

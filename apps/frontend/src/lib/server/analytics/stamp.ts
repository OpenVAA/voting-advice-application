/**
 * The stamp of a usage event: which project the server serves and on which host it served the request.
 *
 * Both values are the server's own. Neither is taken from anything a browser sends, and no request header is read for them.
 */
import { constants } from '#lib/utils/constants.ts';
import { normaliseProjectId } from '#lib/utils/projectId.ts';

/** The project and the host a usage event is stamped with. */
export type EventStamp = {
  /** The id of the project the server serves, trimmed and lower-cased; empty when none is configured. */
  project: string;
  /** The host of the origin the server serves the request on, with its port when that is not the scheme's default. */
  host: string;
};

/**
 * The stamp for the events of one request. The configured project is read on each call, so the result is that of the request it is called for and is not kept between requests.
 *
 * @param origin - The server's own origin for the request, e.g. `https://vaa.example.org`.
 * @returns The project and the host.
 */
export function requestStamp(origin: string): EventStamp {
  return { project: normaliseProjectId(constants.PUBLIC_PROJECT_ID), host: new URL(origin).host };
}

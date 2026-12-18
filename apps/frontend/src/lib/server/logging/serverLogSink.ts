/**
 * The frontend server's logger sink: each record becomes one JSON line, and a record written while a request with a project is being served names that project in `attributes.project`, so a log store can group the server's lines by project.
 */
import { getRequestEvent } from '$app/server';
import type { LogRecord } from '@openvaa/app-shared';

/**
 * A logger sink that writes one JSON line per record, with `attributes.project` set to the project of the request being served, when there is one. A record that already names a project keeps it.
 *
 * @param deps.write - Writes one line, given with its trailing newline, and the record's level (the process's error stream for warn and above, its output stream otherwise).
 * @param deps.projectOf - The project of the request in scope, or undefined outside a request or for a request with none. A throw is read as undefined.
 * @returns The sink.
 */
export function createServerLogSink(deps: {
  write: (line: string, level: number) => void;
  projectOf: () => string | undefined;
}): (record: LogRecord) => void {
  const { write, projectOf } = deps;
  return (record) => {
    const project = safeProject(projectOf);
    const named =
      project === undefined || record.attributes?.project !== undefined
        ? record
        : { ...record, attributes: { ...record.attributes, project } };
    write(`${JSON.stringify(named)}\n`, record.level);
  };
}

/**
 * The project of the request in scope: `getRequestEvent().locals.projectId`.
 *
 * @returns The project, or undefined when no request is in scope (`getRequestEvent` throws) or the request has none.
 */
export function requestProject(): string | undefined {
  try {
    const projectId = getRequestEvent().locals.projectId;
    return typeof projectId === 'string' ? projectId : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Read the project, answering undefined when the reader throws.
 *
 * @param projectOf - The reader.
 */
function safeProject(projectOf: () => string | undefined): string | undefined {
  try {
    return projectOf();
  } catch {
    return undefined;
  }
}

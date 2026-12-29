import type { DataWriter } from '#lib/api/base/dataWriter.type.ts';

/** What a Contestant App Command works with. It reads and writes through its `writer`, and is given no request and no database client. */
export type ContestantAppCommandContext = {
  /** The user's own writer on the request's project: every call through it is made as the user, so the database decides it. */
  writer: DataWriter;
};

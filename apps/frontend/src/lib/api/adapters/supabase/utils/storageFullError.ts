/**
 * The error an upload throws when the files of the project's account already take the room the account may use. The file was not stored.
 */
export class StorageFullError extends Error {
  override name = 'StorageFullError';

  constructor() {
    super('The account of this project has no room for the file');
  }
}

/**
 * The error an upload throws when the files of the project's account already take the room the account may use. The file was not stored. A page that meets it tells the user that there is no room for the file, rather than to try again.
 */
export class StorageFullError extends Error {
  override name = 'StorageFullError';

  constructor() {
    super('The account of this project has no room for the file');
  }
}

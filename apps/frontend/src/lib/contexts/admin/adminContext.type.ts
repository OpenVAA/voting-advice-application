import type { BasicUserData } from '#lib/api/base/dataWriter.type.ts';
import type { EntryFlow, EntryLinkRefusal, EntryLinkRequest } from '#lib/auth/entryFlow/index.ts';
import type { AdminCommands } from '#lib/commands/admin/adminCommands.type.ts';
import type { AppContext } from '../app';
import type { AuthContext } from '../auth';
import type { JobStates } from './jobStates.type';

export type AdminContext = AppContext &
  AuthContext & {
    /**
     * User data for the admin user.
     */
    userData: BasicUserData | undefined;
    /**
     * Logout the user and go to the Admin App's login page. It rejects when the sign-out failed, in which case the session may still be alive, and goes nowhere: the failure is held in `logoutFailed`.
     * @param options - `reason`: why the session ends, which the login page receives as its `errorMessage`, such as `loggedOutAutomatically` at the end of a logout count.
     * @returns A Promise resolving when the navigation to the login page is complete.
     */
    logout: (options?: { reason?: 'loggedOutAutomatically' }) => Promise<void>;
    /**
     * Whether the last sign-out failed, which is what the Admin App's layout shows a message for. A reactive accessor: read it as `ctx.logoutFailed`, never destructure.
     */
    readonly logoutFailed: boolean;
    /**
     * Forget the failed sign-out, as the message's Close does and as the layout does once the session has gone.
     */
    clearLogoutFailure: () => void;
    /**
     * What the forgot-password and "email sent" pages keep between them: the one link request the "email sent" page can repeat. A reactive accessor replaced whole on every write: read it as `ctx.entryFlow`, never destructure.
     */
    readonly entryFlow: EntryFlow | undefined;
    /**
     * Ask for a mailed link. A request from the forgot-password page with an address asks for a recovery link made for the Admin App, in the context's locale; any other request asks nothing. It resolves alike for a request that succeeded, failed or never answered, once it has settled or its bound has passed, and then holds the request: nothing of an answer about the address is passed on. A refusal over the per-caller limit, which the function makes before it reads the address, resolves to the wait instead, and the request is not held.
     */
    sendEntryLink: (request: EntryLinkRequest) => Promise<EntryLinkRefusal | undefined>;
    /**
     * Repeat exactly the held request, if there is one. It resolves as `sendEntryLink` does; a refusal over the per-caller limit keeps the held request as it was.
     */
    resendEntryLink: () => Promise<EntryLinkRefusal | undefined>;
    /**
     * Let the entry flow go.
     */
    clearEntryFlow: () => void;
    /**
     * Everything an admin can do to the project, by name: every change a page makes goes through one of these. Each takes its payload and answers a `CommandResult`, never rejecting. The project is that of the page shown, read at the call.
     */
    commands: AdminCommands;
    /**
     * Stores and utilities for handling admin jobs.
     */
    jobs: JobStates;
  };

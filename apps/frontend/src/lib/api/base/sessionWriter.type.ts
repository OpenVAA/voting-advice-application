/**
 * The `SessionWriter` interface defines the calls that start, renew and end the session of one request on the server, and the calls to the backend that only this server may make. A page's load may hold one over the tab's client only to call `isSignedOut`.
 *
 * It names no backend. Each sign-in is made on the client the writer was built over, so the session's cookies are written to that request's response and to no other.
 *
 * The methods that act on a session answer their failure and do not throw it, apart from a rejection of the underlying request.
 */
export interface SessionWriter {
  /**
   * Sign in with an address and a password.
   * @param credentials.visitor - Given by a server, so that the backend counts the attempt against the visitor's network address and not against the server's.
   */
  signInWithPassword: (credentials: {
    email: string;
    password: string;
    visitor?: VisitorSignIn;
    /** The visitor's token of the bot check, when the deployment has the check on. */
    botCheckToken?: string;
  }) => Promise<SessionResult>;
  /** Spend the token of a mailed link or of an identity provider's sign-in. A verified token of an address change starts a session only once the change is confirmed, which `signedIn` tells. */
  signInWithToken: (options: { token: string; type: SignInTokenType }) => Promise<TokenSignInResult>;
  /** Reissue the session, so that its access token lists the grants the user holds now. */
  refreshSession: () => Promise<SessionResult>;
  /** End the session of this browser. The user's sessions on other devices are kept. */
  signOut: () => Promise<SessionResult>;
  /**
   * Tell whether no session is left. Asked after a failure, to decide between the login page and the error page: a redirect to the login page is safe only when no session is left, because the gate sends a live session straight back from it.
   * @returns `true` when the client answers no session and no error, and `false` when it holds a session, answers an error or cannot be read.
   */
  isSignedOut: () => Promise<boolean>;
  /**
   * Ask the backend to register the holder of a verified identity, or to find the account the identity already has.
   * @returns The backend's answer, a refusal included.
   * @throws When the request itself fails.
   */
  resolveIdentity: (options: ServerCall & { idToken: string } & IdentityIntent) => Promise<IdentityAnswer>;
  /**
   * Count one visit to a project.
   * @param options.timeoutMs - How long the call may take.
   * @returns `false` when the project has had all the visits it may have.
   * @throws When the visit could not be counted.
   */
  countVisit: (options: ServerCall & { timeoutMs: number }) => Promise<boolean>;
}

/** What a sign-in token was issued for: a sign-in, a password recovery or the confirmation of a new address. */
export type SignInTokenType = 'magiclink' | 'recovery' | 'email_change';

/** What a call on the session came to: `error` is `null` when it worked. */
export type SessionResult = { error: SessionError | null };

/** What spending a sign-in token came to. */
export type TokenSignInResult = {
  /** Whether a session was started. */
  signedIn: boolean;
  /** `addressTaken` tells that the new address of an address change now belongs to another account. */
  error: (SessionError & { addressTaken: boolean }) | null;
};

/** Why a call on the session failed. */
export type SessionError = {
  /** The kind of failure, safe to log. */
  name: string;
  message: string;
  /** The HTTP status the backend answered, if it answered. */
  status?: number;
  /** Set when the bot check stopped a sign-in: it refused the visitor's token, or its provider could not be asked. */
  reason?: 'botCheckFailed' | 'botCheckUnavailable';
};

/** What a server adds to a sign-in it makes for a visitor. */
export type VisitorSignIn = {
  /** What the sign-in function accepts in its credential header: a value derived from the server's secret. */
  serverCredential: string;
  /** The network address the visitor's request came from, when the server knows it. */
  address: string | undefined;
};

/** What every call that only this server may make carries. */
export type ServerCall = {
  /** What the called function accepts in its credential header: the server's secret, or a value derived from it. */
  serverCredential: string;
  projectId: string;
};

/** What is asked for an identity: a registration of an entity type, or a sign-in of the existing account, which creates nothing. */
export type IdentityIntent = { intent?: 'register'; entityType: string } | { intent: 'sign_in'; entityType?: never };

/** The backend's answer for an identity. The values are as received and are for the caller to check. */
export type IdentityAnswer = {
  result?: unknown;
  /** The sign-in token of a successful answer. */
  token?: unknown;
  /** The HTTP status as a log names it. */
  status: number | '2xx' | 'unreachable';
};

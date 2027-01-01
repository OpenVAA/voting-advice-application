/**
 * The programs a user allows to act for them: a program's request to be allowed, the user's answer to it, and the programs allowed so far. Every method acts for the signed-in user and on no project of the writer's own.
 *
 * What a program can reach is held where the data is: one let in reaches nothing until the projects the user chose are stored.
 */
export interface ProgramAdminWriter {
  /**
   * Read a program's request.
   * @param authorizationId - The request's id, from the address bar.
   */
  getProgramRequest(authorizationId: string): Promise<ProgramRequest>;
  /**
   * The projects a program may be let into: for the user, those whose content they may read; for a program, the chosen ones whose content its user may still read, and those it reads nothing of because `programs_on` is false or `must_allow_again` true.
   * @returns The projects by name, or `undefined` when they could not be read.
   */
  listProgramProjects(): Promise<Array<ProgramProject> | undefined>;
  /**
   * Let a program act for the user in the chosen projects. When its request cannot be answered, the program is given nothing.
   * @param authorizationId - The id of the program's request.
   * @param access - The ids of the chosen projects, and whether the program may change their content.
   * @returns What came of it; `redirectUrl` takes the answer to the program.
   */
  allowProgram(
    authorizationId: string,
    access: { projectIds: ReadonlyArray<string>; canChange: boolean }
  ): Promise<ProgramAnswer>;
  /**
   * Refuse a program's request.
   * @param authorizationId - The request's id.
   * @returns What came of it; `redirectUrl` takes the answer to the program.
   */
  denyProgram(authorizationId: string): Promise<ProgramAnswer>;
  /**
   * The programs the user allows to act for them, each with what it may do.
   * @returns The programs, or `undefined` when they could not be read.
   */
  listAllowedPrograms(): Promise<Array<AllowedProgram> | undefined>;
  /**
   * Stop allowing a program. Its access ends with its next request.
   * @param programId - The program.
   * @returns Whether it was removed.
   */
  removeProgram(programId: string): Promise<boolean>;
  /**
   * Count a call of the program this writer acts for.
   * @returns Whether the call may be made: false when the program has made as many in a minute as the deployment lets it, `undefined` when the user lets the program reach nothing.
   * @throws When the call could not be counted.
   */
  countProgramCall(): Promise<boolean | undefined>;
}

/**
 * What a program's request comes to.
 * - `request`: the user is to answer it. `returnsTo` says where the answer is sent: the host of a web address, or the scheme of any other, whose host names no site.
 * - `answered`: the user allowed the program earlier, and `redirectUrl` leads back to it.
 * - `gone`: there is no such request, or it is too old.
 * - `failed`: the request could not be read.
 */
export type ProgramRequest =
  | { type: 'request'; authorizationId: string; program: ConnectedProgram; returnsTo: string }
  | { type: 'answered'; redirectUrl: string }
  | { type: 'gone' }
  | { type: 'failed' };

/** A program that a user allows or is asked to allow. */
export type ConnectedProgram = {
  id: string;
  /** The name the program registered with; whoever made it chose it. */
  name: string;
};

/** A project a program may be let into. */
export type ProgramProject = {
  id: string;
  name: string;
  /** Whether the project has connected programs switched on: a program reaches nothing in one that has not. */
  programs_on: boolean;
  /** False for a program whose user lets it only read. */
  can_change: boolean;
  /** True for a program that reaches nothing until its user, who must give a second factor, allows it again. */
  must_allow_again: boolean;
};

/** What the user's answer to a program's request comes to: `answered` once it has been taken, and `failed` when it could not be. */
export type ProgramAnswer = Exclude<ProgramRequest, { type: 'request' }>;

/** A program allowed so far. `access` is `null` for one with no stored choice, which reaches nothing. */
export type AllowedProgram = ConnectedProgram & { access: ProgramAccess | null };

/** What the user lets a program do: in which projects, and whether it may change content there or only read it. It reaches nothing in a project whose `programs_on` is false, and nothing at all while `mustAllowAgain` is true: the user must give a second factor and allowed it without one. */
export type ProgramAccess = {
  projects: Array<Pick<ProgramProject, 'id' | 'name' | 'programs_on'>>;
  canChange: boolean;
  mustAllowAgain: boolean;
};

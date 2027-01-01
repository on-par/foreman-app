/** Ends a job. The message is the problem, in words for the user. */
export class JobProblem extends Error {
  constructor(
    problem: string,
    /** For the log, which never gets the message. */
    readonly code: string,
  ) {
    super(problem);
    this.name = "JobProblem";
  }
}

/** A command was stopped: the user cancelled the job, or the app is closing. */
export class Stopped extends Error {
  readonly code = "STOPPED";
}

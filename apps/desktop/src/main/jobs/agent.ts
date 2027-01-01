import { rm } from "node:fs/promises";
import type {
  AgentEvent,
  HarnessAdapter,
  Log,
  ProcessPort,
  Profile,
  StopSignal,
} from "@foreman-app/core";
import { errorCode } from "../../shared/log";
import { JobProblem, Stopped } from "../workspace/problem";
import { createScrub } from "./scrub";

/** An agent that hangs must not block the other jobs for ever. */
const TIMEOUT_MS = 3 * 60 * 60_000;
const MAX_SUMMARY = 400;

const signInProblem = (name: string) =>
  new JobProblem(
    `${name} is not signed in. Open it in Terminal and sign in, then start the job again.`,
    "HARNESS_SIGNED_OUT",
  );

/** The start of what an agent said, on one line. */
export const shorten = (text: string) => {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > MAX_SUMMARY ? `${line.slice(0, MAX_SUMMARY)}…` : line;
};

/** Turns the agent's own last words into what the user can do about it. */
function agentProblem(name: string, summary = ""): JobProblem {
  if (
    /not logged in|failed to authenticate|\/login\b|invalid api key|authentication_error|OAuth token/i.test(
      summary,
    )
  )
    return signInProblem(name);
  const said = shorten(summary);
  if (
    /\b(usage|session|weekly|rate|spending) limit|hit your .*limit/i.test(said)
  )
    return new JobProblem(
      `${name} reached its usage limit. It said: ${said} Start the job again after that.`,
      "HARNESS_LIMIT",
    );
  return new JobProblem(
    `${name} stopped with an error${said ? `: ${said}` : "."}`,
    "HARNESS_ERROR",
  );
}

/** Rejects unless the harness can work with the profile's login. */
export async function checkHarness(
  harness: HarnessAdapter,
  profile: Profile,
): Promise<void> {
  const found = await harness.detect(profile.harnessLogins[harness.id] ?? null);
  if (!found.installed)
    throw new JobProblem(
      `${harness.name} is not installed on this Mac. Install it, then start the job again.`,
      "HARNESS_NOT_INSTALLED",
    );
  if (found.signedIn === false) throw signInProblem(harness.name);
}

/** Lets the harness work in `cwd` until it is done. Answers with its last words. */
export async function runAgent({
  process,
  log,
  harness,
  profile,
  prompt,
  cwd,
  signal,
  onEvent,
}: {
  process: ProcessPort;
  log: Log;
  harness: HarnessAdapter;
  profile: Profile;
  prompt: string;
  cwd: string;
  signal: StopSignal;
  /** Gets every event without its secrets. */
  onEvent: (event: AgentEvent) => void;
}): Promise<string> {
  const { name } = harness;
  const command = harness.command({
    prompt,
    cwd,
    login: profile.harnessLogins[harness.id] ?? null,
    permissionMode: "edit",
  });
  const { tempDir, ...spec } = command;
  const scrub = createScrub(command.env);
  let done: Extract<AgentEvent, { t: "done" }> | undefined;
  const result = await process.run(spec, {
    signal,
    timeoutMs: TIMEOUT_MS,
    onLine: (line, stream) => {
      // Nobody could catch an error from here, and the app would end.
      try {
        const events: AgentEvent[] =
          stream === "stdout" ? harness.parse(line) : [{ t: "raw", line }];
        for (const event of events.map(scrub)) {
          if (event.t === "done") done = event;
          onEvent(event);
        }
      } catch (error) {
        log("warn", "job.event", errorCode(error));
      }
    },
  });
  if (tempDir)
    await rm(tempDir, { recursive: true, force: true }).catch(
      (error: unknown) => log("warn", "job.tempDir", errorCode(error)),
    );
  switch (result.status) {
    case "cancelled":
      throw new Stopped();
    case "timedOut":
      throw new JobProblem(
        `${name} worked for 3 hours without finishing, so it was stopped.`,
        "HARNESS_TIMED_OUT",
      );
    case "notInstalled":
    case "failed":
      throw new JobProblem(
        `${name} could not start.`,
        result.status === "failed" ? result.code : "HARNESS_NOT_INSTALLED",
      );
    case "exited":
  }
  if (!done) {
    log("warn", "job.agent", `EXIT_${result.exitCode}`);
    throw new JobProblem(
      `${name} ended without a result. Update ${name}, then start the job again.`,
      "HARNESS_NO_RESULT",
    );
  }
  if (done.status !== "ok") throw agentProblem(name, done.summary);
  return done.summary ?? "";
}

import type {
  CloudOutcome,
  CloudQueue,
  CloudRepo,
  CloudRun,
  RepoRef,
} from "@foreman-app/core";
import { ipcContract } from "../../shared/ipc";
import { ownFailure } from "./mcp";

// The service documents its tools, and not the exact fields of their answers.
// So these accept the usual spellings of each field, and the contract with the
// renderer checks the outcome. Anything else is a failure, never a guess.

type Fields = Record<string, unknown>;

const fieldsOf = (value: unknown): Fields =>
  typeof value === "object" && value !== null ? (value as Fields) : {};

/** The first of these fields that has a value. */
function pick(value: unknown, ...names: string[]): unknown {
  const fields = fieldsOf(value);
  const name = names.find((each) => (fields[each] ?? null) !== null);
  return name && fields[name];
}

const asList = (value: unknown): unknown[] | null =>
  Array.isArray(value) ? (value as unknown[]) : null;

/** The list in an answer: the answer itself, or under one of these names. */
function listIn(answer: unknown, ...names: string[]): unknown[] | null {
  const inner = pick(answer, ...names);
  return asList(answer) ?? asList(inner) ?? asList(pick(inner, ...names));
}

function toRepo(value: unknown): unknown {
  if (typeof value === "string") {
    const [owner, name, ...others] = value.split("/");
    return owner && name && others.length === 0 ? { owner, name } : null;
  }
  const owner = pick(value, "owner");
  const name = pick(value, "name", "repo");
  if (owner && typeof name === "string" && !name.includes("/"))
    return { owner: pick(owner, "login") ?? owner, name };
  const full = pick(
    value,
    ...["fullName", "full_name", "nameWithOwner", "repository", "repo", "name"],
  );
  return full ? toRepo(full) : null;
}

const issueNumber = (value: unknown): unknown => {
  const issue = pick(value, "issueNumber", "issue_number", "issue");
  return pick(issue, "number") ?? issue ?? null;
};
const title = (value: unknown): unknown =>
  pick(value, "title", "issueTitle", "issue_title") ??
  pick(pick(value, "issue"), "title") ??
  "";

const states: Record<string, CloudRun["state"]> = {
  queued: "queued",
  pending: "queued",
  waiting: "queued",
  starting: "running",
  running: "running",
  in_progress: "running",
  stopping: "running",
  blocked: "blocked",
  needs_input: "blocked",
  succeeded: "succeeded",
  success: "succeeded",
  completed: "succeeded",
  done: "succeeded",
  failed: "failed",
  failure: "failed",
  error: "failed",
  timed_out: "failed",
  cancelled: "cancelled",
  canceled: "cancelled",
  stopped: "cancelled",
  dismissed: "cancelled",
  interrupted: "interrupted",
};
function toState(value: unknown): unknown {
  const name = pick(value, "state", "status");
  if (typeof name !== "string") return null;
  const key = name.toLowerCase().replace(/[ -]/g, "_");
  return Object.hasOwn(states, key) ? states[key] : null;
}

function toTime(value: unknown): string | null {
  const given = pick(value, "startedAt", "started_at");
  if (typeof given !== "string" && typeof given !== "number") return null;
  const time = new Date(given);
  return Number.isNaN(time.getTime()) ? null : time.toISOString();
}

/** Only a pull request on GitHub, because the user can click it. */
function toPullRequestUrl(run: unknown): string | null {
  const pr = pick(
    run,
    ...["pullRequestUrl", "pull_request_url", "prUrl", "pr_url"],
    ...["pullRequest", "pull_request", "pr"],
  );
  const given = pick(pr, "htmlUrl", "html_url", "url") ?? pr;
  const url = typeof given === "string" ? URL.parse(given) : null;
  return url?.origin === "https://github.com" &&
    url.username === "" &&
    url.password === "" &&
    /^\/[\w.-]+\/[\w.-]+\/pull\/\d+$/.test(url.pathname)
    ? url.origin + url.pathname
    : null;
}

function toId(value: unknown): unknown {
  const id = pick(value, "id", "runId", "run_id");
  return typeof id === "number" ? String(id) : id;
}

export function readRepositories(answer: unknown): CloudOutcome<CloudRepo[]> {
  const list = listIn(answer, "repositories", "repos", "items");
  const parsed = ipcContract["cloud:repositories"].result.safeParse({
    ok: list !== null,
    value: list?.map(toRepo),
  });
  return parsed.data ?? ownFailure("UNEXPECTED_ANSWER");
}

export function readQueue(
  answer: unknown,
  repo: RepoRef,
): CloudOutcome<CloudQueue> {
  const list = listIn(answer, "queue", "items", "entries", "issues");
  const parsed = ipcContract["cloud:queue"].result.safeParse({
    ok: list !== null,
    value: {
      repo,
      items: list?.map((item) => ({
        issueNumber:
          typeof item === "number"
            ? item
            : (issueNumber(item) ?? pick(item, "number")),
        title: title(item),
      })),
    },
  });
  return parsed.data ?? ownFailure("UNEXPECTED_ANSWER");
}

/** `repo` is for an answer about one repository, which may leave it out. */
export function readRuns(
  answer: unknown,
  repo?: RepoRef,
): CloudOutcome<CloudRun[]> {
  const list = listIn(answer, "runs", "items");
  const parsed = ipcContract["cloud:runs"].result.safeParse({
    ok: list !== null,
    value: list?.map((run) => ({
      id: toId(run),
      repo: toRepo(pick(run, "repo", "repository") ?? run) ?? repo,
      issueNumber: issueNumber(run),
      title: title(run),
      state: toState(run),
      startedAt: toTime(run),
      pullRequestUrl: toPullRequestUrl(run),
    })),
  });
  return parsed.data ?? ownFailure("UNEXPECTED_ANSWER");
}

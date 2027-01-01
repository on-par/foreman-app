import type { ActionRequest, IssueRef } from "@foreman-app/core";
import { rerunArgs } from "../ci/args";
import type { GhCommand } from "../gh/runner";

/** The actions on GitHub. Each names the profile that performs it. */
export type GitHubActionRequest = Extract<ActionRequest, { profileId: string }>;

const at = ({ repo, number }: IssueRef) => [
  String(number),
  "--repo",
  `${repo.owner}/${repo.name}`,
];

/** What `gh` runs for an action (`gh <command> --help`, 2.108.0). */
export function commandFor(
  request: GitHubActionRequest,
): Omit<GhCommand, "id"> {
  switch (request.action) {
    case "updateBranch":
      return { args: ["pr", "update-branch", ...at(request.pr)] };
    case "markReady":
      return { args: ["pr", "ready", ...at(request.pr)] };
    case "approve":
      return { args: ["pr", "review", ...at(request.pr), "--approve"] };
    case "requestReview":
      return {
        args: [
          ...["pr", "edit", ...at(request.pr)],
          ...["--add-reviewer", request.reviewers.join(",")],
        ],
      };
    // Squash only, and only the commit the user saw (ADR 0007). Never `--admin`,
    // `--auto` or `--delete-branch`.
    case "merge":
      return {
        args: [
          ...["pr", "merge", ...at(request.pr)],
          ...["--squash", "--match-head-commit", request.pr.headSha],
        ],
      };
    case "comment":
      return {
        args: ["issue", "comment", ...at(request.target), "--body-file", "-"],
        stdin: request.body,
      };
    case "close": {
      const kind = request.targetKind === "issue" ? "issue" : "pr";
      return { args: [kind, "close", ...at(request.target)] };
    }
    case "rerunChecks":
      return { args: rerunArgs(request.run) };
  }
}

/** Prints the JSON of the PR or issue that an action is about. */
export const viewArgs = (
  kind: "pr" | "issue",
  target: IssueRef,
  fields: readonly string[],
): string[] => [kind, "view", ...at(target), "--json", fields.join(",")];

import type { RepoRef } from "@foreman-app/core";
import { z } from "zod";

/** What the app wants to tell a tool. */
export interface ToolValues {
  repo?: RepoRef;
  issue?: number;
  runId?: string;
}

const types = z
  .union([z.string().transform((type) => [type]), z.array(z.string())])
  .optional()
  .catch(undefined);
const property = z.object({
  type: types,
  anyOf: z
    .array(z.object({ type: types }))
    .optional()
    .catch(undefined),
});

export const toolList = z.object({
  tools: z.array(
    z.object({
      name: z.string(),
      inputSchema: z.object({
        properties: z.record(z.string(), z.unknown()).default({}),
        required: z.array(z.string()).default([]),
      }),
    }),
  ),
});
export type InputSchema = z.infer<
  typeof toolList
>["tools"][number]["inputSchema"];

const plain = (name: string) => name.toLowerCase().replace(/[_-]/g, "");
const ownerNames = ["owner", "repoowner", "repositoryowner"];
const repoNames = ["repo", "repository", "reponame", "repositoryname"];
const fullNames = ["fullname", "repofullname", "repositoryfullname"];

/**
 * The arguments for a tool, in the names and types its own schema declares.
 * Null when the schema asks for more than the app knows, or has no place for
 * something the app has to say. Then the call must not be made.
 */
export function toolArguments(
  { properties, required }: InputSchema,
  { repo, issue, runId }: ToolValues,
): Record<string, unknown> | null {
  const names = Object.keys(properties);
  const hasOwner = names.some((name) => ownerNames.includes(plain(name)));
  const said = new Set<keyof ToolValues>();

  const valueOf = (name: string): string | number | undefined => {
    const parsed = property.safeParse(properties[name]).data;
    const allowed = [
      ...(parsed?.type ?? []),
      ...(parsed?.anyOf ?? []).flatMap(({ type }) => type ?? []),
    ];
    const isText = allowed.includes("string");
    const isNumber = allowed.includes("integer") || allowed.includes("number");
    const key = plain(name);

    if (repo && isText) {
      const isFull = fullNames.includes(key);
      if (ownerNames.includes(key)) return repo.owner;
      if (isFull || repoNames.includes(key) || (hasOwner && key === "name")) {
        said.add("repo");
        return hasOwner && !isFull ? repo.name : `${repo.owner}/${repo.name}`;
      }
    }
    if (issue !== undefined) {
      if (repo && isText && key === "issueurl") {
        said.add("repo").add("issue");
        return `https://github.com/${repo.owner}/${repo.name}/issues/${issue}`;
      }
      if (["issue", "issuenumber", "number"].includes(key) && isNumber) {
        said.add("issue");
        return issue;
      }
    }
    if (runId !== undefined && ["run", "runid", "id"].includes(key) && isText) {
      said.add("runId");
      return runId;
    }
    return undefined;
  };

  const found = Object.fromEntries(
    names.flatMap((name) => {
      const value = valueOf(name);
      return value === undefined ? [] : [[name, value]];
    }),
  );
  const isComplete =
    required.every((name) => name in found) &&
    (repo === undefined || said.has("repo")) &&
    (issue === undefined || said.has("issue")) &&
    (runId === undefined || said.has("runId"));
  return isComplete ? found : null;
}

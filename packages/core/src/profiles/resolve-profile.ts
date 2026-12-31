import type { RepoRef } from "../provider";
import type { ProfileId } from "./model";

/** Which profile a repo or an owner uses by default. */
export interface ProfileMappings {
  /** Keyed by `owner/name`. */
  repos: Readonly<Record<string, ProfileId>>;
  owners: Readonly<Record<string, ProfileId>>;
}

export type ResolvedProfile =
  | {
      kind: "profile";
      profileId: ProfileId;
      source: "repo" | "owner" | "active";
    }
  | { kind: "none" };

/** Hosts ignore case in names, so a mapping does too. */
function find(
  mapping: Readonly<Record<string, ProfileId>>,
  name: string,
): ProfileId | undefined {
  const wanted = name.toLowerCase();
  return Object.entries(mapping).find(
    ([key]) => key.toLowerCase() === wanted,
  )?.[1];
}

/** The repo's own mapping, then its owner's, then the active profile (ADR 0009). */
export function resolveProfile(
  { owner, name }: RepoRef,
  { repos, owners }: ProfileMappings,
  active: ProfileId | null,
): ResolvedProfile {
  const byRepo = find(repos, `${owner}/${name}`);
  if (byRepo) return { kind: "profile", profileId: byRepo, source: "repo" };
  const byOwner = find(owners, owner);
  if (byOwner) return { kind: "profile", profileId: byOwner, source: "owner" };
  return active
    ? { kind: "profile", profileId: active, source: "active" }
    : { kind: "none" };
}

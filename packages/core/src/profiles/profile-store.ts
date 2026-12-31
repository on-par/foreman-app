import type { Profile, ProfileId } from "./model";
import type { ProfileMappings } from "./resolve-profile";

/** Keeps profiles, the active one, and the repo defaults. No credentials. */
export interface ProfileStore {
  list(): Promise<Profile[]>;
  /** Adds the profile, or replaces the one with its id. */
  save(profile: Profile): Promise<void>;
  /** Also drops its mappings, and leaves no profile active if it was active. */
  remove(id: ProfileId): Promise<void>;
  activeId(): Promise<ProfileId | null>;
  setActive(id: ProfileId): Promise<void>;
  mappings(): Promise<ProfileMappings>;
  setMappings(mappings: ProfileMappings): Promise<void>;
}

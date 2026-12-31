import type { ProfileId, ProfileSummary } from "@foreman-app/core";
import type { ConnectPanelProps } from "@foreman-app/ui";

export interface ProfilesData {
  profiles: readonly ProfileSummary[];
  active: ProfileSummary | null;
  setActive: (id: ProfileId) => void;
  /** Opens the connect panel, to add an account or to sign in again. */
  startConnect: () => void;
  /** The connect panel, or null while there is nothing to ask. */
  connect: ConnectPanelProps | null;
}

const stub: ProfilesData = {
  profiles: [],
  active: null,
  setActive: () => {},
  startConnect: () => {},
  connect: { gh: null },
};

/** The user's profiles. Stub: there are none, so the app asks to connect. */
export const useProfiles = (): ProfilesData => stub;

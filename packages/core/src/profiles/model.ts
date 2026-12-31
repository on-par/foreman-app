import type { HarnessId, HarnessLogin } from "../harness";
import type { ProviderFailure, ProviderId } from "../provider";

export type ProfileId = string;

export interface HostAccount {
  provider: ProviderId;
  host: string;
  configDir: string;
  /** Known once the account has signed in. */
  login?: string;
}

/** A named set of logins (ADR 0009). It holds paths and names, never credentials. */
export interface Profile {
  id: ProfileId;
  name: string;
  hostAccount: HostAccount;
  /** A harness that is left out uses its CLI's own default login. */
  harnessLogins: Partial<Record<HarnessId, HarnessLogin>>;
  defaultHarness?: HarnessId;
}

/** What a screen needs to know about a profile. It has no config paths. */
export interface ProfileSummary {
  id: ProfileId;
  name: string;
  login: string | null;
  status: "connected" | "expired" | "signedOut" | "unknown";
  active: boolean;
}

/** The one-time code the user types at `url` to sign in. */
export interface DeviceCode {
  profileId: ProfileId;
  userCode: string;
  url: string;
}

export type ConnectFailure = ProviderFailure | { code: "cancelled" };

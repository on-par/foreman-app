import { type FuseConfig, FuseV1Options, FuseVersion } from "@electron/fuses";

/**
 * Hardened Electron Fuses. Whichever packager ADR 0002 later selects passes
 * this to `flipFuses` at package time; development builds are not changed.
 */
export const fuses: FuseConfig = {
  version: FuseVersion.V1,
  [FuseV1Options.RunAsNode]: false,
  [FuseV1Options.EnableCookieEncryption]: true,
  [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
  [FuseV1Options.EnableNodeCliInspectArguments]: false,
  [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
  [FuseV1Options.OnlyLoadAppFromAsar]: true,
};

import type { Configuration } from "electron-builder";
import { version as electronVersion } from "electron/package.json";
import { fuses } from "./fuses.config";

/** Packages the app for Apple Silicon Macs without any certificate (ADR 0018). */
export default {
  appId: "io.github.on-par.foreman",
  // electron-builder does not find the version that npm hoisted to the root.
  electronVersion,
  files: ["out/**", "package.json"],
  // Vite bundled every dependency, so there is no node_modules to collect.
  beforeBuild: () => Promise.resolve(false),
  // Changing the fuses breaks the signature, so the whole app is signed again,
  // ad hoc. Nothing may change the app after this.
  afterPack: async (context) => {
    await context.packager.addElectronFuses(context, {
      ...fuses,
      resetAdHocDarwinSignature: true,
    });
  },
  mac: {
    category: "public.app-category.developer-tools",
    // Skips electron-builder's own signing. Its "-" picks any certificate in the
    // keychain that has a hyphen in its name before it falls back to ad hoc.
    identity: null,
    hardenedRuntime: false,
    notarize: false,
  },
} satisfies Configuration;

# 0018. macOS packaging with electron-builder

Status: Accepted

## Context
ADR 0002 left the packager to a later ADR. People need an app they can install on an Apple Silicon Mac now, before the project has a signing certificate. Apple Silicon does not run unsigned code, so the app needs at least an ad-hoc signature, which uses no certificate. Changing the Electron Fuses edits the binary and breaks any signature made before.
Checked on 2026-12-31 against the installed electron-builder 26.18.0 and @electron/fuses 2.1.3.

## Decision
- electron-builder 26, not Electron Forge 8. It packages the output of electron-vite as it is, and makes the `.dmg` without more plugins.
- `npm run package:mac` builds `Foreman.app` and a `.dmg` in `apps/desktop/dist`, for arm64 only. It never publishes. `npm run verify` does not package.
- Vite bundles every main and preload dependency. The package holds only `out/` and `package.json` in an asar, with no `node_modules`. A dependency with a native module would need a change here.
- The `afterPack` hook sets the fuses from `fuses.config.ts`, then @electron/fuses signs the whole app again, ad hoc. The fuses stay in one place.
- `mac.identity` is `null`, so electron-builder does no signing of its own. Its `"-"` option first looks for a certificate with a hyphen in its name in the keychain, and would sign with it. With `null` no certificate is ever used, whatever the machine has.
- `hardenedRuntime` and `notarize` are off. Hardened runtime rejects ad-hoc signed frameworks unless library validation is turned off, and is only needed to notarise.
- The bundle ID is `io.github.on-par.foreman`. Keep it, because macOS ties permissions to it.
- A certificate, notarisation and automatic updates come later (#40).

## Consequences
- Anyone can build an app that runs on their own Mac, with no account or secret.
- macOS blocks a downloaded copy until the user allows it once in System Settings. The README says how.
- The first start of each new build can take about half a minute, while macOS scans it.
- An ad-hoc signature changes with each build, so macOS can ask again for access to the app's Keychain item after an update.
- Playwright cannot drive the packaged app, because the fuses turn off the Node inspector. The e2e tests run on the unpackaged build, and the packaged app is checked by hand.

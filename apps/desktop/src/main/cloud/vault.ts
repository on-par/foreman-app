import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname } from "node:path";
import type { Log } from "@foreman-app/core";
import { errorCode } from "../../shared/log";

/** The part of Electron's `safeStorage` that the vault uses. */
export interface Encryption {
  isEncryptionAvailable: () => boolean;
  encryptString: (text: string) => Buffer;
  decryptString: (encrypted: Buffer) => string;
  /** Linux only. `basic_text` is not encryption (ADR 0013). */
  getSelectedStorageBackend?: () => string;
}

export type Vault = ReturnType<typeof createVault>;

/** Keeps one key, encrypted, in one file (ADR 0013, 0017). */
export function createVault(file: string, encryption: Encryption, log: Log) {
  /** So a Keychain that says no is not asked again every few minutes. */
  let isUnreadable = false;
  return {
    canStore: (): boolean => {
      const isSafe =
        encryption.isEncryptionAvailable() &&
        encryption.getSelectedStorageBackend?.() !== "basic_text";
      if (!isSafe) log("warn", "cloud.vault", "ENCRYPTION_UNAVAILABLE");
      return isSafe;
    },
    hasKey: (): boolean => !isUnreadable && existsSync(file),
    /** False when the key was not stored. */
    save(key: string): boolean {
      const next = `${file}.new`;
      try {
        mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
        writeFileSync(next, encryption.encryptString(key), { mode: 0o600 });
        // The mode above does nothing for a file that was already there.
        chmodSync(next, 0o600);
        renameSync(next, file);
      } catch (error) {
        log("warn", "cloud.vault.save", errorCode(error));
        return false;
      }
      isUnreadable = false;
      return true;
    },
    /** Null when there is none, or when it cannot be decrypted. */
    read(): string | null {
      if (isUnreadable || !existsSync(file)) return null;
      try {
        return encryption.decryptString(readFileSync(file));
      } catch (error) {
        log("warn", "cloud.vault.read", errorCode(error));
        isUnreadable = true;
        return null;
      }
    },
    clear(): void {
      rmSync(file, { force: true });
      isUnreadable = false;
    },
  };
}

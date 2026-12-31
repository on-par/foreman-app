import { DatabaseSync } from "node:sqlite";

/** How long to wait while another process writes. */
const BUSY_MS = 5_000;

/** All of `run`, or none of it. */
export function transaction<T>(db: DatabaseSync, run: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = run();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    // SQLite ends the transaction itself after some errors, such as a full disk.
    if (db.isTransaction) db.exec("ROLLBACK");
    throw error;
  }
}

const versionOf = (db: DatabaseSync) =>
  Number(db.prepare("PRAGMA user_version").get()?.user_version);

/** Runs the migrations this database has not had yet, in one transaction. */
export function migrate(db: DatabaseSync, migrations: readonly string[]): void {
  transaction(db, () => {
    const version = versionOf(db);
    if (version > migrations.length)
      throw Object.assign(new Error("Made by a newer version of the app"), {
        code: "DATABASE_TOO_NEW",
      });
    for (const sql of migrations.slice(version)) db.exec(sql);
    db.exec(`PRAGMA user_version = ${migrations.length}`);
  });
}

export function openDatabase(
  path: string,
  migrations: readonly string[],
): DatabaseSync {
  const db = new DatabaseSync(path, { timeout: BUSY_MS });
  try {
    db.exec("PRAGMA journal_mode = WAL");
    migrate(db, migrations);
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

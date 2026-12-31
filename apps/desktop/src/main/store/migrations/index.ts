import base from "./001_base.sql?raw";

/** In order. Released ones never change: the database counts how many it ran. */
export const migrations: readonly string[] = [base];

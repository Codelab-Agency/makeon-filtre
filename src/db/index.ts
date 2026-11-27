import { resolve } from "node:path";
import { mkdir } from "node:fs/promises";
import {
  drizzle as neonDrizzle,
  type NodePgDatabase,
} from "drizzle-orm/node-postgres";
import {
  drizzle as localDrizzle,
  type PgliteDatabase,
} from "drizzle-orm/pglite";
import * as schema from "./schema";

export type Database =
  NodePgDatabase<typeof schema> | PgliteDatabase<typeof schema>;
type Connection = { db: Database; close: () => Promise<void> };
const globals = globalThis as unknown as {
  databaseConnection?: Promise<Connection>;
};

export function isLocalDatabase() {
  return !process.env.DATABASE_URL;
}

async function connect(): Promise<Connection> {
  if (process.env.DATABASE_URL) {
    const { Pool } = await import("pg");
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 5,
      connectionTimeoutMillis: 10000,
      idleTimeoutMillis: 20000,
    });
    return { db: neonDrizzle(pool, { schema }), close: () => pool.end() };
  }
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
    throw new Error("DATABASE_URL este obligatoriu în mediul publicat.");
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const directory = resolve(process.env.LOCAL_DATABASE_PATH || ".dev/data");
  await mkdir(directory, { recursive: true });
  const client = new PGlite(directory);
  const db = localDrizzle(client, { schema });
  await migrate(db, { migrationsFolder: resolve("drizzle") });
  return { db, close: () => client.close() };
}

export async function getConnection() {
  globals.databaseConnection ??= connect().catch((error: unknown) => {
    globals.databaseConnection = undefined;
    throw error;
  });
  return globals.databaseConnection;
}

export async function getDb() {
  return (await getConnection()).db;
}

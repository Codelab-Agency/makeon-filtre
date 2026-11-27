import { config } from "dotenv";
import { resolve } from "node:path";

config({ path: ".env.local", quiet: true });

async function main() {
  if (process.env.DATABASE_URL) {
    if (!process.env.DATABASE_URL_UNPOOLED)
      throw new Error(
        "DATABASE_URL_UNPOOLED este obligatoriu pentru migrare Neon.",
      );
    const { Pool } = await import("pg");
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const { migrate } = await import("drizzle-orm/node-postgres/migrator");
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL_UNPOOLED,
      max: 1,
    });
    try {
      await migrate(drizzle(pool), { migrationsFolder: resolve("drizzle") });
    } finally {
      await pool.end();
    }
  } else {
    const { getConnection } = await import("../src/db");
    const connection = await getConnection();
    await connection.close();
  }
  console.log(
    "Migrările au fost aplicate. Datele existente nu au fost resetate.",
  );
}

main().catch(() => {
  console.error(
    "Migrarea a eșuat. Verifică mediul și conexiunea; credențialele nu sunt afișate.",
  );
  process.exitCode = 1;
});

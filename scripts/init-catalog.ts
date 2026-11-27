import { config } from "dotenv";
import { getConnection } from "../src/db";
import { filterTypes } from "../src/db/schema";
import { demoFilterTypes } from "../src/db/demo-filter-types";

config({ path: ".env.local", quiet: true });

async function main() {
  const connection = await getConnection();
  try {
    await connection.db
      .insert(filterTypes)
      .values(demoFilterTypes)
      .onConflictDoNothing();
    console.log(
      "Catalogul demonstrativ este pregătit. Tipurile existente nu au fost modificate.",
    );
  } finally {
    await connection.close();
  }
}

main().catch(() => {
  console.error(
    "Catalogul nu a putut fi inițializat. Verifică mediul și migrările.",
  );
  process.exitCode = 1;
});

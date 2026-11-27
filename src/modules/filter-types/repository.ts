import { asc, eq } from "drizzle-orm";
import type { Database } from "@/db";
import { filterTypes } from "@/db/schema";

export async function listFilterTypes(db: Database) {
  return db
    .select()
    .from(filterTypes)
    .orderBy(asc(filterTypes.createdAt), asc(filterTypes.name))
    .limit(200);
}

export async function getFilterType(db: Database, id: string) {
  const [type] = await db
    .select()
    .from(filterTypes)
    .where(eq(filterTypes.id, id))
    .limit(1);
  return type ?? null;
}

export type FilterType = typeof filterTypes.$inferSelect;

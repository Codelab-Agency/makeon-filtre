"use server";

import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { filterTypes } from "@/db/schema";
import { requireUser } from "@/lib/session";
import { filterTypeSchema, type FilterTypeState } from "./validation";

export async function saveFilterType(
  _state: FilterTypeState,
  form: FormData,
): Promise<FilterTypeState> {
  await requireUser();
  const parsed = filterTypeSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const id = String(form.get("id") ?? "");
  const version = Number(form.get("version"));
  if (id && (!z.uuid().safeParse(id).success || !Number.isInteger(version)))
    return { error: "Datele tipului nu sunt valide." };
  try {
    const db = await getDb();
    if (id) {
      const updated = await db
        .update(filterTypes)
        .set({
          ...parsed.data,
          version: sql`${filterTypes.version} + 1`,
          demo: false,
        })
        .where(
          sql`${filterTypes.id} = ${id} and ${filterTypes.version} = ${version}`,
        )
        .returning();
      if (!updated.length)
        return {
          error:
            "Tipul a fost modificat între timp. Reîncarcă pagina înainte de a salva.",
        };
    } else {
      await db.insert(filterTypes).values(parsed.data);
    }
  } catch (error) {
    const cause =
      error && typeof error === "object" && "cause" in error
        ? error.cause
        : error;
    return {
      error:
        cause &&
        typeof cause === "object" &&
        "code" in cause &&
        cause.code === "23505"
          ? "Există deja un tip cu această denumire."
          : "Tipul nu a putut fi salvat. Încearcă din nou.",
    };
  }
  revalidatePath("/tipuri-filtre");
  revalidatePath("/clienti/nou");
  redirect("/tipuri-filtre");
}

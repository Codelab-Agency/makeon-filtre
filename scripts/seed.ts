import { config } from "dotenv";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { getConnection } from "../src/db";
import {
  account,
  user,
  filterTypes,
  filters,
  locations,
  filterHistory,
} from "../src/db/schema";
import { createCustomer } from "../src/modules/customers/repository";
import {
  calculateExpiry,
  todayInBucharest,
} from "../src/modules/maintenance/dates";

import { demoFilterTypes } from "../src/db/demo-filter-types";

config({ path: ".env.local", quiet: true });

async function main() {
  if (
    process.env.DATABASE_URL ||
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL
  )
    throw new Error("Datele demo sunt permise numai în PostgreSQL local.");
  const connection = await getConnection();
  try {
    const db = connection.db;
    const email = "demo@example.test";
    let [demo] = await db
      .select()
      .from(user)
      .where(eq(user.email, email))
      .limit(1);
    if (!demo) {
      const password = await hashPassword("Demo-local-2026!");
      const id = randomUUID();
      await db.transaction(async (tx) => {
        [demo] = await tx
          .insert(user)
          .values({
            id,
            email,
            name: "Administrator demo",
            emailVerified: true,
          })
          .returning();
        await tx.insert(account).values({
          id: randomUUID(),
          userId: id,
          accountId: id,
          providerId: "credential",
          password,
        });
      });
    }
    await db.insert(filterTypes).values(demoFilterTypes).onConflictDoNothing();
    const catalog = await db.select().from(filterTypes);
    const typed = (index: number, installedOn: string, equipment: string) => ({
      filterTypeId: demoFilterTypes[index].id,
      filterTypeVersion: catalog.find(
        (type) => type.id === demoFilterTypes[index].id,
      )!.version,
      installedOn,
      equipment,
    });
    const today = todayInBucharest();
    const date = (offset: number) => {
      const value = new Date(`${today}T12:00:00Z`);
      value.setUTCDate(value.getUTCDate() + offset);
      return value.toISOString().slice(0, 10);
    };
    const samples = [
      {
        id: "00000000-0000-4000-8000-000000000001",
        name: "Client Exemplu Nord",
        type: "person" as const,
        address: "Strada Exemplului 10",
        city: "Brașov",
        filters: [
          typed(0, date(-70), "Sistem bucătărie"),
          typed(1, date(-20), "Sistem bucătărie"),
        ],
      },
      {
        id: "00000000-0000-4000-8000-000000000002",
        name: "Birou Demo Central",
        type: "company" as const,
        address: "Strada Demonstrativă 24",
        city: "București",
        filters: [
          typed(1, date(-118), "Dozator recepție"),
          typed(3, date(-90), "Dozator recepție"),
        ],
      },
      {
        id: "00000000-0000-4000-8000-000000000003",
        name: "Client Exemplu Sud",
        type: "person" as const,
        address: "Aleea Exemplului 7",
        city: "Sibiu",
        filters: [typed(0, date(-50), "Sistem principal")],
      },
      {
        id: "00000000-0000-4000-8000-000000000004",
        name: "Atelier Demo",
        type: "company" as const,
        address: "Strada de Test 3",
        city: "Cluj-Napoca",
        filters: [typed(2, date(-181), "Sistem atelier")],
      },
    ];
    for (const [index, sample] of samples.entries())
      await createCustomer(
        db,
        {
          submissionId: sample.id,
          name: sample.name,
          type: sample.type,
          address: sample.address,
          city: sample.city,
          filters: sample.filters,
          email: `client${index + 1}@example.test`,
          phone: `070000000${index + 1}`,
          notes: "Date fictive pentru dezvoltare. Nu contacta destinatarii.",
        },
        demo.id,
      );
    // Upgrade only the fixtures created by this script; never infer dates for real clients.
    for (const sample of samples) {
      const localFilters = await db
        .select({ filter: filters })
        .from(filters)
        .innerJoin(locations, eq(filters.locationId, locations.id))
        .where(eq(locations.customerId, sample.id));
      for (const [index, row] of localFilters.entries()) {
        if (row.filter.filterTypeId || !sample.filters[index]) continue;
        const selected = sample.filters[index];
        const type = catalog.find((type) => type.id === selected.filterTypeId)!;
        const expiresOn = calculateExpiry(
          selected.installedOn,
          type.validityMonths,
        );
        await db.transaction(async (tx) => {
          await tx
            .update(filters)
            .set({
              filterTypeId: type.id,
              name: type.name,
              installedOn: selected.installedOn,
              validityMonths: type.validityMonths,
              expiresOn,
            })
            .where(eq(filters.id, row.filter.id));
          await tx
            .update(filterHistory)
            .set({ expiresOn, source: "installation" })
            .where(
              and(
                eq(filterHistory.filterId, row.filter.id),
                eq(filterHistory.cycleId, row.filter.cycleId),
              ),
            );
        });
      }
    }
    console.log(
      "Datele demonstrative locale sunt pregătite. Cont: demo@example.test. Parola este documentată numai pentru mediul local.",
    );
  } finally {
    await connection.close();
  }
}

main().catch(() => {
  console.error(
    "Inițializarea demo a eșuat. Verifică mediul local și migrările.",
  );
  process.exitCode = 1;
});

import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as schema from "../src/db/schema";
import {
  createCustomer,
  getOverview,
  listCustomers,
  listFilters,
  getCustomer,
  recordFilterReplacement,
  updateAppliance,
} from "../src/modules/customers/repository";
import {
  getPreparedReminder,
  listNotifications,
  prepareReminders,
} from "../src/modules/notifications/service";
import type { LegacyCustomerInput } from "../src/modules/customers/validation";
import {
  addDays,
  calculateExpiry,
  todayInBucharest,
} from "../src/modules/maintenance/dates";

const client = new PGlite();
const db = drizzle(client, { schema });
const actor = randomUUID();
const typeId = randomUUID();
const input = (
  changes: Partial<LegacyCustomerInput> = {},
): LegacyCustomerInput => ({
  submissionId: randomUUID(),
  name: "Client Test",
  type: "person",
  phone: "0700000000",
  email: "client@example.test",
  address: "Strada Test 1",
  city: "Test",
  notes: null,
  filters: [
    {
      filterTypeId: typeId,
      filterTypeVersion: 1,
      installedOn: "2026-12-31",
      equipment: null,
    },
  ],
  ...changes,
});

beforeAll(async () => {
  await migrate(db, { migrationsFolder: resolve("drizzle") });
  await db
    .insert(schema.user)
    .values({ id: actor, name: "Test", email: "actor@example.test" });
});
beforeEach(async () => {
  await db.delete(schema.notifications);
  await db.delete(schema.filterHistory);
  await db.delete(schema.filters);
  await db.delete(schema.appliances);
  await db.delete(schema.locations);
  await db.delete(schema.customers);
  await db.delete(schema.filterTypes);
  await db
    .insert(schema.filterTypes)
    .values({ id: typeId, name: "Tip Test", validityMonths: 2 });
});
afterAll(async () => {
  await client.close();
});

describe("persistență PostgreSQL", () => {
  it("înregistrează un singur schimb, istoricul și anularea notificării vechi", async () => {
    const today = todayInBucharest();
    const { filters: _legacy, ...contact } = input();
    const installation = {
      filterTypeId: typeId,
      filterTypeVersion: 1,
      installedOn: addDays(today, -100),
    };
    const applianceInput = {
      name: "Purificator",
      installedOn: installation.installedOn,
      sanitationOn: null,
      filters: [
        installation,
        { ...installation, installedOn: addDays(today, -10) },
      ],
    };
    const customerId = await createCustomer(
      db,
      { ...contact, appliances: [applianceInput] },
      actor,
    );
    const before = (await getCustomer(db, customerId))!;
    const [target, other] = before.filters;
    const [appliance] = before.appliances;
    expect(await prepareReminders(db, today)).toMatchObject({ prepared: 1 });
    const [notice] = await listNotifications(db);
    expect(await getPreparedReminder(db, notice.id)).toMatchObject({
      customerId,
      equipment: applianceInput.name,
      installedOn: installation.installedOn,
      expiresOn: target.expiresOn,
      overdue: true,
    });
    await db
      .update(schema.filterTypes)
      .set({ validityMonths: 3, version: 2 })
      .where(eq(schema.filterTypes.id, typeId));

    const replacement = {
      filterId: target.id,
      cycleId: target.cycleId,
      changedOn: today,
    };
    expect(
      await recordFilterReplacement(
        db,
        { ...replacement, changedOn: addDays(today, 1) },
        actor,
      ),
    ).toEqual({ status: "date" });
    expect(
      await recordFilterReplacement(
        db,
        { ...replacement, changedOn: installation.installedOn },
        actor,
      ),
    ).toEqual({ status: "date" });
    const expiresOn = calculateExpiry(today, 3);
    expect(await recordFilterReplacement(db, replacement, actor)).toEqual({
      status: "saved",
      expiresOn,
    });
    expect(await recordFilterReplacement(db, replacement, actor)).toEqual({
      status: "stale",
    });
    expect(
      await updateAppliance(
        db,
        customerId,
        appliance.id,
        appliance.version,
        applianceInput,
        actor,
      ),
    ).toBe(false);

    const after = (await getCustomer(db, customerId))!;
    expect(
      after.filters.find((filter) => filter.id === target.id),
    ).toMatchObject({ installedOn: today, expiresOn, validityMonths: 3 });
    expect(after.filters.find((filter) => filter.id === other.id)).toEqual(
      other,
    );
    expect(
      await db
        .select()
        .from(schema.filterHistory)
        .where(eq(schema.filterHistory.filterId, target.id)),
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          source: "installation",
          expiresOn: target.expiresOn,
        }),
        expect.objectContaining({ source: "replacement", expiresOn }),
      ]),
    );
    expect(await db.select().from(schema.filterHistory)).toHaveLength(3);
    expect(await listNotifications(db)).toMatchObject([
      { status: "cancelled", expiresOn: target.expiresOn },
    ]);
    expect(await getPreparedReminder(db, notice.id)).toBeNull();
  });

  it("salvează aparate cu numere diferite de filtre și editează un singur termen", async () => {
    const selection = {
      filterTypeId: typeId,
      filterTypeVersion: 1,
      installedOn: "2026-12-31",
    };
    const plan = {
      name: "Aparat bucătărie",
      installedOn: "2026-11-20",
      sanitationOn: "2027-05-03",
      filters: Array.from({ length: 7 }, (_, index) => ({
        ...selection,
        installedOn: index === 1 ? "2026-12-20" : "2026-12-31",
      })),
    };
    const { filters: _legacy, ...contact } = input();
    const data = {
      ...contact,
      appliances: [
        plan,
        { ...plan, name: "Aparat birou", filters: [selection] },
      ],
    };
    const id = await createCustomer(db, data, actor);
    await createCustomer(db, data, actor);
    const customer = await getCustomer(db, id);
    expect(customer?.appliances).toHaveLength(2);
    expect(customer?.filters).toHaveLength(8);
    const appliance = customer!.appliances.find(
      (row) => row.name === plan.name,
    )!;
    expect(appliance.sanitationOn).toBe(plan.sanitationOn);
    const readSlots = async () =>
      (await listFilters(db, { customerId: id }))
        .filter((slot) => slot.applianceId === appliance.id)
        .sort((a, b) => a.position! - b.position!);
    const original = await readSlots();
    expect(original).toHaveLength(7);
    expect(original.slice(0, 2).map((slot) => slot.expiresOn)).toEqual([
      "2027-02-28",
      "2027-02-20",
    ]);
    await prepareReminders(db, "2027-02-23");
    const edited = {
      ...plan,
      filters: original.slice(0, -1).map((slot, index) => ({
        ...selection,
        id: slot.id,
        installedOn: index === 0 ? "2027-02-01" : slot.installedOn!,
      })),
    };
    expect(
      await updateAppliance(
        db,
        randomUUID(),
        appliance.id,
        appliance.version,
        edited,
        actor,
      ),
    ).toBe(false);
    expect(
      await updateAppliance(
        db,
        id,
        appliance.id,
        appliance.version,
        edited,
        actor,
      ),
    ).toBe(true);
    expect(
      await updateAppliance(
        db,
        id,
        appliance.id,
        appliance.version,
        edited,
        actor,
      ),
    ).toBe(false);
    const updated = await readSlots();
    expect(updated).toHaveLength(6);
    expect(updated.slice(0, 2).map((slot) => slot.expiresOn)).toEqual([
      "2027-04-01",
      "2027-02-20",
    ]);
    expect(updated[1].cycleId).toBe(original[1].cycleId);
    const cancelled = (await listNotifications(db)).filter(
      (row) => row.status === "cancelled",
    );
    expect(cancelled).toHaveLength(2);
    expect(cancelled.every((row) => row.expiresOn === "2027-02-28")).toBe(true);
  });

  it("salvează clientul, două filtre și termene calculate, apoi tolerează repetarea", async () => {
    const secondType = randomUUID();
    await db
      .insert(schema.filterTypes)
      .values({ id: secondType, name: "Alt tip", validityMonths: 6 });
    const data = input();
    data.filters.push({
      filterTypeId: secondType,
      filterTypeVersion: 1,
      installedOn: "2026-11-20",
      equipment: "Sistem test",
    });
    const id = await createCustomer(db, data, actor);
    await createCustomer(db, data, actor);
    const rows = await listFilters(db, { customerId: id });
    expect(rows.map((row) => row.expiresOn)).toEqual([
      "2027-02-28",
      "2027-05-20",
    ]);
    expect(await db.select().from(schema.customers)).toHaveLength(1);
    expect(await db.select().from(schema.filterHistory)).toHaveLength(2);
  });

  it("modificarea catalogului nu rescrie filtrele montate", async () => {
    await createCustomer(db, input(), actor);
    await db
      .update(schema.filterTypes)
      .set({ validityMonths: 9, version: 2 })
      .where(eq(schema.filterTypes.id, typeId));
    const rows = await listFilters(db);
    expect(rows[0].validityMonths).toBe(2);
    expect(rows[0].expiresOn).toBe("2027-02-28");
  });

  it("respinge catalogul schimbat după deschiderea formularului, fără client parțial", async () => {
    await db
      .update(schema.filterTypes)
      .set({ validityMonths: 3, version: 2 })
      .where(eq(schema.filterTypes.id, typeId));
    await expect(createCustomer(db, input(), actor)).rejects.toThrow(
      "FILTER_TYPE_CHANGED",
    );
    expect(await db.select().from(schema.customers)).toHaveLength(0);
  });

  it("respinge tipuri inexistente și revine complet după eroarea de audit", async () => {
    const data = input();
    data.filters[0].filterTypeId = randomUUID();
    await expect(createCustomer(db, data, actor)).rejects.toThrow(
      "FILTER_TYPE_UNAVAILABLE",
    );
    await expect(createCustomer(db, input(), randomUUID())).rejects.toThrow();
    expect(await db.select().from(schema.customers)).toHaveLength(0);
    expect(await db.select().from(schema.locations)).toHaveLength(0);
    expect(await db.select().from(schema.filters)).toHaveLength(0);
  });

  it("pregătește o singură notificare la rerulare și la două execuții", async () => {
    await createCustomer(db, input(), actor);
    await Promise.all([
      prepareReminders(db, "2027-02-23"),
      prepareReminders(db, "2027-02-23"),
    ]);
    await prepareReminders(db, "2027-02-23");
    expect(await db.select().from(schema.notifications)).toHaveLength(1);
    expect((await db.select().from(schema.notifications))[0].status).toBe(
      "prepared",
    );
  });

  it("anulează reminderul apropiat devenit vechi și pregătește unul de întârziere", async () => {
    await createCustomer(db, input(), actor);
    await prepareReminders(db, "2027-02-23");
    await prepareReminders(db, "2027-03-02");
    await prepareReminders(db, "2027-03-03");
    const rows = await db.select().from(schema.notifications);
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.kind === "expires_soon")?.status).toBe(
      "cancelled",
    );
    expect(rows.find((row) => row.kind === "overdue")?.status).toBe("prepared");
  });

  it("exclude clienții inactivi și lipsa emailului; caută și calculează totaluri pe server", async () => {
    const id = await createCustomer(db, input({ email: null }), actor);
    await prepareReminders(db, "2027-03-01");
    expect(await db.select().from(schema.notifications)).toHaveLength(0);
    expect(await listCustomers(db, "Client")).toHaveLength(1);
    expect(await listCustomers(db, "%")).toHaveLength(0);
    expect((await getOverview(db, "2027-02-23")).upcoming).toBe(1);
    await db
      .update(schema.customers)
      .set({ active: false })
      .where(eq(schema.customers.id, id));
    expect((await getOverview(db, "2027-02-23")).total).toBe(0);
  });

  it("schema respinge intervale și instalări parțiale", async () => {
    await expect(
      db
        .insert(schema.filterTypes)
        .values({ name: "Invalid", validityMonths: 0 }),
    ).rejects.toThrow();
    const id = await createCustomer(db, input(), actor);
    const [location] = await db
      .select()
      .from(schema.locations)
      .where(eq(schema.locations.customerId, id));
    await expect(
      db.insert(schema.filters).values({
        locationId: location.id,
        name: "Incomplet",
        filterTypeId: typeId,
        installedOn: "2026-01-01",
        expiresOn: "2026-03-01",
      }),
    ).rejects.toThrow();
  });

  it("migrările păstrează datele vechi fără a inventa data instalării", async () => {
    const legacy = new PGlite();
    try {
      const migrationFiles = readdirSync("drizzle")
        .filter((name) => name.endsWith(".sql"))
        .sort();
      await legacy.exec(
        readFileSync(resolve("drizzle", migrationFiles[0]), "utf8"),
      );
      const customerId = randomUUID(),
        locationId = randomUUID(),
        filterId = randomUUID();
      await legacy.query(
        "insert into customers(id,name,phone) values ($1,'Legacy Test','0700000000')",
        [customerId],
      );
      await legacy.query(
        "insert into locations(id,customer_id,address,city) values ($1,$2,'Test 1','Test')",
        [locationId, customerId],
      );
      await legacy.query(
        "insert into filters(id,location_id,name,expires_on) values ($1,$2,'Legacy','2027-04-05')",
        [filterId, locationId],
      );
      const flexibleMigration = migrationFiles.findIndex((file) =>
        file.startsWith("0004_"),
      );
      for (const file of migrationFiles.slice(1, flexibleMigration))
        await legacy.exec(readFileSync(resolve("drizzle", file), "utf8"));
      const applianceId = randomUUID();
      const legacySlotId = randomUUID();
      await legacy.query(
        "insert into appliances(id,location_id,name,installed_on,revision_1_on,sanitation_on) values ($1,$2,'Aparat vechi','2026-01-01','2027-05-01','2027-06-01')",
        [applianceId, locationId],
      );
      await legacy.query(
        "insert into filters(id,location_id,appliance_id,position,name,expires_on) values ($1,$2,$3,1,'Filtru vechi','2027-05-01')",
        [legacySlotId, locationId, applianceId],
      );
      for (const file of migrationFiles.slice(flexibleMigration))
        await legacy.exec(readFileSync(resolve("drizzle", file), "utf8"));
      const migrated = drizzle(legacy, { schema });
      const [row] = await migrated
        .select()
        .from(schema.filters)
        .where(eq(schema.filters.id, filterId));
      expect(row.expiresOn).toBe("2027-04-05");
      expect(row.installedOn).toBeNull();
      expect(row.filterTypeId).toBeNull();
      const appliance = await getCustomer(migrated, customerId);
      expect(appliance?.appliances[0].sanitationOn).toBe("2027-06-01");
      expect(
        appliance?.filters.find((filter) => filter.id === legacySlotId)
          ?.expiresOn,
      ).toBe("2027-05-01");
    } finally {
      await legacy.close();
    }
  });
});

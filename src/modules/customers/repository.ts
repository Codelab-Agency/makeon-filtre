import {
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  ilike,
  inArray,
  isNotNull,
  lt,
  lte,
  notExists,
  or,
  sql,
} from "drizzle-orm";
import type { Database } from "@/db";
import {
  appliances,
  customers,
  filterHistory,
  filters,
  filterTypes,
  locations,
  notifications,
} from "@/db/schema";
import {
  type ApplianceInput,
  type CreateCustomerInput,
  type LegacyCustomerInput,
} from "./validation";
import {
  addDays,
  calculateExpiry,
  todayInBucharest,
} from "@/modules/maintenance/dates";

export async function createCustomer(
  db: Database,
  input: CreateCustomerInput | LegacyCustomerInput,
  userId: string,
) {
  return db.transaction(async (tx) => {
    const [customer] = await tx
      .insert(customers)
      .values({
        id: input.submissionId,
        name: input.name,
        type: input.type,
        phone: input.phone,
        email: input.email,
        notes: input.notes,
      })
      .onConflictDoNothing({ target: customers.id })
      .returning();
    if (!customer) return input.submissionId;
    const [location] = await tx
      .insert(locations)
      .values({
        customerId: customer.id,
        address: input.address,
        city: input.city,
      })
      .returning();

    if ("appliances" in input) {
      const types = await loadFilterTypes(
        tx,
        input.appliances.flatMap((appliance) => appliance.filters),
      );
      for (const appliance of input.appliances)
        await insertAppliance(tx, location.id, appliance, types, userId);
      return customer.id;
    }

    const types = await loadFilterTypes(tx, input.filters);
    const rows = input.filters.map((filter) => ({
      ...resolveFilterType(filter, types),
      equipment: filter.equipment,
    }));
    const installed = await tx
      .insert(filters)
      .values(rows.map((filter) => ({ locationId: location.id, ...filter })))
      .returning();
    await recordFilterHistory(tx, installed, userId);
    return customer.id;
  });
}

async function insertAppliance(
  db: Pick<Database, "insert">,
  locationId: string,
  input: ApplianceInput,
  types: (typeof filterTypes.$inferSelect)[],
  userId: string,
  id?: string,
) {
  const { filters: selections, ...details } = input;
  const [appliance] = await db
    .insert(appliances)
    .values({ ...details, id, locationId })
    .onConflictDoNothing({ target: appliances.id })
    .returning();
  if (!appliance) return;
  const installed = await db
    .insert(filters)
    .values(
      selections.map((filter, index) => ({
        ...resolveFilterType(filter, types),
        applianceId: appliance.id,
        locationId,
        position: index + 1,
      })),
    )
    .returning();
  await recordFilterHistory(db, installed, userId);
}

export async function addAppliance(
  db: Database,
  customerId: string,
  applianceId: string,
  input: ApplianceInput,
  userId: string,
) {
  return db.transaction(async (tx) => {
    const [location] = await tx
      .select({ id: locations.id })
      .from(locations)
      .where(eq(locations.customerId, customerId))
      .orderBy(asc(locations.createdAt), asc(locations.id))
      .limit(1);
    if (!location) return false;
    const types = await loadFilterTypes(tx, input.filters);
    await insertAppliance(tx, location.id, input, types, userId, applianceId);
    return true;
  });
}

async function loadFilterTypes(
  db: Pick<Database, "select">,
  selections: { filterTypeId: string }[],
) {
  const ids = [
    ...new Set(selections.map((filter) => filter.filterTypeId).filter(Boolean)),
  ];
  if (!ids.length) return [];
  return db
    .select()
    .from(filterTypes)
    .where(inArray(filterTypes.id, ids))
    .for("share");
}

function resolveFilterType(
  filter: {
    filterTypeId: string;
    installedOn: string;
    filterTypeVersion?: number;
  },
  types: (typeof filterTypes.$inferSelect)[],
) {
  const type = types.find(
    (type) => type.id === filter.filterTypeId && type.active,
  );
  if (!type) throw new Error("FILTER_TYPE_UNAVAILABLE");
  if (type.version !== filter.filterTypeVersion)
    throw new Error("FILTER_TYPE_CHANGED");
  return {
    filterTypeId: type.id,
    name: type.name,
    validityMonths: type.validityMonths,
    installedOn: filter.installedOn,
    expiresOn: calculateExpiry(filter.installedOn, type.validityMonths),
  };
}

async function recordFilterHistory(
  db: Pick<Database, "insert">,
  rows: Pick<typeof filters.$inferSelect, "id" | "cycleId" | "expiresOn">[],
  userId: string,
  source = "installation",
) {
  const dated = rows.flatMap(({ id, cycleId, expiresOn }) =>
    expiresOn
      ? [
          {
            filterId: id,
            cycleId,
            expiresOn,
            source,
            createdBy: userId,
          },
        ]
      : [],
  );
  if (dated.length) await db.insert(filterHistory).values(dated);
}

async function cancelPreparedReminders(
  db: Pick<Database, "update">,
  slot: Pick<typeof filters.$inferSelect, "id" | "cycleId">,
) {
  await db
    .update(notifications)
    .set({ status: "cancelled" })
    .where(
      and(
        eq(notifications.filterId, slot.id),
        eq(notifications.cycleId, slot.cycleId),
        eq(notifications.status, "prepared"),
      ),
    );
}

async function replaceFilterCycle(
  db: Pick<Database, "update" | "insert">,
  slot: Pick<typeof filters.$inferSelect, "id" | "cycleId">,
  row: ReturnType<typeof resolveFilterType>,
  userId: string,
  source?: string,
) {
  const [updated] = await db
    .update(filters)
    .set({ ...row, cycleId: sql`gen_random_uuid()` })
    .where(eq(filters.id, slot.id))
    .returning();
  await cancelPreparedReminders(db, slot);
  await recordFilterHistory(db, [updated], userId, source);
  return row.expiresOn;
}

export async function recordFilterReplacement(
  db: Database,
  input: { filterId: string; cycleId: string; changedOn: string },
  userId: string,
) {
  if (input.changedOn > todayInBucharest()) return { status: "date" } as const;
  return db.transaction(async (tx) => {
    // The appliance editor acquires this lock before it locks filter rows.
    const [appliance] = await tx
      .select({ id: appliances.id })
      .from(appliances)
      .innerJoin(filters, eq(filters.applianceId, appliances.id))
      .where(eq(filters.id, input.filterId))
      .for("update", { of: appliances });
    const [slot] = await tx
      .select(getTableColumns(filters))
      .from(filters)
      .innerJoin(locations, eq(filters.locationId, locations.id))
      .innerJoin(customers, eq(locations.customerId, customers.id))
      .where(
        and(
          eq(filters.id, input.filterId),
          eq(filters.cycleId, input.cycleId),
          eq(filters.active, true),
          eq(customers.active, true),
        ),
      )
      .for("update", { of: filters });
    if (!slot) return { status: "stale" } as const;
    if (!slot.filterTypeId || !slot.installedOn)
      return { status: "type" } as const;
    if (input.changedOn <= slot.installedOn) return { status: "date" } as const;

    const [type] = await loadFilterTypes(tx, [
      { filterTypeId: slot.filterTypeId },
    ]);
    if (!type?.active) return { status: "type" } as const;
    const row = resolveFilterType(
      {
        filterTypeId: type.id,
        filterTypeVersion: type.version,
        installedOn: input.changedOn,
      },
      [type],
    );
    const expiresOn = await replaceFilterCycle(
      tx,
      slot,
      row,
      userId,
      "replacement",
    );
    if (appliance) {
      await tx
        .update(appliances)
        .set({ version: sql`${appliances.version} + 1` })
        .where(eq(appliances.id, appliance.id));
    }
    return { status: "saved", expiresOn } as const;
  });
}

export async function getAppliance(
  db: Database,
  customerId: string,
  applianceId: string,
) {
  const [appliance] = await db
    .select(getTableColumns(appliances))
    .from(appliances)
    .innerJoin(locations, eq(appliances.locationId, locations.id))
    .where(
      and(eq(appliances.id, applianceId), eq(locations.customerId, customerId)),
    )
    .limit(1);
  if (!appliance) return null;
  const slots = await db
    .select(getTableColumns(filters))
    .from(filters)
    .where(and(eq(filters.applianceId, appliance.id), eq(filters.active, true)))
    .orderBy(asc(filters.position));
  return { ...appliance, filters: slots };
}

export async function updateAppliance(
  db: Database,
  customerId: string,
  applianceId: string,
  version: number,
  input: ApplianceInput,
  userId: string,
) {
  return db.transaction(async (tx) => {
    const { filters: selections, ...details } = input;
    const [saved] = await tx
      .update(appliances)
      .set({ ...details, version: sql`${appliances.version} + 1` })
      .where(
        and(
          eq(appliances.id, applianceId),
          eq(appliances.version, version),
          inArray(
            appliances.locationId,
            tx
              .select({ id: locations.id })
              .from(locations)
              .where(eq(locations.customerId, customerId)),
          ),
        ),
      )
      .returning();
    if (!saved) return false;

    const slots = await tx
      .select()
      .from(filters)
      .where(eq(filters.applianceId, applianceId))
      .orderBy(asc(filters.position))
      .for("update");
    const types = await loadFilterTypes(tx, selections);
    const existing = new Map(
      slots.filter((slot) => slot.active).map((slot) => [slot.id, slot]),
    );
    let position = slots.at(-1)?.position ?? 0;
    for (const selection of selections) {
      const slot = selection.id ? existing.get(selection.id) : undefined;
      if (selection.id && !slot) throw new Error("FILTER_UNAVAILABLE");
      if (slot) {
        existing.delete(slot.id);
        if (!selection.filterTypeId && !slot.filterTypeId) continue;
        if (
          slot.filterTypeId === selection.filterTypeId &&
          slot.installedOn === selection.installedOn
        )
          continue;
      }
      const row = resolveFilterType(selection, types);
      if (!slot) {
        const [created] = await tx
          .insert(filters)
          .values({
            ...row,
            applianceId,
            locationId: saved.locationId,
            position: ++position,
          })
          .returning();
        await recordFilterHistory(tx, [created], userId);
        continue;
      }
      await replaceFilterCycle(tx, slot, row, userId);
    }

    for (const slot of existing.values()) {
      await tx
        .update(filters)
        .set({ active: false })
        .where(eq(filters.id, slot.id));
      await cancelPreparedReminders(tx, slot);
    }
    return true;
  });
}

export async function listCustomers(db: Database, query = "", page = 1) {
  const search = query
    .trim()
    .slice(0, 150)
    .replace(/[\\%_]/g, "\\$&");
  return db
    .select({
      ...getTableColumns(customers),
      filterCount: sql<number>`count(${filters.id}) filter (where ${filters.active})::int`,
    })
    .from(customers)
    .leftJoin(locations, eq(locations.customerId, customers.id))
    .leftJoin(filters, eq(filters.locationId, locations.id))
    .where(
      search
        ? or(
            ilike(customers.name, `%${search}%`),
            ilike(customers.phone, `%${search}%`),
            ilike(customers.email, `%${search}%`),
          )
        : undefined,
    )
    .groupBy(customers.id)
    .orderBy(desc(customers.createdAt), asc(customers.id))
    .limit(25)
    .offset((page - 1) * 25);
}

export async function getOverview(db: Database, today = todayInBucharest()) {
  const [clientCount] = await db.select({ value: count() }).from(customers);
  const [summary] = await db
    .select({
      total: sql<number>`count(*)::int`,
      overdue: sql<number>`count(*) filter (where ${filters.expiresOn} < ${today}::date)::int`,
      upcoming: sql<number>`count(*) filter (where ${filters.expiresOn} >= ${today}::date and ${filters.expiresOn} <= ${addDays(today, 14)}::date)::int`,
      healthy: sql<number>`count(*) filter (where ${filters.expiresOn} > ${addDays(today, 14)}::date)::int`,
    })
    .from(filters)
    .innerJoin(locations, eq(filters.locationId, locations.id))
    .innerJoin(customers, eq(locations.customerId, customers.id))
    .where(and(eq(filters.active, true), eq(customers.active, true)));
  return {
    customers: clientCount.value,
    ...summary,
  };
}

export async function listFilters(
  db: Database,
  options: {
    customerId?: string;
    dueBefore?: string;
    requireEmail?: boolean;
    unpreparedOnly?: boolean;
    status?: string;
    today?: string;
    limit?: number;
    page?: number;
  } = {},
) {
  const today = options.today ?? todayInBucharest();
  const until = addDays(today, 14);
  const query = db
    .select({
      id: filters.id,
      applianceId: filters.applianceId,
      position: filters.position,
      name: filters.name,
      equipment: sql<
        string | null
      >`coalesce(${appliances.name}, ${filters.equipment})`,
      filterTypeId: filters.filterTypeId,
      installedOn: filters.installedOn,
      validityMonths: filters.validityMonths,
      expiresOn: filters.expiresOn,
      cycleId: filters.cycleId,
      customerId: customers.id,
      customerName: customers.name,
      customerType: customers.type,
      email: customers.email,
      phone: customers.phone,
      city: locations.city,
      address: locations.address,
      active: filters.active,
      customerActive: customers.active,
    })
    .from(filters)
    .leftJoin(appliances, eq(filters.applianceId, appliances.id))
    .innerJoin(locations, eq(filters.locationId, locations.id))
    .innerJoin(customers, eq(locations.customerId, customers.id))
    .where(
      and(
        eq(filters.active, true),
        eq(customers.active, true),
        options.customerId ? eq(customers.id, options.customerId) : undefined,
        options.dueBefore
          ? lte(filters.expiresOn, options.dueBefore)
          : undefined,
        options.requireEmail ? isNotNull(customers.email) : undefined,
        options.unpreparedOnly
          ? notExists(
              db
                .select({ id: notifications.id })
                .from(notifications)
                .where(
                  and(
                    eq(notifications.filterId, filters.id),
                    eq(notifications.cycleId, filters.cycleId),
                    eq(notifications.recipient, customers.email),
                    sql`${notifications.kind} = case when ${filters.expiresOn} < ${today}::date then 'overdue' else 'expires_soon' end`,
                  ),
                ),
            )
          : undefined,
        options.status === "overdue"
          ? lt(filters.expiresOn, today)
          : options.status === "upcoming"
            ? and(
                sql`${filters.expiresOn} >= ${today}::date`,
                lte(filters.expiresOn, until),
              )
            : options.status === "healthy"
              ? sql`${filters.expiresOn} > ${until}::date`
              : undefined,
      ),
    )
    .orderBy(asc(filters.expiresOn), asc(filters.id));
  if (options.customerId && options.limit === undefined) return query;
  const limit = options.limit ?? 25;
  return query.limit(limit).offset(((options.page ?? 1) - 1) * limit);
}

export async function getCustomer(db: Database, id: string) {
  const [customer] = await db
    .select()
    .from(customers)
    .where(eq(customers.id, id))
    .limit(1);
  if (!customer) return null;
  const customerFilters = await listFilters(db, { customerId: id });
  const customerLocations = await db
    .select()
    .from(locations)
    .where(eq(locations.customerId, id));
  const customerAppliances = await db
    .select(getTableColumns(appliances))
    .from(appliances)
    .innerJoin(locations, eq(appliances.locationId, locations.id))
    .where(eq(locations.customerId, id))
    .orderBy(
      asc(appliances.createdAt),
      asc(appliances.name),
      asc(appliances.id),
    );
  return {
    ...customer,
    filters: customerFilters,
    locations: customerLocations,
    appliances: customerAppliances,
  };
}

export type FilterRow = Awaited<ReturnType<typeof listFilters>>[number];

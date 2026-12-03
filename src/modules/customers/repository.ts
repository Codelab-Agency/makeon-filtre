import {
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  type SQL,
  ilike,
  inArray,
  lt,
  lte,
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
  type BillingInput,
  type CustomerDetailsInput,
  type CreateCustomerInput,
  type LegacyCustomerInput,
  type LocationInput,
} from "./validation";
import {
  addDays,
  calculateExpiry,
  todayInBucharest,
} from "@/modules/maintenance/dates";

function billingValues({
  cui,
  billingAddress,
  billingCity,
  billingCounty,
  billingCountry,
}: BillingInput) {
  return { cui, billingAddress, billingCity, billingCounty, billingCountry };
}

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
        ...("appliances" in input ? billingValues(input) : {}),
        notes: input.notes,
      })
      .onConflictDoNothing({ target: customers.id })
      .returning();
    if (!customer) return input.submissionId;
    if ("appliances" in input) {
      const locationIds = new Set(input.locations.map(({ id }) => id));
      const first = input.locations[0];
      if (!first) throw new Error("LOCATION_UNAVAILABLE");
      await tx.insert(locations).values(
        input.locations.map((location, index) => ({
          id: location.id,
          customerId: customer.id,
          ...locationFields(location, index + 1),
          position: index + 1,
        })),
      );
      const types = await loadFilterTypes(
        tx,
        input.appliances.flatMap((appliance) => appliance.filters),
      );
      for (const appliance of input.appliances) {
        const locationId = appliance.locationId ?? first.id;
        if (!locationIds.has(locationId))
          throw new Error("LOCATION_UNAVAILABLE");
        await insertAppliance(tx, locationId, appliance, types, userId);
      }
      return customer.id;
    }

    const [location] = await tx
      .insert(locations)
      .values({
        customerId: customer.id,
        address: input.address,
        city: input.city,
      })
      .returning();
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

function locationFields(input: LocationInput, position: number) {
  return {
    label:
      input.label ||
      (position === 1 ? "Locația principală" : `Locația ${position}`),
    address: input.address,
    city: input.city,
  };
}

export async function listCustomerLocations(
  db: Pick<Database, "select">,
  customerId: string,
) {
  return db
    .select()
    .from(locations)
    .where(eq(locations.customerId, customerId))
    .orderBy(
      asc(locations.position),
      asc(locations.createdAt),
      asc(locations.id),
    );
}

// Customer-level writes take this lock before touching appliances or billing.
export async function lockActiveCustomer(
  db: Pick<Database, "select">,
  customerId: string,
) {
  const [customer] = await db
    .select({ id: customers.id })
    .from(customers)
    .where(and(eq(customers.id, customerId), eq(customers.active, true)))
    .for("share");
  return Boolean(customer);
}

export async function updateCustomerDetails(
  db: Database,
  customerId: string,
  version: number,
  input: CustomerDetailsInput,
) {
  return db.transaction(async (tx) => {
    const [customer] = await tx
      .update(customers)
      .set({
        ...billingValues(input),
        detailsVersion: sql`${customers.detailsVersion} + 1`,
      })
      .where(
        and(
          eq(customers.id, customerId),
          eq(customers.detailsVersion, version),
          eq(customers.active, true),
        ),
      )
      .returning();
    if (!customer) return false;

    const current = await listCustomerLocations(tx, customerId);
    const byId = new Map(current.map((location) => [location.id, location]));
    let position = current.at(-1)?.position ?? 0;
    for (const location of input.locations) {
      if (location.isNew) {
        position += 1;
        await tx.insert(locations).values({
          id: location.id,
          customerId,
          ...locationFields(location, position),
          position,
        });
      } else {
        const existing = byId.get(location.id);
        if (!existing) throw new Error("LOCATION_UNAVAILABLE");
        const fields = locationFields(location, existing.position);
        if (
          existing.label === fields.label &&
          existing.address === fields.address &&
          existing.city === fields.city
        )
          continue;
        await tx
          .update(locations)
          .set(fields)
          .where(
            and(
              eq(locations.id, location.id),
              eq(locations.customerId, customerId),
            ),
          );
      }
    }
    return true;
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
  const { filters: selections, locationId: _location, ...details } = input;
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
    if (!(await lockActiveCustomer(tx, customerId))) return false;
    const [location] = await tx
      .select({ id: locations.id })
      .from(locations)
      .where(
        and(
          eq(locations.customerId, customerId),
          input.locationId ? eq(locations.id, input.locationId) : undefined,
        ),
      )
      .orderBy(
        asc(locations.position),
        asc(locations.createdAt),
        asc(locations.id),
      )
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
    .innerJoin(customers, eq(locations.customerId, customers.id))
    .where(
      and(
        eq(appliances.id, applianceId),
        eq(customers.id, customerId),
        eq(customers.active, true),
        eq(appliances.active, true),
      ),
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
    if (!(await lockActiveCustomer(tx, customerId))) return false;
    const { filters: selections, locationId, ...details } = input;
    if (locationId) {
      const [location] = await tx
        .select({ id: locations.id })
        .from(locations)
        .where(
          and(
            eq(locations.id, locationId),
            eq(locations.customerId, customerId),
          ),
        );
      if (!location) throw new Error("LOCATION_UNAVAILABLE");
    }
    const [saved] = await tx
      .update(appliances)
      .set({ ...details, locationId, version: sql`${appliances.version} + 1` })
      .where(
        and(
          eq(appliances.id, applianceId),
          eq(appliances.version, version),
          eq(appliances.active, true),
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

type ArchiveTarget =
  | { kind: "customer"; customerId: string }
  | { kind: "appliance"; customerId: string; applianceId: string }
  | { kind: "filter"; customerId: string; filterId: string };

async function archiveFilters(
  db: Pick<Database, "select" | "update">,
  scope: SQL,
) {
  const archived = await db
    .update(filters)
    .set({ active: false })
    .where(and(scope, eq(filters.active, true)))
    .returning();

  await db
    .update(notifications)
    .set({ status: "cancelled" })
    .where(
      and(
        eq(notifications.status, "prepared"),
        inArray(
          notifications.filterId,
          db.select({ id: filters.id }).from(filters).where(scope),
        ),
      ),
    );
  return archived.length > 0;
}

export async function archiveRecord(db: Database, target: ArchiveTarget) {
  return db.transaction(async (tx) => {
    const locationIds = tx
      .select({ id: locations.id })
      .from(locations)
      .where(eq(locations.customerId, target.customerId));

    if (target.kind === "customer") {
      const [customer] = await tx
        .update(customers)
        .set({ active: false })
        .where(
          and(eq(customers.id, target.customerId), eq(customers.active, true)),
        )
        .returning();
      if (!customer) return false;
      await tx
        .update(appliances)
        .set({ active: false })
        .where(
          and(
            inArray(appliances.locationId, locationIds),
            eq(appliances.active, true),
          ),
        );
      await archiveFilters(tx, inArray(filters.locationId, locationIds));
      return true;
    }

    if (!(await lockActiveCustomer(tx, target.customerId))) return false;
    if (target.kind === "appliance") {
      const [appliance] = await tx
        .update(appliances)
        .set({ active: false })
        .where(
          and(
            eq(appliances.id, target.applianceId),
            inArray(appliances.locationId, locationIds),
            eq(appliances.active, true),
          ),
        )
        .returning();
      if (!appliance) return false;
      await archiveFilters(tx, eq(filters.applianceId, appliance.id));
      return true;
    }

    const scope = and(
      eq(filters.id, target.filterId),
      inArray(filters.locationId, locationIds),
    )!;
    const [filter] = await tx
      .select({ applianceId: filters.applianceId })
      .from(filters)
      .where(and(scope, eq(filters.active, true)));
    if (!filter) return false;
    if (filter.applianceId) {
      // Follow the editor's lock order. Bump its version only after success.
      const [appliance] = await tx
        .select({ id: appliances.id })
        .from(appliances)
        .where(
          and(
            eq(appliances.id, filter.applianceId),
            eq(appliances.active, true),
          ),
        )
        .for("update");
      if (!appliance) return false;
    }
    if (!(await archiveFilters(tx, scope))) return false;
    if (filter.applianceId)
      await tx
        .update(appliances)
        .set({ version: sql`${appliances.version} + 1` })
        .where(eq(appliances.id, filter.applianceId));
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
      and(
        eq(customers.active, true),
        search
          ? or(
              ilike(customers.name, `%${search}%`),
              ilike(customers.phone, `%${search}%`),
              ilike(customers.email, `%${search}%`),
            )
          : undefined,
      ),
    )
    .groupBy(customers.id)
    .orderBy(desc(customers.createdAt), asc(customers.id))
    .limit(25)
    .offset((page - 1) * 25);
}

export async function getOverview(db: Database, today = todayInBucharest()) {
  const [clientCount] = await db
    .select({ value: count() })
    .from(customers)
    .where(eq(customers.active, true));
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
    .where(and(eq(customers.id, id), eq(customers.active, true)))
    .limit(1);
  if (!customer) return null;
  const customerFilters = await listFilters(db, { customerId: id });
  const customerLocations = await listCustomerLocations(db, id);
  const customerAppliances = await db
    .select(getTableColumns(appliances))
    .from(appliances)
    .innerJoin(locations, eq(appliances.locationId, locations.id))
    .where(and(eq(locations.customerId, id), eq(appliances.active, true)))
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

import { and, asc, eq, sql } from "drizzle-orm";
import type { Database } from "@/db";
import {
  notifications,
  filters,
  customers,
  locations,
  appliances,
  filterHistory,
} from "@/db/schema";
import { listFilters } from "@/modules/customers/repository";
import { addDays, todayInBucharest } from "@/modules/maintenance/dates";

// Prepares durable work only. No external email is sent by this foundation.
export async function prepareReminders(
  db: Database,
  today = todayInBucharest(),
) {
  // Bounded batches walk a stable ordered list; all eligible clients are considered.
  const limit = 100;
  let prepared = 0;
  for (let page = 1; page <= 10; page++) {
    const eligible = await listFilters(db, {
      dueBefore: addDays(today, 7),
      requireEmail: true,
      unpreparedOnly: true,
      today,
      limit,
    });
    for (const filter of eligible) {
      if (!filter.expiresOn || !filter.email) continue;
      const kind = filter.expiresOn < today ? "overdue" : "expires_soon";
      const recipient = filter.email;
      prepared += await db.transaction(async (tx) => {
        const [current] = await tx
          .select({ id: filters.id })
          .from(filters)
          .where(
            and(
              eq(filters.id, filter.id),
              eq(filters.cycleId, filter.cycleId),
              eq(filters.active, true),
            ),
          )
          .for("update");
        if (!current) return 0;
        if (kind === "overdue") {
          await tx
            .update(notifications)
            .set({ status: "cancelled" })
            .where(
              and(
                eq(notifications.filterId, filter.id),
                eq(notifications.cycleId, filter.cycleId),
                eq(notifications.kind, "expires_soon"),
                eq(notifications.status, "prepared"),
              ),
            );
        }
        const rows = await tx
          .insert(notifications)
          .values({
            filterId: filter.id,
            cycleId: filter.cycleId,
            kind,
            recipient,
          })
          .onConflictDoNothing()
          .returning();
        return rows.length;
      });
    }
    if (eligible.length < limit) return { prepared, hasMore: false };
  }
  return { prepared, hasMore: true };
}

export async function listNotifications(db: Database) {
  return db
    .select({
      id: notifications.id,
      name: filters.name,
      customer: customers.name,
      recipient: notifications.recipient,
      status: notifications.status,
      kind: notifications.kind,
      expiresOn: sql<
        string | null
      >`coalesce(${filterHistory.expiresOn}, ${filters.expiresOn})::text`,
    })
    .from(notifications)
    .innerJoin(filters, eq(notifications.filterId, filters.id))
    .leftJoin(
      filterHistory,
      and(
        eq(notifications.filterId, filterHistory.filterId),
        eq(notifications.cycleId, filterHistory.cycleId),
      ),
    )
    .innerJoin(locations, eq(filters.locationId, locations.id))
    .innerJoin(customers, eq(locations.customerId, customers.id))
    .orderBy(asc(notifications.createdAt))
    .limit(100);
}

export async function getPreparedReminder(
  db: Database,
  id: string,
  today = todayInBucharest(),
) {
  const [reminder] = await db
    .select({
      customerId: customers.id,
      customer: customers.name,
      phone: customers.phone,
      recipient: notifications.recipient,
      equipment: sql<
        string | null
      >`coalesce(${appliances.name}, ${filters.equipment})`,
      filter: filters.name,
      installedOn: filters.installedOn,
      expiresOn: filters.expiresOn,
      address: locations.address,
      city: locations.city,
      kind: notifications.kind,
    })
    .from(notifications)
    .innerJoin(filters, eq(notifications.filterId, filters.id))
    .leftJoin(appliances, eq(filters.applianceId, appliances.id))
    .innerJoin(locations, eq(filters.locationId, locations.id))
    .innerJoin(customers, eq(locations.customerId, customers.id))
    .where(
      and(
        eq(notifications.id, id),
        eq(notifications.status, "prepared"),
        eq(notifications.cycleId, filters.cycleId),
        eq(notifications.recipient, customers.email),
        eq(filters.active, true),
        eq(customers.active, true),
      ),
    )
    .limit(1);
  if (
    !reminder?.expiresOn ||
    !["overdue", "expires_soon"].includes(reminder.kind)
  )
    return null;
  const { expiresOn, kind, ...details } = reminder;
  return { ...details, expiresOn, overdue: expiresOn < today };
}

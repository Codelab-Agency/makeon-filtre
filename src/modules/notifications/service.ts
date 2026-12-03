import {
  and,
  asc,
  eq,
  inArray,
  isNotNull,
  lte,
  ne,
  notExists,
  or,
  sql,
} from "drizzle-orm";
import type { Database } from "@/db";
import {
  notifications,
  filters,
  customers,
  locations,
  appliances,
  filterHistory,
} from "@/db/schema";
import { addDays, todayInBucharest } from "@/modules/maintenance/dates";

export const customerKinds = ["expires_soon", "overdue"];
export const teamKind = "team_reminder";

export async function prepareReminders(
  db: Database,
  today = todayInBucharest(),
  teamEmail?: string,
  stopAt = Infinity,
) {
  const until = addDays(today, 7);
  const missing = (kinds: string[]) =>
    notExists(
      db
        .select({ id: notifications.id })
        .from(notifications)
        .where(
          and(
            eq(notifications.filterId, filters.id),
            eq(notifications.cycleId, filters.cycleId),
            inArray(notifications.kind, kinds),
            ne(notifications.status, "cancelled"),
          ),
        ),
    );
  const limit = 100;
  let prepared = 0;
  for (let batch = 0; batch < 10; batch++) {
    const eligible = await db
      .select({ id: filters.id, cycleId: filters.cycleId })
      .from(filters)
      .innerJoin(locations, eq(filters.locationId, locations.id))
      .innerJoin(customers, eq(locations.customerId, customers.id))
      .where(
        and(
          eq(filters.active, true),
          eq(customers.active, true),
          lte(filters.expiresOn, until),
          or(
            and(isNotNull(customers.email), missing(customerKinds)),
            teamEmail ? missing([teamKind]) : undefined,
          ),
        ),
      )
      .orderBy(asc(filters.expiresOn), asc(filters.id))
      .limit(limit);
    for (const filter of eligible) {
      if (Date.now() >= stopAt) return { prepared, hasMore: true };
      prepared += await db.transaction(async (tx) => {
        const [current] = await tx
          .select({ email: customers.email, expiresOn: filters.expiresOn })
          .from(filters)
          .innerJoin(locations, eq(filters.locationId, locations.id))
          .innerJoin(customers, eq(locations.customerId, customers.id))
          .where(
            and(
              eq(filters.id, filter.id),
              eq(filters.cycleId, filter.cycleId),
              eq(filters.active, true),
              eq(customers.active, true),
              lte(filters.expiresOn, until),
            ),
          )
          .for("update", { of: filters });
        if (!current?.expiresOn) return 0;
        const existing = await tx
          .select({ kind: notifications.kind })
          .from(notifications)
          .where(
            and(
              eq(notifications.filterId, filter.id),
              eq(notifications.cycleId, filter.cycleId),
              ne(notifications.status, "cancelled"),
            ),
          );
        const work: { kind: string; recipient: string }[] = [];
        if (
          current.email &&
          !existing.some(({ kind }) => customerKinds.includes(kind))
        )
          work.push({
            kind: current.expiresOn < today ? "overdue" : "expires_soon",
            recipient: current.email,
          });
        if (teamEmail && !existing.some(({ kind }) => kind === teamKind))
          work.push({ kind: teamKind, recipient: teamEmail });
        if (!work.length) return 0;
        const rows = await tx
          .insert(notifications)
          .values(
            work.map((item) => ({
              ...item,
              filterId: filter.id,
              cycleId: filter.cycleId,
            })),
          )
          .onConflictDoUpdate({
            target: [
              notifications.filterId,
              notifications.cycleId,
              notifications.kind,
              notifications.recipient,
            ],
            set: { status: "prepared", availableAt: new Date() },
            setWhere: eq(notifications.status, "cancelled"),
          })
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
  db: Pick<Database, "select">,
  id: string,
  today = todayInBucharest(),
  teamEmail?: string,
) {
  const [reminder] = await db
    .select({
      customerId: customers.id,
      customer: customers.name,
      phone: customers.phone,
      recipient: customers.email,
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
        or(
          and(
            inArray(notifications.kind, customerKinds),
            eq(notifications.recipient, customers.email),
          ),
          teamEmail
            ? and(
                eq(notifications.kind, teamKind),
                eq(notifications.recipient, teamEmail),
              )
            : undefined,
        ),
        eq(filters.active, true),
        eq(customers.active, true),
      ),
    )
    .limit(1);
  if (!reminder?.expiresOn) return null;
  const { expiresOn, ...details } = reminder;
  return { ...details, expiresOn, overdue: expiresOn < today };
}

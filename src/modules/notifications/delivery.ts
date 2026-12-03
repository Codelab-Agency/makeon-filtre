import { randomUUID } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";
import { and, asc, eq, inArray, lte, ne } from "drizzle-orm";
import type { Database } from "@/db";
import { filters, notifications } from "@/db/schema";
import { todayInBucharest } from "@/modules/maintenance/dates";
import { customerReminderUrl } from "./config";
import { renderReminderEmails } from "./email-templates";
import type { SendReminder } from "./resend";
import { customerKinds, getPreparedReminder, teamKind } from "./service";

const releaseLease = { leaseExpiresAt: null, leaseToken: null };
const maxAttempts = 3;

export async function dispatchReminders(
  db: Database,
  teamEmail: string,
  send: SendReminder,
  today = todayInBucharest(),
  stopAt = Date.now() + 40_000,
) {
  const counts = {
    accepted: 0,
    failed: 0,
    uncertain: 0,
    deferred: 0,
    cancelled: 0,
  };
  const expired = await db
    .update(notifications)
    .set({ status: "uncertain", ...releaseLease })
    .where(
      and(
        eq(notifications.status, "processing"),
        lte(notifications.leaseExpiresAt, new Date()),
      ),
    )
    .returning();
  counts.uncertain += expired.length;

  const pending = await db
    .select({
      id: notifications.id,
      filterId: notifications.filterId,
    })
    .from(notifications)
    .where(
      and(
        eq(notifications.status, "prepared"),
        lte(notifications.availableAt, new Date()),
      ),
    )
    .orderBy(asc(notifications.availableAt), asc(notifications.id))
    .limit(50);

  for (const candidate of pending) {
    if (Date.now() >= stopAt) break;
    const leaseToken = randomUUID();
    const claimed = await db.transaction(async (tx) => {
      // Same lock order as replacement and preparation, including legacy queue rows.
      await tx
        .select({ id: filters.id })
        .from(filters)
        .where(eq(filters.id, candidate.filterId))
        .for("update");
      const [row] = await tx
        .select()
        .from(notifications)
        .where(
          and(
            eq(notifications.id, candidate.id),
            eq(notifications.status, "prepared"),
            lte(notifications.availableAt, new Date()),
          ),
        )
        .for("update");
      if (!row) return null;

      const reminder = await getPreparedReminder(tx, row.id, today, teamEmail);
      const audience = row.kind === teamKind ? "team" : "customer";
      const [other] = await tx
        .select({ id: notifications.id })
        .from(notifications)
        .where(
          and(
            eq(notifications.filterId, row.filterId),
            eq(notifications.cycleId, row.cycleId),
            inArray(
              notifications.kind,
              audience === "team" ? [teamKind] : customerKinds,
            ),
            ne(notifications.id, row.id),
            inArray(notifications.status, [
              "processing",
              "accepted",
              "delivered",
              "failed",
              "uncertain",
            ]),
          ),
        )
        .limit(1);
      if (!reminder || other) {
        await tx
          .update(notifications)
          .set({ status: "cancelled" })
          .where(eq(notifications.id, row.id));
        return { cancelled: true } as const;
      }

      await tx
        .update(notifications)
        .set({
          status: "processing",
          attempts: row.attempts + 1,
          leaseToken,
          leaseExpiresAt: new Date(Date.now() + 5 * 60_000),
        })
        .where(eq(notifications.id, row.id));
      const email = renderReminderEmails({
        ...reminder,
        customerUrl: customerReminderUrl(reminder.customerId),
      })[audience];
      return {
        email: { id: row.id, to: row.recipient, ...email },
        attempts: row.attempts + 1,
      };
    });
    if (!claimed) continue;
    if ("cancelled" in claimed) {
      counts.cancelled++;
      continue;
    }
    const result = await send(claimed.email).catch(() => ({
      status: "uncertain" as const,
    }));
    const outcome =
      result.status === "rate_limited"
        ? claimed.attempts < maxAttempts
          ? "deferred"
          : "failed"
        : result.status;
    const updated = await db
      .update(notifications)
      .set({
        ...releaseLease,
        status: outcome === "deferred" ? "prepared" : outcome,
        providerId: result.status === "accepted" ? result.providerId : null,
        availableAt:
          result.status === "rate_limited"
            ? new Date(
                Date.now() + Math.min(result.retryAfterSeconds, 86_400) * 1000,
              )
            : undefined,
      })
      .where(
        and(
          eq(notifications.id, candidate.id),
          eq(notifications.status, "processing"),
          eq(notifications.leaseToken, leaseToken),
        ),
      )
      .returning();
    counts[updated.length ? outcome : "uncertain"]++;
    if (result.status === "rate_limited") break;
    await pause(125);
  }
  return counts;
}

import { and, eq } from "drizzle-orm";
import type { Database } from "@/db";
import { customers, customerSubscriptions } from "@/db/schema";
import { lockActiveCustomer } from "@/modules/customers/repository";
import type { SubscriptionInput } from "./validation";

export async function getBillingCustomer(db: Database, customerId: string) {
  const [result] = await db
    .select({
      customer: { id: customers.id, name: customers.name },
      subscription: customerSubscriptions,
    })
    .from(customers)
    .leftJoin(
      customerSubscriptions,
      eq(customerSubscriptions.customerId, customers.id),
    )
    .where(and(eq(customers.id, customerId), eq(customers.active, true)))
    .limit(1);
  return result ?? null;
}

export async function saveSubscription(
  db: Database,
  customerId: string,
  version: number,
  input: SubscriptionInput,
) {
  return db.transaction(async (tx) => {
    if (!(await lockActiveCustomer(tx, customerId))) return false;
    const rows =
      version === 0
        ? await tx
            .insert(customerSubscriptions)
            .values({ customerId, ...input })
            .onConflictDoNothing({ target: customerSubscriptions.customerId })
            .returning()
        : await tx
            .update(customerSubscriptions)
            .set({ ...input, version: version + 1 })
            .where(
              and(
                eq(customerSubscriptions.customerId, customerId),
                eq(customerSubscriptions.version, version),
              ),
            )
            .returning();
    return rows.length === 1;
  });
}

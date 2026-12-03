import { and, asc, desc, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import type { Database } from "@/db";
import { billingCycles, customers, customerSubscriptions } from "@/db/schema";
import { lockActiveCustomer } from "@/modules/customers/repository";
import {
  billingMonthLabel,
  billingPeriod,
  scheduledBillingOn,
} from "./schedule";
import {
  OblioError,
  type BillingDocumentQuery,
  type BillingInvoiceDraft,
  type createOblioClient,
} from "./oblio";
import type { BillingPayment } from "./validation";

type Writer = Pick<
  ReturnType<typeof createOblioClient>,
  "issueInvoice" | "findIssuedInvoice" | "getInvoiceBalance" | "collectInvoice"
>;
type Cycle = typeof billingCycles.$inferSelect;
const money = (cents: number) =>
  `${(cents / 100).toFixed(2).replace(".", ",")} lei`;
const rejected = (error: unknown) =>
  error instanceof OblioError && error.kind === "not-written";

export async function listBillingCycles(db: Database, customerId: string) {
  return db
    .select()
    .from(billingCycles)
    .where(eq(billingCycles.customerId, customerId))
    .orderBy(desc(billingCycles.period))
    .limit(24);
}

export async function dueBillingCustomers(
  db: Database,
  today: string,
  limit: number,
  forNotice = false,
) {
  const { period, day, monthEnd } = billingPeriod(today);
  return db
    .select({
      id: customers.id,
      name: customers.name,
      billingDay: customerSubscriptions.billingDay,
    })
    .from(customerSubscriptions)
    .innerJoin(customers, eq(customers.id, customerSubscriptions.customerId))
    .leftJoin(
      billingCycles,
      and(
        eq(billingCycles.customerId, customers.id),
        eq(billingCycles.period, period),
      ),
    )
    .where(
      and(
        eq(customers.active, true),
        eq(customerSubscriptions.active, true),
        lte(customerSubscriptions.firstBillingMonth, period),
        sql`least(${customerSubscriptions.billingDay}, ${monthEnd}) <= ${day}`,
        or(isNull(billingCycles.id), eq(billingCycles.invoice, "pending")),
        forNotice
          ? or(isNull(billingCycles.id), eq(billingCycles.notice, "pending"))
          : undefined,
      ),
    )
    .orderBy(asc(customerSubscriptions.billingDay), asc(customers.id))
    .limit(limit);
}

export async function ensureBillingCycle(
  db: Pick<Database, "insert">,
  customerId: string,
  period: string,
) {
  await db
    .insert(billingCycles)
    .values({ customerId, period })
    .onConflictDoNothing({
      target: [billingCycles.customerId, billingCycles.period],
    });
}

export async function issueMonthlyInvoice(
  db: Database,
  provider: Pick<Writer, "issueInvoice">,
  config: { companyCif: string; series: string; productCode: string },
  input: {
    customerId: string;
    version: number;
    period: string;
    dueOn: string;
    today: string;
  },
) {
  const { period } = billingPeriod(input.today);
  if (input.period !== period || input.dueOn < input.today)
    return "Verifică luna facturată și scadența.";
  const claimed = await db.transaction(async (tx) => {
    if (!(await lockActiveCustomer(tx, input.customerId)))
      return { error: "Abonamentul nu este disponibil." } as const;
    const [row] = await tx
      .select({ customer: customers, subscription: customerSubscriptions })
      .from(customerSubscriptions)
      .innerJoin(customers, eq(customers.id, customerSubscriptions.customerId))
      .where(
        and(eq(customers.id, input.customerId), eq(customers.active, true)),
      )
      .for("update", { of: customerSubscriptions });
    if (!row) return { error: "Abonamentul nu este disponibil." } as const;
    const { customer, subscription } = row;
    if (
      !subscription.active ||
      subscription.version !== input.version ||
      period < subscription.firstBillingMonth ||
      scheduledBillingOn(input.today, subscription.billingDay) > input.today
    )
      return {
        error: "Abonamentul nu este scadent sau a fost modificat.",
      } as const;
    const { billingAddress, billingCity, billingCounty, billingCountry, cui } =
      customer;
    const clientCode = subscription.oblioClientCode;
    if (
      !billingAddress ||
      !billingCity ||
      !billingCounty ||
      !billingCountry ||
      !clientCode ||
      (customer.type === "company" && !cui)
    )
      return {
        error: "Completează datele de facturare și codul clientului în Oblio.",
      } as const;
    await ensureBillingCycle(tx, customer.id, period);
    const [cycle] = await tx
      .update(billingCycles)
      .set({
        invoice: "sending",
        companyCif: config.companyCif,
        clientCode,
        series: config.series,
        issuedOn: input.today,
        dueOn: input.dueOn,
        totalCents: subscription.monthlyFeeCents,
      })
      .where(
        and(
          eq(billingCycles.customerId, customer.id),
          eq(billingCycles.period, period),
          eq(billingCycles.invoice, "pending"),
        ),
      )
      .returning();
    if (!cycle)
      return {
        error: "Factura acestei luni este emisă sau în verificare.",
      } as const;
    const draft: BillingInvoiceDraft = {
      cycleId: cycle.id,
      series: config.series,
      productCode: config.productCode,
      issuedOn: input.today,
      dueOn: input.dueOn,
      totalCents: subscription.monthlyFeeCents,
      description: `Abonament mentenanță · ${billingMonthLabel(period)}`,
      client: {
        code: clientCode,
        name: customer.name,
        ...(cui ? { cif: cui } : {}),
        address: billingAddress,
        city: billingCity,
        state: billingCounty,
        country: billingCountry,
      },
    };
    return { cycle, draft };
  });
  if ("error" in claimed) return claimed.error;
  const predicate = and(
    eq(billingCycles.id, claimed.cycle.id),
    eq(billingCycles.invoice, "sending"),
  );
  try {
    const document = await provider.issueInvoice(claimed.draft);
    await db
      .update(billingCycles)
      .set({ ...document, invoice: "issued" })
      .where(predicate);
    return null;
  } catch (error) {
    await db
      .update(billingCycles)
      .set({ invoice: rejected(error) ? "pending" : "unknown" })
      .where(predicate);
    return rejected(error)
      ? "Factura nu a fost emisă. Verifică setările sau datele din Oblio."
      : "Emiterea nu a fost confirmată. Verifică factura în Oblio.";
  }
}

function documentQuery(
  cycle: Cycle,
  companyCif: string,
): BillingDocumentQuery | null {
  return cycle.companyCif === companyCif &&
    cycle.clientCode &&
    cycle.series &&
    cycle.number
    ? {
        clientCode: cycle.clientCode,
        series: cycle.series,
        number: cycle.number,
      }
    : null;
}

export async function collectMonthlyInvoice(
  db: Database,
  provider: Pick<Writer, "getInvoiceBalance" | "collectInvoice">,
  companyCif: string,
  customerId: string,
  cycleId: string,
  payment: BillingPayment,
  today: string,
) {
  if (payment.paidOn > today) return "Data încasării nu poate fi în viitor.";
  const cycle = await db.transaction(async (tx) => {
    if (!(await lockActiveCustomer(tx, customerId))) return null;
    const [claimed] = await tx
      .update(billingCycles)
      .set({ payment: "sending" })
      .where(
        and(
          eq(billingCycles.id, cycleId),
          eq(billingCycles.customerId, customerId),
          eq(billingCycles.companyCif, companyCif),
          eq(billingCycles.invoice, "issued"),
          eq(billingCycles.payment, "pending"),
        ),
      )
      .returning();
    return claimed;
  });
  if (cycle === null) return "Clientul nu mai este disponibil.";
  if (!cycle) return "Factura este deja încasată sau în verificare.";
  const predicate = and(
    eq(billingCycles.id, cycleId),
    eq(billingCycles.payment, "sending"),
  );
  const query = documentQuery(cycle, companyCif);
  let balance: Awaited<ReturnType<Writer["getInvoiceBalance"]>>;
  try {
    if (!query) throw new Error("Missing document");
    balance = await provider.getInvoiceBalance(query);
  } catch {
    await db.update(billingCycles).set({ payment: "pending" }).where(predicate);
    return "Nu am putut verifica soldul în Oblio. Nu s-a înregistrat nicio încasare.";
  }
  if (balance.remainingCents === 0) {
    await db.update(billingCycles).set({ payment: "paid" }).where(predicate);
    return null;
  }
  if (payment.valueCents !== balance.remainingCents) {
    await db.update(billingCycles).set({ payment: "pending" }).where(predicate);
    return `Soldul din Oblio este ${money(balance.remainingCents)}. Confirmă această sumă.`;
  }
  try {
    await provider.collectInvoice(query, payment, balance.totalCents);
    await db
      .update(billingCycles)
      .set({
        payment: "paid",
        paidOn: payment.paidOn,
        paymentType: payment.type,
      })
      .where(predicate);
    return null;
  } catch (error) {
    await db
      .update(billingCycles)
      .set({ payment: rejected(error) ? "pending" : "unknown" })
      .where(predicate);
    return rejected(error)
      ? "Oblio nu a acceptat încasarea. Verifică datele."
      : "Încasarea nu a fost confirmată. Verifică soldul în Oblio.";
  }
}

export async function reconcileBillingCycle(
  db: Database,
  provider: Pick<Writer, "findIssuedInvoice" | "getInvoiceBalance">,
  companyCif: string,
  customerId: string,
  cycleId: string,
) {
  const [cycle] = await db
    .select()
    .from(billingCycles)
    .where(
      and(
        eq(billingCycles.id, cycleId),
        eq(billingCycles.customerId, customerId),
        eq(billingCycles.companyCif, companyCif),
        inArray(
          billingCycles.customerId,
          db
            .select({ id: customers.id })
            .from(customers)
            .where(eq(customers.active, true)),
        ),
      ),
    );
  if (!cycle) return "Factura nu este disponibilă.";
  if (
    ["unknown", "sending"].includes(cycle.invoice) &&
    cycle.clientCode &&
    cycle.series &&
    cycle.issuedOn
  ) {
    const document = await provider.findIssuedInvoice({
      cycleId: cycle.id,
      clientCode: cycle.clientCode,
      series: cycle.series,
      issuedOn: cycle.issuedOn,
    });
    if (document) {
      await db
        .update(billingCycles)
        .set({ ...document, invoice: "issued" })
        .where(
          and(
            eq(billingCycles.id, cycle.id),
            inArray(billingCycles.invoice, ["unknown", "sending"]),
          ),
        );
      return null;
    }
    return "Factura nu a fost găsită în Oblio. Nu s-a emis o factură nouă.";
  }
  const query = documentQuery(cycle, companyCif);
  if (query && cycle.invoice === "issued") {
    const balance = await provider.getInvoiceBalance(query);
    if (balance.remainingCents === 0) {
      await db
        .update(billingCycles)
        .set({ payment: "paid" })
        .where(
          and(
            eq(billingCycles.id, cycle.id),
            inArray(billingCycles.payment, ["pending", "unknown", "sending"]),
          ),
        );
      return null;
    }
    return `Soldul din Oblio este ${money(balance.remainingCents)}.`;
  }
  return "Factura nu a putut fi verificată.";
}

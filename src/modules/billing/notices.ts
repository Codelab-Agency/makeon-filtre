import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db";
import { billingCycles } from "@/db/schema";
import { lockActiveCustomer } from "@/modules/customers/repository";
import type { SendReminder } from "@/modules/notifications/resend";
import { billingMonthLabel, billingPeriod } from "./schedule";
import { dueBillingCustomers, ensureBillingCycle } from "./workflow";

export function getBillingNoticeConfig() {
  const recipient = z
    .email()
    .safeParse(process.env.BILLING_REMINDER_EMAIL?.trim());
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  const appUrl = process.env.BETTER_AUTH_URL?.trim();
  if (
    !recipient.success ||
    !apiKey ||
    !from ||
    !appUrl ||
    !URL.canParse(appUrl)
  )
    return null;
  const base = new URL(appUrl);
  if (
    !["http:", "https:"].includes(base.protocol) ||
    base.username ||
    base.password
  )
    return null;
  return { recipient: recipient.data, apiKey, from, baseUrl: base.origin };
}

function escapeHtml(text: string) {
  return text.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ]!,
  );
}

export async function sendBillingNotices(
  db: Database,
  send: SendReminder,
  config: { recipient: string; baseUrl: string },
  today: string,
  stopAt = Date.now() + 40_000,
) {
  const { period } = billingPeriod(today);
  const pending = await dueBillingCustomers(db, today, 50, true);
  let accepted = 0;
  let unknown = 0;
  for (const customer of pending) {
    if (Date.now() >= stopAt) break;
    const claimed = await db.transaction(async (tx) => {
      if (!(await lockActiveCustomer(tx, customer.id))) return null;
      await ensureBillingCycle(tx, customer.id, period);
      const [cycle] = await tx
        .update(billingCycles)
        .set({ notice: "sending" })
        .where(
          and(
            eq(billingCycles.customerId, customer.id),
            eq(billingCycles.period, period),
            eq(billingCycles.notice, "pending"),
            eq(billingCycles.invoice, "pending"),
          ),
        )
        .returning();
      return cycle;
    });
    if (!claimed) continue;
    const statement = `${customer.name} · ${billingMonthLabel(period)}`;
    const url = new URL(`/clienti/${customer.id}/abonament`, config.baseUrl)
      .href;
    const result = await send({
      id: `billing-${claimed.id}`,
      to: config.recipient,
      subject: "Abonament de facturat",
      text: `Abonament de facturat\n${statement}\n${url}`,
      html: `<h1>Abonament de facturat</h1><p>${escapeHtml(statement)}</p><p><a href="${escapeHtml(url)}">Deschide abonamentul</a></p>`,
    }).catch(() => ({ status: "uncertain" as const }));
    await db
      .update(billingCycles)
      .set({
        notice:
          result.status === "accepted"
            ? "sent"
            : result.status === "rate_limited"
              ? "pending"
              : "unknown",
      })
      .where(
        and(
          eq(billingCycles.id, claimed.id),
          eq(billingCycles.notice, "sending"),
        ),
      );
    if (result.status === "rate_limited") break;
    if (result.status === "accepted") accepted++;
    else unknown++;
    // Keep requests below the shared provider rate limit in a normal run.
    await new Promise((resolve) => setTimeout(resolve, 125));
  }
  return { accepted, unknown };
}

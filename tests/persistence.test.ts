import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import * as schema from "../src/db/schema";
import {
  getBillingCustomer,
  saveSubscription,
} from "../src/modules/billing/repository";
import {
  collectMonthlyInvoice,
  dueBillingCustomers,
  issueMonthlyInvoice,
  listBillingCycles,
  reconcileBillingCycle,
} from "../src/modules/billing/workflow";
import { sendBillingNotices } from "../src/modules/billing/notices";
import {
  addAppliance,
  archiveRecord,
  createCustomer,
  getAppliance,
  getOverview,
  listCustomers,
  listFilters,
  getCustomer,
  recordFilterReplacement,
  updateAppliance,
  updateCustomerDetails,
} from "../src/modules/customers/repository";
import {
  getPreparedReminder,
  listNotifications,
  prepareReminders,
  teamKind,
} from "../src/modules/notifications/service";
import { dispatchReminders } from "../src/modules/notifications/delivery";
import {
  resendSender,
  type SendReminder,
} from "../src/modules/notifications/resend";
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

function contactWithLocations() {
  const { filters: _legacy, address, city, ...contact } = input();
  return {
    ...contact,
    cui: null,
    billingAddress: null,
    billingCity: null,
    billingCounty: null,
    billingCountry: null,
    locations: [{ id: randomUUID(), label: "", address, city }],
  };
}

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
  await db.delete(schema.billingCycles);
  await db.delete(schema.customerSubscriptions);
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
  it("notifică o dată, emite o factură pe lună și încasează o singură dată", async () => {
    const id = await createCustomer(db, input(), actor);
    await db
      .update(schema.customers)
      .set({
        billingAddress: "Adresa de test",
        billingCity: "Sibiu",
        billingCounty: "Sibiu",
        billingCountry: "România",
      })
      .where(eq(schema.customers.id, id));
    await saveSubscription(db, id, 0, {
      monthlyFeeCents: 15000,
      firstBillingMonth: "2027-01-01",
      billingDay: 31,
      active: true,
      oblioClientCode: "LOCAL-01",
    });
    const today = "2027-02-28";
    expect(await dueBillingCustomers(db, "2027-02-27", 10)).toHaveLength(0);
    expect(await dueBillingCustomers(db, today, 10)).toHaveLength(1);
    const email = vi.fn(async () => ({
      status: "accepted" as const,
      providerId: "test",
    }));
    const noticeConfig = {
      recipient: "office@example.test",
      baseUrl: "https://makeon.example.test",
    };
    expect(
      await sendBillingNotices(db, email, noticeConfig, today),
    ).toMatchObject({ accepted: 1 });
    expect(
      await sendBillingNotices(db, email, noticeConfig, today),
    ).toMatchObject({ accepted: 0 });
    expect(email).toHaveBeenCalledTimes(1);

    const company = {
      companyCif: "RO12345678",
      series: "AB",
      productCode: "ABON",
    };
    const document = { series: "AB", number: "0042", url: null };
    const issueInvoice = vi.fn(async () => document);
    const invoice = {
      customerId: id,
      version: 1,
      today,
      period: "2027-02-01",
      dueOn: "2027-03-10",
    };
    const results = await Promise.all([
      issueMonthlyInvoice(db, { issueInvoice }, company, invoice),
      issueMonthlyInvoice(db, { issueInvoice }, company, invoice),
    ]);
    expect(results.filter((value) => value === null)).toHaveLength(1);
    expect(issueInvoice).toHaveBeenCalledTimes(1);
    expect(await dueBillingCustomers(db, today, 10)).toHaveLength(0);
    const [cycle] = await listBillingCycles(db, id);
    expect(cycle).toMatchObject({
      invoice: "issued",
      notice: "sent",
      number: "0042",
    });
    const getInvoiceBalance = vi.fn(async () => ({
      totalCents: 15000,
      remainingCents: 12500,
    }));
    const collectInvoice = vi.fn(async () => undefined);
    const reader = { getInvoiceBalance, collectInvoice };
    const payment = {
      type: "Ordin de plata" as const,
      reference: "OP-1",
      paidOn: today,
      valueCents: 12500,
    };
    const wrong = await collectMonthlyInvoice(
      db,
      reader,
      company.companyCif,
      id,
      cycle.id,
      { ...payment, valueCents: 15000 },
      today,
    );
    expect(wrong).toContain("125,00 lei");
    expect(collectInvoice).not.toHaveBeenCalled();
    expect(
      await collectMonthlyInvoice(
        db,
        reader,
        company.companyCif,
        id,
        cycle.id,
        payment,
        today,
      ),
    ).toBeNull();
    expect(
      await collectMonthlyInvoice(
        db,
        reader,
        company.companyCif,
        id,
        cycle.id,
        payment,
        today,
      ),
    ).toContain("deja");
    expect(collectInvoice).toHaveBeenCalledTimes(1);
    expect((await listBillingCycles(db, id))[0]).toMatchObject({
      payment: "paid",
      paidOn: today,
      paymentType: payment.type,
    });
  });

  it("nu retrimite scrieri incerte și reconciliază din Oblio", async () => {
    const id = await createCustomer(db, input(), actor);
    await db
      .update(schema.customers)
      .set({
        billingAddress: "Adresa de test",
        billingCity: "Sibiu",
        billingCounty: "Sibiu",
        billingCountry: "România",
      })
      .where(eq(schema.customers.id, id));
    await saveSubscription(db, id, 0, {
      monthlyFeeCents: 10000,
      firstBillingMonth: "2027-01-01",
      billingDay: 1,
      active: true,
      oblioClientCode: "LOCAL-02",
    });
    const config = {
      companyCif: "RO12345678",
      series: "AB",
      productCode: "ABON",
    };
    const date = {
      customerId: id,
      version: 1,
      today: "2027-02-02",
      period: "2027-02-01",
      dueOn: "2027-02-10",
    };
    const issueInvoice = vi.fn(async () => {
      throw new Error("timeout");
    });
    expect(
      await issueMonthlyInvoice(db, { issueInvoice }, config, date),
    ).toContain("nu a fost confirmată");
    expect(
      await issueMonthlyInvoice(db, { issueInvoice }, config, date),
    ).toContain("în verificare");
    expect(issueInvoice).toHaveBeenCalledTimes(1);
    const [cycle] = await listBillingCycles(db, id);
    expect(cycle.invoice).toBe("unknown");
    const findIssuedInvoice = vi.fn(async () => ({
      series: "AB",
      number: "0042",
      url: null,
    }));
    const getInvoiceBalance = vi.fn(async () => ({
      totalCents: 10000,
      remainingCents: 10000,
    }));
    const collectInvoice = vi.fn(async () => {
      throw new Error("timeout");
    });
    const provider = { collectInvoice, findIssuedInvoice, getInvoiceBalance };
    expect(
      await reconcileBillingCycle(
        db,
        provider,
        config.companyCif,
        id,
        cycle.id,
      ),
    ).toBeNull();
    const payment = {
      type: "Card" as const,
      reference: "CARD-1",
      paidOn: date.today,
      valueCents: 10000,
    };
    expect(
      await collectMonthlyInvoice(
        db,
        provider,
        config.companyCif,
        id,
        cycle.id,
        payment,
        date.today,
      ),
    ).toContain("nu a fost confirmată");
    expect(
      await collectMonthlyInvoice(
        db,
        provider,
        config.companyCif,
        id,
        cycle.id,
        payment,
        date.today,
      ),
    ).toContain("în verificare");
    expect(collectInvoice).toHaveBeenCalledTimes(1);
    getInvoiceBalance.mockResolvedValueOnce({
      totalCents: 10000,
      remainingCents: 0,
    });
    expect(
      await reconcileBillingCycle(
        db,
        provider,
        config.companyCif,
        id,
        cycle.id,
      ),
    ).toBeNull();
    expect((await listBillingCycles(db, id))[0]).toMatchObject({
      invoice: "issued",
      payment: "paid",
    });
  });

  it("păstrează un abonament pentru client și refuză legarea aceluiași cod Oblio", async () => {
    const first = await createCustomer(db, input(), actor);
    const second = await createCustomer(db, input(), actor);
    expect((await getBillingCustomer(db, first))?.subscription).toBeNull();
    const subscription = {
      monthlyFeeCents: 12995,
      firstBillingMonth: "2027-01-01",
      billingDay: 19,
      oblioClientCode: "MKN-42",
      active: true,
    };
    expect(await saveSubscription(db, first, 0, subscription)).toBe(true);
    expect(await saveSubscription(db, first, 0, subscription)).toBe(false);
    await expect(
      saveSubscription(db, second, 0, {
        ...subscription,
        oblioClientCode: "mkn-42",
      }),
    ).rejects.toThrow();
    expect((await getBillingCustomer(db, second))?.subscription).toBeNull();
    expect(
      await saveSubscription(db, first, 1, {
        ...subscription,
        monthlyFeeCents: 15000,
        active: false,
      }),
    ).toBe(true);
    expect(await saveSubscription(db, first, 1, subscription)).toBe(false);
    expect((await getBillingCustomer(db, first))?.subscription).toMatchObject({
      version: 2,
      monthlyFeeCents: 15000,
      firstBillingMonth: "2027-01-01",
      oblioClientCode: "MKN-42",
      active: false,
    });
  });

  it("înregistrează un singur schimb, istoricul și anularea notificării vechi", async () => {
    const today = todayInBucharest();
    const contact = contactWithLocations();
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
    const contact = contactWithLocations();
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

  it("păstrează ordinea locațiilor și folosește prima implicit, separat de facturare", async () => {
    const primary = {
      id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
      label: "Sediul principal",
      address: "Prima adresă",
      city: "Oraș Test",
    };
    const secondary = {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      label: "Atelier",
      address: "A doua adresă",
      city: "Alt Oraș",
    };
    const appliance = {
      name: "Aparat implicit",
      installedOn: "2026-12-31",
      sanitationOn: null,
      filters: [input().filters[0]],
    };
    const id = await createCustomer(
      db,
      {
        ...contactWithLocations(),
        type: "company",
        cui: "RO12345678",
        billingAddress: "Adresa de facturare",
        billingCity: "Râșnov",
        billingCounty: "Brașov",
        billingCountry: "România",
        locations: [primary, secondary],
        appliances: [
          appliance,
          { ...appliance, name: "Aparat atelier", locationId: secondary.id },
        ],
      },
      actor,
    );
    const extraId = randomUUID();
    const selectedId = randomUUID();
    await addAppliance(
      db,
      id,
      extraId,
      { ...appliance, name: "Alt aparat" },
      actor,
    );
    await addAppliance(
      db,
      id,
      selectedId,
      { ...appliance, name: "Alt aparat atelier", locationId: secondary.id },
      actor,
    );
    const customer = (await getCustomer(db, id))!;
    expect(customer).toMatchObject({
      cui: "RO12345678",
      billingAddress: "Adresa de facturare",
      billingCity: "Râșnov",
      billingCounty: "Brașov",
      billingCountry: "România",
    });
    expect(customer.locations.map(({ id }) => id)).toEqual([
      primary.id,
      secondary.id,
    ]);
    expect(customer.appliances).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: "Aparat implicit",
          locationId: primary.id,
        }),
        expect.objectContaining({
          name: "Aparat atelier",
          locationId: secondary.id,
        }),
        expect.objectContaining({ id: extraId, locationId: primary.id }),
        expect.objectContaining({ id: selectedId, locationId: secondary.id }),
      ]),
    );
    expect(
      customer.filters.find(({ applianceId }) => applianceId === selectedId)
        ?.address,
    ).toBe(secondary.address);
  });

  it("adaugă un sediu pe un client existent și mută filtrele fără să le schimbe ciclul", async () => {
    const appliance = {
      name: "Aparat mobil",
      installedOn: "2026-12-31",
      sanitationOn: null,
      filters: [input().filters[0]],
    };
    const id = await createCustomer(
      db,
      {
        ...contactWithLocations(),
        appliances: [appliance],
      },
      actor,
    );
    const before = (await getCustomer(db, id))!;
    const [existingAppliance] = before.appliances;
    const newLocation = {
      id: randomUUID(),
      label: "Atelier nou",
      address: "Aleea Test 9",
      city: "Oraș Test",
      isNew: true,
    };
    const details = {
      locations: [...before.locations, newLocation],
      cui: "12345678",
      billingAddress: "Adresă separată",
      billingCity: "Sector 4",
      billingCounty: "București",
      billingCountry: "România",
    };
    expect(
      await updateCustomerDetails(db, id, before.detailsVersion, details),
    ).toBe(true);
    expect(
      await updateCustomerDetails(db, id, before.detailsVersion, details),
    ).toBe(false);
    const today = "2027-02-23";
    await prepareReminders(db, today);
    const [reminder] = await listNotifications(db);
    const [filter] = before.filters;
    expect(
      await updateAppliance(
        db,
        id,
        existingAppliance.id,
        existingAppliance.version,
        {
          ...appliance,
          locationId: newLocation.id,
          filters: [{ ...appliance.filters[0], id: filter.id }],
        },
        actor,
      ),
    ).toBe(true);
    const after = (await getCustomer(db, id))!;
    expect(after).toMatchObject({
      billingAddress: "Adresă separată",
      billingCity: "Sector 4",
      billingCounty: "București",
      billingCountry: "România",
    });
    expect(after.locations.map(({ id }) => id)).toEqual([
      before.locations[0].id,
      newLocation.id,
    ]);
    expect(after.appliances[0].locationId).toBe(newLocation.id);
    expect(after.filters[0]).toMatchObject({
      id: filter.id,
      cycleId: filter.cycleId,
      expiresOn: filter.expiresOn,
      address: newLocation.address,
    });
    expect(await db.select().from(schema.filterHistory)).toHaveLength(1);
    expect(await getPreparedReminder(db, reminder.id, today)).toMatchObject({
      address: newLocation.address,
    });
  });

  it("respinge sediul altui client și nu salvează parțial", async () => {
    const appliance = {
      name: "Aparat test",
      installedOn: "2026-12-31",
      sanitationOn: null,
      filters: [input().filters[0]],
    };
    const ownerId = await createCustomer(
      db,
      input({ name: "Alt client" }),
      actor,
    );
    const foreign = (await getCustomer(db, ownerId))!.locations[0];
    const data = contactWithLocations();
    await expect(
      createCustomer(
        db,
        {
          ...data,
          appliances: [{ ...appliance, locationId: foreign.id }],
        },
        actor,
      ),
    ).rejects.toThrow("LOCATION_UNAVAILABLE");
    expect(await getCustomer(db, data.submissionId)).toBeNull();
    const id = await createCustomer(
      db,
      { ...data, appliances: [appliance] },
      actor,
    );
    const before = (await getCustomer(db, id))!;
    const [saved] = before.appliances;
    expect(
      await addAppliance(
        db,
        id,
        randomUUID(),
        { ...appliance, locationId: foreign.id },
        actor,
      ),
    ).toBe(false);
    await expect(
      updateAppliance(
        db,
        id,
        saved.id,
        saved.version,
        {
          ...appliance,
          locationId: foreign.id,
        },
        actor,
      ),
    ).rejects.toThrow("LOCATION_UNAVAILABLE");
    await expect(
      updateCustomerDetails(db, id, before.detailsVersion, {
        cui: "12345678",
        billingAddress: "Test",
        billingCity: null,
        billingCounty: null,
        billingCountry: null,
        locations: [foreign],
      }),
    ).rejects.toThrow("LOCATION_UNAVAILABLE");
    expect(await getCustomer(db, id)).toEqual(before);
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

  it("nu pregătește al doilea email la expirare și păstrează stările separat", async () => {
    await createCustomer(db, input(), actor);
    const team = "team@example.test";
    expect(await prepareReminders(db, "2027-02-23", team)).toEqual({
      prepared: 2,
      hasMore: false,
    });
    const request = vi.fn(async (_url: string, _args: RequestInit) =>
      Response.json({ id: randomUUID() }),
    );
    const send = resendSender(
      { apiKey: "not-a-real-key", from: "sender@example.test" },
      request,
    );
    const runs = await Promise.all([
      dispatchReminders(db, team, send, "2027-02-23"),
      dispatchReminders(db, team, send, "2027-02-23"),
    ]);
    expect(runs.reduce((sum, { accepted }) => sum + accepted, 0)).toBe(2);
    expect(await prepareReminders(db, "2027-03-02", team)).toMatchObject({
      prepared: 0,
    });
    await dispatchReminders(db, team, send, "2027-03-02");
    expect(request).toHaveBeenCalledTimes(2);
    const rows = await db.select().from(schema.notifications);
    expect(rows).toHaveLength(2);
    expect(rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: "expires_soon", status: "accepted" }),
        expect.objectContaining({ kind: teamKind, status: "accepted" }),
      ]),
    );
    for (const [url, args] of request.mock.calls) {
      expect(url).toBe("https://api.resend.com/emails");
      const email = JSON.parse(args.body as string);
      const row = rows.find(({ recipient }) => recipient === email.to[0]);
      expect(row?.providerId).toBeTruthy();
      expect(new Headers(args.headers).get("idempotency-key")).toBe(
        `makeon-reminder/${row?.id}`,
      );
      expect(email.text).toContain(
        row?.kind === teamKind
          ? "necesită programare pentru revizie"
          : "vă va contacta pentru a programa revizia",
      );
    }
  });

  it("anunță echipa dacă lipsește emailul clientului sau coada e veche", async () => {
    const team = "team@example.test";
    const id = await createCustomer(db, input(), actor);
    await prepareReminders(db, "2027-03-02", team);
    await db
      .update(schema.customers)
      .set({ email: null })
      .where(eq(schema.customers.id, id));
    const send = vi.fn(async () => ({
      status: "accepted" as const,
      providerId: "team-only",
    }));
    expect(await dispatchReminders(db, team, send, "2027-03-02")).toMatchObject(
      {
        accepted: 1,
        cancelled: 1,
      },
    );
    expect(send).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ to: team }),
    );
    await createCustomer(db, input({ email: null }), actor);
    expect(await prepareReminders(db, "2027-03-02", team)).toMatchObject({
      prepared: 1,
    });
    expect(await dispatchReminders(db, team, send, "2027-03-02")).toMatchObject(
      {
        accepted: 1,
        cancelled: 0,
      },
    );
  });

  it("după schimb, noul ciclu poate primi din nou câte un email", async () => {
    const today = todayInBucharest();
    const id = await createCustomer(
      db,
      input({
        filters: [{ ...input().filters[0], installedOn: addDays(today, -80) }],
      }),
      actor,
    );
    const team = "team@example.test";
    await prepareReminders(db, today, team);
    const send = vi.fn<SendReminder>(async () => ({
      status: "accepted" as const,
      providerId: randomUUID(),
    }));
    await dispatchReminders(db, team, send, today);
    const [filter] = (await getCustomer(db, id))!.filters;
    await recordFilterReplacement(
      db,
      { filterId: filter.id, cycleId: filter.cycleId, changedOn: today },
      actor,
    );
    const [next] = (await getCustomer(db, id))!.filters;
    expect(next.cycleId).not.toBe(filter.cycleId);
    expect(await prepareReminders(db, next.expiresOn!, team)).toMatchObject({
      prepared: 2,
    });
    await dispatchReminders(db, team, send, next.expiresOn!);
    expect(send).toHaveBeenCalledTimes(4);
    expect(new Set(send.mock.calls.map(([message]) => message.id)).size).toBe(
      4,
    );
  });

  it("nu retrimite automat un mesaj cu rezultat incert", async () => {
    await createCustomer(db, input(), actor);
    await createCustomer(db, input(), actor);
    const team = "team@example.test";
    await prepareReminders(db, "2027-02-23");
    const [lease] = await db.select().from(schema.notifications);
    await db
      .update(schema.notifications)
      .set({
        status: "processing",
        leaseExpiresAt: new Date(0),
        leaseToken: randomUUID(),
      })
      .where(eq(schema.notifications.id, lease.id));
    const send = vi.fn(async () => ({ status: "uncertain" as const }));
    expect(await dispatchReminders(db, team, send, "2027-02-23")).toMatchObject(
      { uncertain: 2 },
    );
    expect(await prepareReminders(db, "2027-03-02")).toMatchObject({
      prepared: 0,
    });
    expect(await dispatchReminders(db, team, send, "2027-03-02")).toMatchObject(
      { uncertain: 0 },
    );
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("amână mesajul refuzat din cauza limitei, fără a-l dubla la expirare", async () => {
    await createCustomer(db, input(), actor);
    const team = "team@example.test";
    await prepareReminders(db, "2027-02-23");
    const send = vi.fn(async () => ({
      status: "rate_limited" as const,
      retryAfterSeconds: 100,
    }));
    expect(await dispatchReminders(db, team, send, "2027-02-23")).toMatchObject(
      { deferred: 1 },
    );
    expect(await prepareReminders(db, "2027-03-02")).toMatchObject({
      prepared: 0,
    });
    await dispatchReminders(db, team, send, "2027-03-02");
    expect(send).toHaveBeenCalledTimes(1);
    const [row] = await db.select().from(schema.notifications);
    expect(row).toMatchObject({
      attempts: 1,
      status: "prepared",
      kind: "expires_soon",
    });
    expect(row.availableAt.getTime()).toBeGreaterThan(Date.now());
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

  it("șterge filtrul sau aparatul ales și păstrează restul și istoricul", async () => {
    const filter = {
      filterTypeId: typeId,
      filterTypeVersion: 1,
      installedOn: "2026-12-31",
    };
    const equipment = {
      name: "Aparat de test",
      installedOn: "2026-12-31",
      sanitationOn: null,
      filters: [filter],
    };
    const customerId = await createCustomer(
      db,
      {
        ...contactWithLocations(),
        appliances: [equipment, { ...equipment, name: "Aparat secundar" }],
      },
      actor,
    );
    const otherId = await createCustomer(
      db,
      input({ name: "Alt client" }),
      actor,
    );
    const [main, secondary] = (await getCustomer(db, customerId))!.appliances;
    const mountedId = (await getAppliance(db, customerId, main.id))!.filters[0]
      .id;
    const wrongOwner = {
      kind: "appliance",
      customerId: otherId,
      applianceId: secondary.id,
    } as const;
    expect(await archiveRecord(db, wrongOwner)).toBe(false);
    expect(
      await archiveRecord(db, {
        kind: "filter",
        customerId: otherId,
        filterId: mountedId,
      }),
    ).toBe(false);
    await prepareReminders(db, "2027-03-01");

    expect(
      await archiveRecord(db, {
        kind: "filter",
        customerId,
        filterId: mountedId,
      }),
    ).toBe(true);
    expect(
      await archiveRecord(db, {
        kind: "filter",
        customerId,
        filterId: mountedId,
      }),
    ).toBe(false);
    expect(await getAppliance(db, customerId, main.id)).toMatchObject({
      version: main.version + 1,
      filters: [],
    });
    expect(
      await updateAppliance(
        db,
        customerId,
        main.id,
        main.version,
        equipment,
        actor,
      ),
    ).toBe(false);
    expect(
      await updateAppliance(
        db,
        customerId,
        main.id,
        main.version + 1,
        { ...equipment, filters: [] },
        actor,
      ),
    ).toBe(true);

    expect(
      await archiveRecord(db, {
        kind: "appliance",
        customerId,
        applianceId: secondary.id,
      }),
    ).toBe(true);
    expect(await getAppliance(db, customerId, secondary.id)).toBeNull();
    expect(
      await updateAppliance(
        db,
        customerId,
        secondary.id,
        secondary.version,
        equipment,
        actor,
      ),
    ).toBe(false);
    expect(
      (await getCustomer(db, customerId))?.appliances.map(({ id }) => id),
    ).toEqual([main.id]);
    expect(await listFilters(db, { customerId })).toHaveLength(0);
    expect(await listFilters(db, { customerId: otherId })).toHaveLength(1);
    expect(await db.select().from(schema.filterHistory)).toHaveLength(3);
    expect(
      (await db.select().from(schema.notifications))
        .map(({ status }) => status)
        .sort(),
    ).toEqual(["cancelled", "cancelled", "prepared"]);
  });

  it("șterge clientul din activitate, blochează formele vechi și păstrează facturile", async () => {
    const id = await createCustomer(
      db,
      input({ name: "Client arhivat" }),
      actor,
    );
    const applianceId = randomUUID();
    const equipment = {
      name: "Aparat de test",
      installedOn: "2026-12-31",
      sanitationOn: null,
      filters: [
        {
          filterTypeId: typeId,
          filterTypeVersion: 1,
          installedOn: "2026-12-31",
        },
      ],
    };
    await addAppliance(db, id, applianceId, equipment, actor);
    await prepareReminders(db, "2027-03-01", "team@example.test");
    const subscription = {
      monthlyFeeCents: 15000,
      firstBillingMonth: "2027-01-01",
      billingDay: 1,
      active: true,
      oblioClientCode: "LOCAL-01",
    };
    expect(await saveSubscription(db, id, 0, subscription)).toBe(true);
    const companyCif = "RO12345678";
    const [cycle] = await db
      .insert(schema.billingCycles)
      .values({
        customerId: id,
        period: "2027-02-01",
        invoice: "issued",
        companyCif,
        series: "AB",
        number: "0042",
      })
      .returning();

    expect(await archiveRecord(db, { kind: "customer", customerId: id })).toBe(
      true,
    );
    expect(await archiveRecord(db, { kind: "customer", customerId: id })).toBe(
      false,
    );
    expect(await listCustomers(db, "Client arhivat")).toEqual([]);
    expect(await getCustomer(db, id)).toBeNull();
    expect(await getAppliance(db, id, applianceId)).toBeNull();
    expect(await listFilters(db)).toEqual([]);
    expect(await getOverview(db)).toMatchObject({ customers: 0, total: 0 });
    expect(await addAppliance(db, id, randomUUID(), equipment, actor)).toBe(
      false,
    );
    expect(await getBillingCustomer(db, id)).toBeNull();
    expect(await saveSubscription(db, id, 1, subscription)).toBe(false);
    expect(await dueBillingCustomers(db, "2027-03-01", 10)).toEqual([]);
    expect(
      await prepareReminders(db, "2027-03-01", "team@example.test"),
    ).toMatchObject({ prepared: 0 });
    const send = vi.fn<SendReminder>();
    await dispatchReminders(db, "team@example.test", send, "2027-03-01");
    expect(send).not.toHaveBeenCalled();
    expect(
      (await db.select().from(schema.notifications)).map(
        ({ status }) => status,
      ),
    ).toEqual(Array(4).fill("cancelled"));
    expect(await db.select().from(schema.filterHistory)).toHaveLength(2);
    const getInvoiceBalance = vi.fn();
    const collectInvoice = vi.fn();
    expect(
      await collectMonthlyInvoice(
        db,
        { getInvoiceBalance, collectInvoice },
        companyCif,
        id,
        cycle.id,
        {
          type: "Ordin de plata",
          reference: "OP-1",
          paidOn: "2027-03-01",
          valueCents: 15000,
        },
        "2027-03-01",
      ),
    ).toContain("nu mai este disponibil");
    expect(getInvoiceBalance).not.toHaveBeenCalled();
    expect(collectInvoice).not.toHaveBeenCalled();
    expect(await listBillingCycles(db, id)).toMatchObject([
      { invoice: "issued", number: "0042", payment: "pending" },
    ]);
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
      const structuredBilling = migrationFiles.findIndex((file) =>
        file.startsWith("0006_"),
      );
      for (const file of migrationFiles.slice(
        flexibleMigration,
        structuredBilling,
      ))
        await legacy.exec(readFileSync(resolve("drizzle", file), "utf8"));
      await legacy.query(
        "update customers set billing_address = $1 where id = $2",
        ["Adresă veche de facturare, păstrată integral", customerId],
      );
      for (const file of migrationFiles.slice(structuredBilling))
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
      expect(appliance).toMatchObject({
        cui: null,
        billingAddress: "Adresă veche de facturare, păstrată integral",
        billingCity: null,
        billingCounty: null,
        billingCountry: null,
        detailsVersion: 1,
      });
      expect(appliance?.locations[0]).toMatchObject({
        id: locationId,
        position: 1,
      });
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

import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_user_idx").on(table.userId)],
);
export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("account_user_idx").on(table.userId),
    uniqueIndex("account_provider_unique").on(
      table.providerId,
      table.accountId,
    ),
  ],
);
export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

export const customerType = pgEnum("customer_type", ["person", "company"]);
export const customers = pgTable(
  "customers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    type: customerType("type").notNull().default("person"),
    phone: text("phone").notNull(),
    email: text("email"),
    cui: text("cui"),
    billingAddress: text("billing_address"),
    billingCity: text("billing_city"),
    billingCounty: text("billing_county"),
    billingCountry: text("billing_country"),
    detailsVersion: integer("details_version").notNull().default(1),
    notes: text("notes"),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
  },
  (table) => [
    index("customers_name_idx").on(table.name),
    index("customers_phone_idx").on(table.phone),
    check("customer_name_not_empty", sql`length(trim(${table.name})) > 0`),
  ],
);

export const locations = pgTable(
  "locations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    label: text("label").notNull().default("Locația principală"),
    address: text("address").notNull(),
    city: text("city").notNull(),
    position: integer("position").notNull().default(1),
    createdAt: createdAt(),
  },
  (table) => [index("locations_customer_idx").on(table.customerId)],
);

export const customerSubscriptions = pgTable(
  "customer_subscriptions",
  {
    customerId: uuid("customer_id")
      .primaryKey()
      .references(() => customers.id, { onDelete: "restrict" }),
    monthlyFeeCents: integer("monthly_fee_cents").notNull(),
    firstBillingMonth: date("first_billing_month", {
      mode: "string",
    }).notNull(),
    billingDay: integer("billing_day").notNull().default(1),
    oblioClientCode: text("oblio_client_code"),
    active: boolean("active").notNull().default(true),
    version: integer("version").notNull().default(1),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("subscriptions_oblio_client_code_unique").on(
      sql`lower(${table.oblioClientCode})`,
    ),
    check(
      "subscriptions_monthly_fee_positive",
      sql`${table.monthlyFeeCents} > 0`,
    ),
    check(
      "subscriptions_first_billing_month",
      sql`extract(day from ${table.firstBillingMonth}) = 1`,
    ),
    check(
      "subscriptions_billing_day",
      sql`${table.billingDay} between 1 and 31`,
    ),
  ],
);

export const billingCycles = pgTable(
  "billing_cycles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customerSubscriptions.customerId, {
        onDelete: "restrict",
      }),
    period: date("period", { mode: "string" }).notNull(),
    notice: text("notice")
      .$type<"pending" | "sending" | "sent" | "unknown">()
      .notNull()
      .default("pending"),
    invoice: text("invoice")
      .$type<"pending" | "sending" | "issued" | "unknown">()
      .notNull()
      .default("pending"),
    payment: text("payment")
      .$type<"pending" | "sending" | "paid" | "unknown">()
      .notNull()
      .default("pending"),
    companyCif: text("company_cif"),
    clientCode: text("client_code"),
    series: text("series"),
    number: text("number"),
    url: text("url"),
    totalCents: integer("total_cents"),
    issuedOn: date("issued_on", { mode: "string" }),
    dueOn: date("due_on", { mode: "string" }),
    paidOn: date("paid_on", { mode: "string" }),
    paymentType: text("payment_type"),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("billing_customer_period_unique").on(
      table.customerId,
      table.period,
    ),
    uniqueIndex("billing_document_unique").on(
      table.companyCif,
      table.series,
      table.number,
    ),
    check(
      "billing_period_first_day",
      sql`extract(day from ${table.period}) = 1`,
    ),
  ],
);

export const filterTypes = pgTable(
  "filter_types",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    validityMonths: integer("validity_months").notNull(),
    description: text("description"),
    active: boolean("active").notNull().default(true),
    demo: boolean("demo").notNull().default(false),
    version: integer("version").notNull().default(1),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("filter_type_name_unique").on(table.name),
    check(
      "filter_type_validity_range",
      sql`${table.validityMonths} between 1 and 120`,
    ),
    check("filter_type_name_not_empty", sql`length(trim(${table.name})) > 0`),
  ],
);

export const appliances = pgTable(
  "appliances",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    locationId: uuid("location_id")
      .notNull()
      .references(() => locations.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    installedOn: date("installed_on", { mode: "string" }).notNull(),
    revision1On: date("revision_1_on", { mode: "string" }),
    revision2On: date("revision_2_on", { mode: "string" }),
    revision3On: date("revision_3_on", { mode: "string" }),
    sanitationOn: date("sanitation_on", { mode: "string" }),
    active: boolean("active").notNull().default(true),
    version: integer("version").notNull().default(1),
    createdAt: createdAt(),
  },
  (table) => [
    index("appliances_location_idx").on(table.locationId),
    uniqueIndex("appliances_id_location_unique").on(table.id, table.locationId),
  ],
);

export const filters = pgTable(
  "filters",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    locationId: uuid("location_id")
      .notNull()
      .references(() => locations.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    applianceId: uuid("appliance_id"),
    position: integer("position"),
    // Catalog metadata is used by the original standalone filters.
    filterTypeId: uuid("filter_type_id").references(() => filterTypes.id, {
      onDelete: "restrict",
    }),
    installedOn: date("installed_on", { mode: "string" }),
    validityMonths: integer("validity_months"),
    equipment: text("equipment"),
    expiresOn: date("expires_on", { mode: "string" }),
    cycleId: uuid("cycle_id").notNull().defaultRandom(),
    active: boolean("active").notNull().default(true),
    version: integer("version").notNull().default(1),
    createdAt: createdAt(),
  },
  (table) => [
    index("filters_expiry_idx").on(table.active, table.expiresOn),
    index("filters_location_idx").on(table.locationId),
    uniqueIndex("filters_appliance_position_unique").on(
      table.applianceId,
      table.position,
    ),
    foreignKey({
      name: "filters_appliance_location_fk",
      columns: [table.applianceId, table.locationId],
      foreignColumns: [appliances.id, appliances.locationId],
    })
      .onDelete("restrict")
      .onUpdate("cascade"),
    check(
      "filter_schedule_consistent",
      sql`(${table.applianceId} is null and ${table.position} is null and ${table.expiresOn} is not null) or (${table.applianceId} is not null and ${table.position} is not null and ${table.position} > 0 and (${table.filterTypeId} is null or ${table.expiresOn} is not null))`,
    ),
    check("filter_name_not_empty", sql`length(trim(${table.name})) > 0`),
    check(
      "filter_installation_consistent",
      sql`(${table.filterTypeId} is null and ${table.installedOn} is null and ${table.validityMonths} is null) or (${table.filterTypeId} is not null and ${table.installedOn} is not null and ${table.validityMonths} is not null and ${table.validityMonths} between 1 and 120)`,
    ),
  ],
);

export const filterHistory = pgTable(
  "filter_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    filterId: uuid("filter_id")
      .notNull()
      .references(() => filters.id, { onDelete: "restrict" }),
    cycleId: uuid("cycle_id").notNull(),
    expiresOn: date("expires_on", { mode: "string" }).notNull(),
    source: text("source").notNull().default("manual"),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("filter_history_cycle_unique").on(
      table.filterId,
      table.cycleId,
    ),
  ],
);

export const notificationStatus = pgEnum("notification_status", [
  "prepared",
  "processing",
  "accepted",
  "delivered",
  "failed",
  "cancelled",
  "uncertain",
]);
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    filterId: uuid("filter_id")
      .notNull()
      .references(() => filters.id, { onDelete: "restrict" }),
    cycleId: uuid("cycle_id").notNull(),
    kind: text("kind").notNull(),
    recipient: text("recipient").notNull(),
    status: notificationStatus("status").notNull().default("prepared"),
    attempts: integer("attempts").notNull().default(0),
    availableAt: timestamp("available_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    leaseToken: uuid("lease_token"),
    leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
    providerId: text("provider_id"),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("notification_identity_unique").on(
      table.filterId,
      table.cycleId,
      table.kind,
      table.recipient,
    ),
    index("notification_work_idx").on(table.status, table.availableAt),
  ],
);

export type Customer = typeof customers.$inferSelect;

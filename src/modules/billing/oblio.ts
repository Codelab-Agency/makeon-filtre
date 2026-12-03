import { z } from "zod";
import { manualDate } from "@/modules/customers/validation";
import { addDays } from "@/modules/maintenance/dates";
import type { BillingPayment } from "./validation";

type OblioConfig = {
  clientId: string;
  clientSecret: string;
  companyCif: string;
};

const api = "https://www.oblio.eu/api";
const invoiceLimit = 25;

export function getOblioConfig(): OblioConfig | null {
  const clientId = process.env.OBLIO_CLIENT_ID?.trim();
  const clientSecret = process.env.OBLIO_CLIENT_SECRET?.trim();
  const companyCif = process.env.OBLIO_COMPANY_CIF?.trim().toUpperCase();
  return clientId &&
    clientSecret &&
    companyCif &&
    /^(RO)?\d{2,10}$/.test(companyCif)
    ? { clientId, clientSecret, companyCif }
    : null;
}

export function getOblioIssuingConfig() {
  const series = process.env.OBLIO_INVOICE_SERIES?.trim();
  const productCode = process.env.OBLIO_SUBSCRIPTION_PRODUCT_CODE?.trim();
  return getOblioConfig() && series && productCode
    ? { series, productCode }
    : null;
}

const tokenSchema = z.object({
  access_token: z.string().regex(/^[!-~]{1,2048}$/),
  expires_in: z.coerce.number().int().positive(),
});

const amount = z
  .union([z.string(), z.number()])
  .transform((value) => String(value).trim())
  .pipe(z.string().regex(/^-?\d{1,12}(?:\.\d{1,4})?$/));
const flag = z
  .union([
    z.boolean(),
    z.literal("0"),
    z.literal("1"),
    z.literal(0),
    z.literal(1),
  ])
  .transform((value) => value === true || value === 1 || value === "1");

const invoiceSchema = z.object({
  seriesName: z.string().trim().min(1).max(100),
  number: z
    .union([z.string(), z.number().int()])
    .transform(String)
    .pipe(z.string().min(1).max(100)),
  issueDate: manualDate,
  dueDate: z.string().nullish(),
  total: amount,
  currency: z.string().regex(/^[A-Z]{3}$/),
  canceled: flag,
  draft: flag,
  link: z.string().max(2048).nullish(),
  internalNote: z.string().nullish(),
  client: z.object({ code: z.string().max(100).nullish() }),
  collects: z
    .array(z.object({ value: amount }))
    .max(250)
    .nullish(),
});

const invoiceList = z.object({
  status: z.union([z.literal(200), z.literal("200")]),
  data: z.array(invoiceSchema).max(invoiceLimit),
});

type InvoiceState =
  "paid" | "partial" | "unpaid" | "cancelled" | "adjustment" | "unknown";

export type OblioInvoice = {
  key: string;
  series: string;
  number: string;
  issuedOn: string;
  dueOn: string | null;
  total: string;
  currency: string;
  state: InvoiceState;
  url: string | null;
};

export class OblioError extends Error {
  constructor(
    readonly kind: "access" | "rate-limit" | "unexpected" | "not-written",
  ) {
    super(kind);
  }
}

const issuedSchema = z.object({
  status: z.union([z.literal(200), z.literal("200")]),
  data: invoiceSchema.pick({ seriesName: true, number: true, link: true }),
});
const receipts = z.array(z.object({ value: amount })).max(250);
const paymentSchema = z.object({
  status: z.union([z.literal(200), z.literal("200")]),
  data: invoiceSchema
    .pick({ seriesName: true, number: true })
    .extend({ collects: receipts }),
});
const productSchema = z.object({
  status: z.union([z.literal(200), z.literal("200")]),
  data: z
    .array(
      z.object({
        code: z.string(),
        name: z.string().min(1),
        productType: z.string(),
        measuringUnit: z.string().min(1),
        vatName: z.string().min(1),
        vatPercentage: z.coerce.number().min(0).max(100),
      }),
    )
    .max(250),
});

export type BillingDocument = {
  series: string;
  number: string;
  url: string | null;
};
export type BillingDocumentQuery = {
  clientCode: string;
  series: string;
  number: string;
};
export type BillingInvoiceDraft = {
  cycleId: string;
  series: string;
  productCode: string;
  issuedOn: string;
  dueOn: string;
  totalCents: number;
  description: string;
  client: {
    code: string;
    name: string;
    cif?: string;
    address: string;
    city: string;
    state: string;
    country: string;
  };
};

function cents(value: bigint) {
  if (value % 100n !== 0n || value < 0n || value > 214_748_364_700n)
    throw new OblioError("unexpected");
  return Number(value / 100n);
}

function scaledAmount(value: string) {
  const [whole, fraction = ""] = value.replace(/^-/, "").split(".");
  const scaled = BigInt(whole) * 10_000n + BigInt(fraction.padEnd(4, "0"));
  return value.startsWith("-") ? -scaled : scaled;
}

function invoiceUrl(value?: string | null) {
  if (!value || !URL.canParse(value)) return null;
  const url = new URL(value);
  return url.protocol === "https:" &&
    ["www.oblio.eu", "oblio.eu"].includes(url.host) &&
    !url.username &&
    !url.password
    ? url.href
    : null;
}

async function decode(response: Response) {
  if (!response.ok) {
    if (response.status === 429) throw new OblioError("rate-limit");
    if ([401, 403].includes(response.status)) throw new OblioError("access");
    throw new OblioError("unexpected");
  }
  return response.json();
}

export function createOblioClient(
  config: OblioConfig,
  request: typeof fetch = fetch,
) {
  let token: { value: string; validUntil: number } | undefined;
  let pendingToken: Promise<NonNullable<typeof token>> | undefined;

  async function getToken() {
    if (token && token.validUntil > Date.now()) return token.value;
    pendingToken ??= (async () => {
      const response = await request(`${api}/authorize/token`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: config.clientId,
          client_secret: config.clientSecret,
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(6000),
        redirect: "error",
      });
      const parsed = tokenSchema.safeParse(await decode(response));
      if (!parsed.success) throw new OblioError("access");
      token = {
        value: parsed.data.access_token,
        validUntil:
          Date.now() + Math.max(0, parsed.data.expires_in - 30) * 1000,
      };
      return token;
    })().finally(() => {
      pendingToken = undefined;
    });
    return (await pendingToken).value;
  }

  async function get(path: string, query: Record<string, string>) {
    const url = new URL(`${api}${path}`);
    url.search = new URLSearchParams({
      cif: config.companyCif,
      ...query,
    }).toString();
    const accessToken = await getToken();
    const response = await request(url, {
      headers: { authorization: `Bearer ${accessToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
      redirect: "error",
    });
    if (response.status === 401 && token?.value === accessToken)
      token = undefined;
    return decode(response);
  }

  async function write(
    path: string,
    method: "POST" | "PUT",
    body: string | URLSearchParams,
  ) {
    // A failed token request has not mutated the document.
    const accessToken = await getToken().catch(() => {
      throw new OblioError("not-written");
    });
    const response = await request(`${api}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type":
          typeof body === "string"
            ? "application/json"
            : "application/x-www-form-urlencoded",
      },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
      redirect: "error",
    });
    if (response.status === 401 && token?.value === accessToken)
      token = undefined;
    if ([400, 401, 403, 422, 429].includes(response.status))
      throw new OblioError("not-written");
    return decode(response);
  }

  async function issueInvoice(
    input: BillingInvoiceDraft,
  ): Promise<BillingDocument> {
    const product = await (async () => {
      const result = productSchema.parse(
        await get("/nomenclature/products", { code: input.productCode }),
      );
      const matches = result.data.filter(
        (row) =>
          row.code === input.productCode &&
          row.productType.toLowerCase() === "serviciu",
      );
      if (matches.length !== 1) throw new OblioError("not-written");
      return matches[0];
    })().catch(() => {
      throw new OblioError("not-written");
    });
    const response = issuedSchema.parse(
      await write(
        "/docs/invoice",
        "POST",
        JSON.stringify({
          cif: config.companyCif,
          client: input.client,
          issueDate: input.issuedOn,
          dueDate: input.dueOn,
          seriesName: input.series,
          currency: "RON",
          precision: 2,
          idempotencyKey: input.cycleId,
          internalNote: `Makeon ${input.cycleId}`,
          products: [
            {
              code: product.code,
              name: product.name,
              description: input.description,
              measuringUnit: product.measuringUnit,
              quantity: 1,
              price: input.totalCents / 100,
              currency: "RON",
              vatName: product.vatName,
              vatPercentage: product.vatPercentage,
              vatIncluded: 1,
              productType: "Serviciu",
            },
          ],
        }),
      ),
    );
    if (response.data.seriesName !== input.series)
      throw new OblioError("unexpected");
    return {
      series: response.data.seriesName,
      number: response.data.number,
      url: invoiceUrl(response.data.link),
    };
  }

  async function findIssuedInvoice(input: {
    clientCode: string;
    series: string;
    issuedOn: string;
    cycleId: string;
  }): Promise<BillingDocument | null> {
    const result = invoiceList.parse(
      await get("/docs/invoice/list", {
        "client[code]": input.clientCode,
        seriesName: input.series,
        draft: "0",
        canceled: "0",
        issuedAfter: addDays(input.issuedOn, -1),
        issuedBefore: addDays(input.issuedOn, 1),
        limitPerPage: String(invoiceLimit),
      }),
    );
    const rows = result.data.filter(
      (row) =>
        !row.draft &&
        !row.canceled &&
        row.seriesName === input.series &&
        row.client.code?.toLowerCase() === input.clientCode.toLowerCase() &&
        row.internalNote === `Makeon ${input.cycleId}`,
    );
    if (rows.length !== 1) return null;
    return {
      series: rows[0].seriesName,
      number: rows[0].number,
      url: invoiceUrl(rows[0].link),
    };
  }

  async function getInvoiceBalance(query: BillingDocumentQuery) {
    const result = invoiceList.parse(
      await get("/docs/invoice/list", {
        "client[code]": query.clientCode,
        seriesName: query.series,
        number: query.number,
        draft: "0",
        canceled: "-1",
        withCollects: "1",
        limitPerPage: "2",
      }),
    );
    const [invoice] = result.data;
    if (
      result.data.length !== 1 ||
      invoice.seriesName !== query.series ||
      invoice.number !== query.number ||
      invoice.client.code?.toLowerCase() !== query.clientCode.toLowerCase() ||
      invoice.draft ||
      invoice.canceled ||
      invoice.currency !== "RON"
    )
      throw new OblioError("unexpected");
    const totalCents = cents(scaledAmount(invoice.total));
    let collected = invoice.collects;
    if (!collected) {
      const { data } = paymentSchema.parse(
        await get("/docs/invoice", {
          seriesName: query.series,
          number: query.number,
        }),
      );
      if (data.seriesName !== query.series || data.number !== query.number)
        throw new OblioError("unexpected");
      collected = data.collects;
    }
    return {
      totalCents,
      remainingCents: Math.max(
        0,
        totalCents -
          cents(
            collected.reduce((sum, item) => sum + scaledAmount(item.value), 0n),
          ),
      ),
    };
  }

  async function collectInvoice(
    query: BillingDocumentQuery,
    payment: BillingPayment,
    totalCents: number,
  ) {
    const response = paymentSchema.parse(
      await write(
        "/docs/invoice/collect",
        "PUT",
        new URLSearchParams({
          cif: config.companyCif,
          seriesName: query.series,
          number: query.number,
          "collect[type]": payment.type,
          [payment.type === "Chitanta"
            ? "collect[seriesName]"
            : "collect[documentNumber]"]: payment.reference,
          "collect[issueDate]": payment.paidOn,
          "collect[value]": (payment.valueCents / 100).toFixed(2),
        }),
      ),
    );
    const received = response.data.collects.reduce(
      (sum, item) => sum + scaledAmount(item.value),
      0n,
    );
    if (
      response.data.seriesName !== query.series ||
      response.data.number !== query.number ||
      received !== BigInt(totalCents) * 100n
    )
      throw new OblioError("unexpected");
  }

  async function listForState(
    code: string,
    accessToken: string,
    paid: boolean,
  ) {
    const url = new URL(`${api}/docs/invoice/list`);
    url.search = new URLSearchParams({
      cif: config.companyCif,
      "client[code]": code,
      collected: paid ? "1" : "0",
      draft: "0",
      canceled: "-1",
      withCollects: "1",
      orderBy: "id",
      orderDir: "DESC",
      limitPerPage: String(invoiceLimit),
    }).toString();
    const response = await request(url, {
      headers: { authorization: `Bearer ${accessToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
      redirect: "error",
    });
    if (response.status === 401 && token?.value === accessToken)
      token = undefined;
    const parsed = invoiceList.safeParse(await decode(response));
    if (!parsed.success) throw new OblioError("unexpected");
    const rows: OblioInvoice[] = [];
    for (const invoice of parsed.data.data) {
      // Do not display another client's invoices if Oblio ignores the filter.
      if (invoice.client.code?.trim().toLowerCase() !== code.toLowerCase())
        throw new OblioError("unexpected");
      if (invoice.draft) continue;
      const received =
        invoice.collects?.reduce(
          (sum, entry) => sum + scaledAmount(entry.value),
          0n,
        ) ?? 0n;
      const total = scaledAmount(invoice.total);
      const due = manualDate.safeParse(invoice.dueDate);
      rows.push({
        key: JSON.stringify([invoice.seriesName, invoice.number]),
        series: invoice.seriesName,
        number: invoice.number,
        issuedOn: invoice.issueDate,
        dueOn: due.success ? due.data : null,
        total: invoice.total,
        currency: invoice.currency,
        url: invoiceUrl(invoice.link),
        state: invoice.canceled
          ? "cancelled"
          : total <= 0n
            ? "adjustment"
            : paid
              ? "paid"
              : received >= total
                ? "unknown"
                : received > 0n
                  ? "partial"
                  : "unpaid",
      });
    }
    return { rows, capped: parsed.data.data.length === invoiceLimit };
  }

  async function listInvoices(clientCode: string) {
    const code = clientCode.trim();
    if (!code || code.length > 100) throw new OblioError("unexpected");
    const accessToken = await getToken();
    const [unpaid, paid] = await Promise.all([
      listForState(code, accessToken, false),
      listForState(code, accessToken, true),
    ]);
    const unique = new Map<string, OblioInvoice>();
    for (const invoice of [...unpaid.rows, ...paid.rows]) {
      const previous = unique.get(invoice.key);
      unique.set(
        invoice.key,
        previous && previous.state !== invoice.state
          ? { ...invoice, state: "unknown" }
          : invoice,
      );
    }
    return {
      invoices: [...unique.values()].sort((a, b) =>
        b.issuedOn.localeCompare(a.issuedOn),
      ),
      capped: unpaid.capped || paid.capped,
    };
  }
  return {
    listInvoices,
    issueInvoice,
    findIssuedInvoice,
    getInvoiceBalance,
    collectInvoice,
  };
}

export function createOblioReader(
  config: OblioConfig,
  request: typeof fetch = fetch,
) {
  return createOblioClient(config, request).listInvoices;
}

let client: ReturnType<typeof createOblioClient> | undefined;
export function getOblioClient() {
  const config = getOblioConfig();
  if (!config) throw new OblioError("access");
  return (client ??= createOblioClient(config));
}
export async function listOblioInvoices(clientCode: string) {
  return getOblioClient().listInvoices(clientCode);
}

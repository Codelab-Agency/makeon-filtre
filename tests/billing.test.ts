import { describe, expect, it, vi } from "vitest";
import {
  createOblioClient,
  createOblioReader,
} from "../src/modules/billing/oblio";
import { subscriptionSchema } from "../src/modules/billing/validation";

const config = {
  clientId: "billing@example.test",
  clientSecret: "fake-secret-for-testing",
  companyCif: "RO12345678",
};

const invoice = {
  seriesName: "AB",
  number: "0042",
  issueDate: "2026-10-01",
  dueDate: "2026-10-15",
  total: "123.4100",
  currency: "RON",
  canceled: "0",
  draft: "0",
  client: { code: "MKN-42" },
  link: "https://www.oblio.eu/utils/show_file/?invoice=test",
};

function fixture(unpaid: object[], paid: object[], status = 200) {
  return vi.fn(async (target: URL | RequestInfo, init?: RequestInit) => {
    const url = new URL(target instanceof Request ? target.url : target);
    expect(url.origin).toBe("https://www.oblio.eu");
    expect(init?.cache).toBe("no-store");
    expect(init?.redirect).toBe("error");
    if (url.pathname === "/api/authorize/token") {
      expect(init?.method).toBe("POST");
      expect(
        new URLSearchParams(init?.body as URLSearchParams).get("client_secret"),
      ).toBe(config.clientSecret);
      return Response.json({ access_token: "mock-token", expires_in: "3600" });
    }
    expect(init?.method ?? "GET").toBe("GET");
    expect(url.pathname).toBe("/api/docs/invoice/list");
    expect(url.searchParams.get("cif")).toBe(config.companyCif);
    expect(url.searchParams.get("client[code]")).toBe("MKN-42");
    expect(url.searchParams.get("draft")).toBe("0");
    expect(url.searchParams.get("withCollects")).toBe("1");
    expect(new Headers(init?.headers).get("authorization")).toBe(
      "Bearer mock-token",
    );
    return Response.json(
      {
        status,
        data: url.searchParams.get("collected") === "1" ? paid : unpaid,
      },
      { status },
    );
  });
}

describe("facturi Oblio, numai citire", () => {
  it("include restanța veche, păstrează zerourile din număr și acordă starea din Oblio", async () => {
    const request = fixture(
      [
        {
          ...invoice,
          number: "0035",
          issueDate: "2026-08-01",
          dueDate: "2026-08-15",
        },
        { ...invoice, collects: [{ value: "25.1234" }] },
        { ...invoice, number: "0043", canceled: 1 },
      ],
      [{ ...invoice, number: "0048", issueDate: "2026-11-01" }],
    );
    const read = createOblioReader(config, request);
    const result = await read("MKN-42");
    expect(result.invoices).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          number: "0035",
          dueOn: "2026-08-15",
          state: "unpaid",
        }),
        expect.objectContaining({
          number: "0042",
          state: "partial",
          total: "123.4100",
        }),
        expect.objectContaining({ number: "0043", state: "cancelled" }),
        expect.objectContaining({
          number: "0048",
          state: "paid",
          url: invoice.link,
        }),
      ]),
    );
    expect(result.invoices[0].number).toBe("0048");
    await read("MKN-42");
    expect(request).toHaveBeenCalledTimes(5);
  });

  it("afișează o singură dată o factură cu rezultate contradictorii și exclude draftul", async () => {
    const read = createOblioReader(
      config,
      fixture(
        [invoice, { ...invoice, number: "0999", draft: "1" }],
        [{ ...invoice, link: "https://example.test/not-oblio" }],
      ),
    );
    const result = await read("MKN-42");
    expect(result.invoices).toEqual([
      expect.objectContaining({ number: "0042", state: "unknown", url: null }),
    ]);
  });

  it("nu expune facturi care nu corespund codului clientului", async () => {
    const read = createOblioReader(
      config,
      fixture([{ ...invoice, client: { code: "ALT-CLIENT" } }], []),
    );
    await expect(read("MKN-42")).rejects.toMatchObject({ kind: "unexpected" });
  });

  it("distinge o limită API de lipsa facturilor", async () => {
    const limited = createOblioReader(config, fixture([], [], 429));
    await expect(limited("MKN-42")).rejects.toMatchObject({
      kind: "rate-limit",
    });
    const empty = createOblioReader(config, fixture([], []));
    expect(await empty("MKN-42")).toEqual({ invoices: [], capped: false });
  });
});

it("salvează tariful în bani întregi și respinge o lună sau un tarif invalid", () => {
  const input = {
    monthlyFeeCents: "129,95",
    firstBillingOn: "2027-01-19",
    oblioClientCode: " MKN-42 ",
    active: true,
  };
  expect(subscriptionSchema.parse(input)).toMatchObject({
    monthlyFeeCents: 12995,
    firstBillingMonth: "2027-01-01",
    billingDay: 19,
    oblioClientCode: "MKN-42",
  });
  expect(
    subscriptionSchema.safeParse({ ...input, monthlyFeeCents: "0" }).success,
  ).toBe(false);
  expect(
    subscriptionSchema.safeParse({ ...input, firstBillingOn: "2027-13-01" })
      .success,
  ).toBe(false);
});

it("emite cu cheie unică și transmite tipul, referința și suma încasării", async () => {
  const draft = {
    cycleId: "test-cycle",
    issuedOn: "2026-10-01",
    dueOn: "2026-10-15",
    totalCents: 12341,
    series: "AB",
    productCode: "ABON",
    description: "Abonament octombrie 2026",
    client: {
      name: "Test",
      code: "MKN-42",
      address: "Strada Test 1",
      city: "Sibiu",
      state: "Sibiu",
      country: "România",
    },
  };
  const request = vi.fn(
    async (target: URL | RequestInfo, init?: RequestInit) => {
      const url = new URL(target instanceof Request ? target.url : target);
      if (url.pathname === "/api/authorize/token")
        return Response.json({
          access_token: "mock-token",
          expires_in: "3600",
        });
      if (url.pathname === "/api/nomenclature/products")
        return Response.json({
          status: 200,
          data: [
            {
              code: "ABON",
              name: "Abonament mentenanță",
              productType: "Serviciu",
              measuringUnit: "lună",
              vatName: "Scutit",
              vatPercentage: 0,
            },
          ],
        });
      if (url.pathname === "/api/docs/invoice" && init?.method === "POST") {
        expect(JSON.parse(String(init.body))).toMatchObject({
          cif: config.companyCif,
          idempotencyKey: draft.cycleId,
          internalNote: "Makeon test-cycle",
          client: { code: "MKN-42" },
          products: [{ code: "ABON", price: 123.41, vatIncluded: 1 }],
        });
        return Response.json({ status: 200, data: invoice });
      }
      if (url.pathname === "/api/docs/invoice/list")
        return Response.json({
          status: 200,
          data: [{ ...invoice, collects: [] }],
        });
      expect(url.pathname).toBe("/api/docs/invoice/collect");
      expect(init?.method).toBe("PUT");
      const payment = new URLSearchParams(init?.body as URLSearchParams);
      expect(payment.get("collect[type]")).toBe("Ordin de plata");
      expect(payment.get("collect[documentNumber]")).toBe("OP-42");
      expect(payment.get("collect[value]")).toBe("123.41");
      return Response.json({
        status: 200,
        data: { ...invoice, collects: [{ value: "123.4100" }] },
      });
    },
  );
  const client = createOblioClient(config, request);
  expect(await client.issueInvoice(draft)).toMatchObject({ number: "0042" });
  const lookup = { clientCode: "MKN-42", series: "AB", number: "0042" };
  expect(await client.getInvoiceBalance(lookup)).toEqual({
    totalCents: 12341,
    remainingCents: 12341,
  });
  await expect(
    client.collectInvoice(
      lookup,
      {
        type: "Ordin de plata",
        reference: "OP-42",
        paidOn: "2026-10-02",
        valueCents: 12341,
      },
      12341,
    ),
  ).resolves.toBeUndefined();
  expect(request).toHaveBeenCalledTimes(5);
});

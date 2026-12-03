import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  createCustomerSchema,
  customerDetailsSchema,
} from "../src/modules/customers/validation";

const details = {
  cui: "RO12345678",
  billingCountry: " România ",
  billingCounty: " BUCURESTI ",
  billingCity: "Sector 1",
  billingAddress: "Strada Facturării 10",
  locations: [
    { id: randomUUID(), label: "", address: "Strada Service 1", city: "Sibiu" },
  ],
};

const client = {
  submissionId: randomUUID(),
  name: "Firmă de test",
  type: "company",
  phone: "0700000000",
  email: "",
  notes: "",
  appliances: [
    {
      name: "Aparat test",
      installedOn: "2026-12-01",
      sanitationOn: "",
      filters: [
        {
          filterTypeId: randomUUID(),
          filterTypeVersion: 1,
          installedOn: "2026-12-01",
        },
      ],
    },
  ],
};

describe("adresa de facturare", () => {
  it("păstrează câmpurile separat și normalizează județul București", () => {
    expect(customerDetailsSchema.parse(details)).toMatchObject({
      billingCountry: "România",
      billingCounty: "București",
      billingCity: "Sector 1",
      billingAddress: "Strada Facturării 10",
      locations: [{ city: "Sibiu" }],
    });
  });

  it.each(["", "București", "Sector 7"])(
    "respinge localitatea %j pentru București la creare și editare",
    (billingCity) => {
      const input = { ...client, ...details, billingCity };
      for (const schema of [createCustomerSchema, customerDetailsSchema]) {
        const result = schema.safeParse(input);
        expect(result.success).toBe(false);
        expect(result.error?.issues).toEqual([
          expect.objectContaining({ path: ["billingCity"] }),
        ]);
      }
    },
  );

  it("acceptă o localitate liberă în alte județe și date necompletate", () => {
    expect(
      createCustomerSchema.parse({
        ...client,
        ...details,
        billingCounty: "Sibiu",
        billingCity: "Cisnădie",
        billingCountry: "",
        billingAddress: "",
      }),
    ).toMatchObject({
      billingCounty: "Sibiu",
      billingCity: "Cisnădie",
      billingCountry: null,
      billingAddress: null,
    });
  });
});

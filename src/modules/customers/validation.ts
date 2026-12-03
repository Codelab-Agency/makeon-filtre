import { z } from "zod";
import { bucharestSectors, isBucharest } from "./billing-address";

export const manualDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Alege o dată validă.")
  .refine((value) => {
    const parsed = new Date(`${value}T12:00:00Z`);
    return (
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === value &&
      value >= "2000-01-01" &&
      value <= "2100-12-31"
    );
  }, "Alege o dată reală între 2000 și 2100.");

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || null);

const serviceDate = z
  .union([manualDate, z.literal("")])
  .transform((value) => value || null);

const typedFilterSchema = z.object({
  id: z.uuid().optional(),
  filterTypeId: z.uuid("Alege un tip de filtru."),
  filterTypeVersion: z.number().int().positive(),
  installedOn: manualDate,
});
const preservedFilterSchema = z.object({
  id: z.uuid(),
  filterTypeId: z.literal(""),
  installedOn: z.literal(""),
});

export const applianceSchema = z
  .object({
    name: z.string().trim().min(1, "Introdu denumirea aparatului.").max(120),
    locationId: z.uuid("Alege o locație a clientului.").optional(),
    installedOn: manualDate,
    sanitationOn: serviceDate,
    filters: z.array(z.union([typedFilterSchema, preservedFilterSchema])),
  })
  .superRefine((appliance, context) => {
    if (
      appliance.sanitationOn &&
      appliance.sanitationOn < appliance.installedOn
    ) {
      context.addIssue({
        code: "custom",
        path: ["sanitationOn"],
        message: "Alege data instalării sau o dată ulterioară.",
      });
    }
  });

export type ApplianceInput = z.infer<typeof applianceSchema>;
export type ApplianceDraft = {
  name: string;
  locationId?: string;
  installedOn: string;
  sanitationOn: string;
  filters: {
    key: string;
    id?: string;
    filterTypeId: string;
    installedOn: string;
    previous?: {
      name: string;
      filterTypeId: string | null;
      installedOn: string | null;
      expiresOn: string | null;
      validityMonths: number | null;
    };
  }[];
};

export const newApplianceSchema = applianceSchema
  .refine((appliance) => appliance.filters.length > 0, {
    path: ["filters"],
    message: "Adaugă cel puțin un filtru.",
  })
  .refine(
    (appliance) =>
      appliance.filters.every((filter) => !filter.id && !!filter.filterTypeId),
    {
      path: ["filters"],
      message: "Alege tipul și data pentru fiecare filtru nou.",
    },
  );

export const locationSchema = z.object({
  id: z.uuid(),
  label: z.string().trim().max(120, "Folosește cel mult 120 de caractere."),
  address: z.string().trim().min(3, "Introdu adresa locației.").max(250),
  city: z.string().trim().min(2, "Introdu localitatea.").max(100),
  isNew: z.boolean().optional(),
});

export type LocationInput = z.infer<typeof locationSchema>;
export type LocationOption = Pick<
  LocationInput,
  "id" | "label" | "address" | "city"
>;

const customerLocationsSchema = z
  .array(locationSchema)
  .min(1, "Adaugă cel puțin o locație.")
  .refine((rows) => new Set(rows.map(({ id }) => id)).size === rows.length, {
    message: "Fiecare locație trebuie să fie unică.",
  });

const billingSchema = z
  .object({
    cui: optionalText(32),
    billingAddress: optionalText(500),
    billingCity: optionalText(100),
    billingCounty: optionalText(100).transform((county) =>
      isBucharest(county) ? "București" : county,
    ),
    billingCountry: optionalText(100),
  })
  .superRefine(({ billingCounty, billingCity }, context) => {
    if (
      isBucharest(billingCounty) &&
      !bucharestSectors.some((sector) => sector === billingCity)
    )
      context.addIssue({
        code: "custom",
        path: ["billingCity"],
        message: "Alege un sector din București.",
      });
  });

export type BillingInput = z.infer<typeof billingSchema>;

export const customerDetailsSchema = billingSchema.safeExtend({
  locations: customerLocationsSchema,
});

export type CustomerDetailsInput = z.infer<typeof customerDetailsSchema>;

const customerSchema = z.object({
  submissionId: z.uuid(),
  name: z.string().trim().min(2, "Introdu cel puțin 2 caractere.").max(150),
  type: z.enum(["person", "company"]),
  phone: z
    .string()
    .trim()
    .min(7, "Introdu un număr de telefon valid.")
    .max(30)
    .regex(/^[+\d\s().-]+$/, "Introdu un număr de telefon valid."),
  email: z
    .union([z.email("Introdu o adresă de email validă."), z.literal("")])
    .transform((value) => value || null),
  notes: optionalText(2000),
});

export const createCustomerSchema = customerDetailsSchema
  .safeExtend({
    ...customerSchema.shape,
    appliances: z
      .array(newApplianceSchema)
      .min(1, "Adaugă cel puțin un aparat."),
  })
  .superRefine(({ appliances, locations }, context) => {
    appliances.forEach((appliance, index) => {
      if (
        appliance.locationId &&
        !locations.some(({ id }) => id === appliance.locationId)
      )
        context.addIssue({
          code: "custom",
          path: ["appliances", index, "locationId"],
          message: "Alege o locație a clientului.",
        });
    });
  });

// Kept for existing fixtures and standalone filter records.
export const legacyCustomerSchema = customerSchema.extend({
  address: locationSchema.shape.address,
  city: locationSchema.shape.city,
  filters: z
    .array(
      z.object({
        filterTypeId: z.uuid("Alege un tip de filtru."),
        filterTypeVersion: z.number().int().positive(),
        equipment: optionalText(120),
        installedOn: manualDate,
      }),
    )
    .min(1, "Adaugă cel puțin un filtru.")
    .max(50, "Poți adăuga maximum 50 de filtre odată."),
});

export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;
export type LegacyCustomerInput = z.infer<typeof legacyCustomerSchema>;
export type CustomerFormState = {
  errors?: Record<string, string[]>;
  message?: string;
};

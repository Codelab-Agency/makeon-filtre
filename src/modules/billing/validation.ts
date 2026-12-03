import { z } from "zod";
import { manualDate } from "@/modules/customers/validation";

const monthlyFee = z
  .string()
  .trim()
  .regex(/^\d{1,7}(?:[.,]\d{1,2})?$/, "Introdu un tarif lunar valid.")
  .transform((value) => {
    const [lei, bani = ""] = value.split(/[.,]/);
    return Number(lei) * 100 + Number(bani.padEnd(2, "0"));
  })
  .refine(
    (value) => value > 0,
    "Tariful lunar trebuie să fie mai mare ca zero.",
  );

export const subscriptionSchema = z
  .object({
    monthlyFeeCents: monthlyFee,
    firstBillingOn: manualDate,
    oblioClientCode: z
      .string()
      .trim()
      .max(100, "Introdu un cod de maximum 100 de caractere.")
      .transform((value) => value || null),
    active: z.boolean(),
  })
  .transform(({ firstBillingOn, ...input }) => ({
    ...input,
    firstBillingMonth: `${firstBillingOn.slice(0, 7)}-01`,
    billingDay: Number(firstBillingOn.slice(-2)),
  }));

export const paymentTypes = [
  "Ordin de plata",
  "Card",
  "Chitanta",
  "Bon fiscal",
] as const;
export const billingPaymentSchema = z.object({
  type: z.enum(paymentTypes, "Alege tipul încasării."),
  reference: z
    .string()
    .trim()
    .min(1, "Introdu referința plății sau seria chitanței.")
    .max(100),
  paidOn: manualDate,
  valueCents: monthlyFee,
});
export type BillingPayment = z.infer<typeof billingPaymentSchema>;

export type SubscriptionInput = z.infer<typeof subscriptionSchema>;
export type SubscriptionFormState = {
  errors?: Record<string, string>;
  message?: string;
};

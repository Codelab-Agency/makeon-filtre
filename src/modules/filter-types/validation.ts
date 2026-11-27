import { z } from "zod";

export const filterTypeSchema = z.object({
  name: z.string().trim().min(2, "Introdu cel puțin 2 caractere.").max(120),
  validityMonths: z.coerce
    .number()
    .int("Introdu un număr întreg de luni.")
    .min(1, "Valabilitatea minimă este o lună.")
    .max(120, "Valabilitatea maximă este 120 de luni."),
  description: z
    .string()
    .trim()
    .max(1000)
    .transform((value) => value || null),
});

export type FilterTypeState = { error?: string; saved?: boolean };

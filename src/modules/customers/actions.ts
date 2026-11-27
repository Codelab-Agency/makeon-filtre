"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { requireUser } from "@/lib/session";
import {
  applianceSchema,
  createCustomerSchema,
  manualDate,
  newApplianceSchema,
  type CustomerFormState,
} from "./validation";
import {
  addAppliance,
  createCustomer,
  recordFilterReplacement,
  updateAppliance,
} from "./repository";

export type FilterReplacementState = { expiresOn?: string; error?: string };

function parseJson(value: FormDataEntryValue | null): unknown {
  try {
    return JSON.parse(String(value ?? ""));
  } catch {
    return undefined;
  }
}

function validationErrors(error: z.ZodError): CustomerFormState {
  const errors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    (errors[issue.path.join(".")] ??= []).push(issue.message);
  }
  return { errors, message: "Verifică informațiile marcate în formular." };
}

function saveError(error: unknown, fallback: string): CustomerFormState {
  if (error instanceof Error && error.message.startsWith("FILTER_TYPE_")) {
    return {
      message:
        "Catalogul de filtre s-a schimbat. Reîncarcă pagina pentru a vedea variantele actuale.",
    };
  }
  return { message: fallback };
}

export async function createCustomerAction(
  _state: CustomerFormState,
  form: FormData,
): Promise<CustomerFormState> {
  const user = await requireUser();
  const parsed = createCustomerSchema.safeParse({
    ...Object.fromEntries(form),
    appliances: parseJson(form.get("appliances")),
  });
  if (!parsed.success) return validationErrors(parsed.error);
  let id: string;
  try {
    id = await createCustomer(await getDb(), parsed.data, user.id);
  } catch (error) {
    return saveError(
      error,
      "Clientul nu a putut fi salvat. Poți încerca din nou cu datele completate.",
    );
  }
  revalidatePath("/", "layout");
  redirect(`/clienti/${id}?creat=1`);
}

export async function addApplianceAction(
  customerId: string,
  applianceId: string,
  _state: CustomerFormState,
  form: FormData,
): Promise<CustomerFormState> {
  const user = await requireUser();
  if (
    !z.uuid().safeParse(customerId).success ||
    !z.uuid().safeParse(applianceId).success
  ) {
    return { message: "Clientul nu a putut fi identificat." };
  }
  const parsed = newApplianceSchema.safeParse(parseJson(form.get("appliance")));
  if (!parsed.success) return validationErrors(parsed.error);
  try {
    if (
      !(await addAppliance(
        await getDb(),
        customerId,
        applianceId,
        parsed.data,
        user.id,
      ))
    ) {
      return { message: "Locația clientului nu mai este disponibilă." };
    }
  } catch (error) {
    return saveError(
      error,
      "Aparatul nu a putut fi adăugat. Poți încerca din nou cu datele completate.",
    );
  }
  revalidatePath("/", "layout");
  redirect(`/clienti/${customerId}?aparat=adaugat`);
}

export async function updateApplianceAction(
  customerId: string,
  applianceId: string,
  version: number,
  _state: CustomerFormState,
  form: FormData,
): Promise<CustomerFormState> {
  const user = await requireUser();
  if (
    !z.uuid().safeParse(customerId).success ||
    !z.uuid().safeParse(applianceId).success ||
    !Number.isInteger(version)
  ) {
    return { message: "Aparatul nu a putut fi identificat." };
  }
  const parsed = applianceSchema.safeParse(parseJson(form.get("appliance")));
  if (!parsed.success) return validationErrors(parsed.error);
  try {
    if (
      !(await updateAppliance(
        await getDb(),
        customerId,
        applianceId,
        version,
        parsed.data,
        user.id,
      ))
    ) {
      return {
        message:
          "Aparatul a fost modificat sau nu mai este disponibil. Reîncarcă pagina pentru a vedea datele actuale.",
      };
    }
  } catch (error) {
    return saveError(
      error,
      "Aparatul nu a putut fi salvat. Poți încerca din nou cu datele completate.",
    );
  }
  revalidatePath("/", "layout");
  redirect(`/clienti/${customerId}?aparat=actualizat`);
}

export async function recordFilterReplacementAction(
  filterId: string,
  cycleId: string,
  _state: FilterReplacementState,
  form: FormData,
): Promise<FilterReplacementState> {
  const user = await requireUser();
  if (
    !z.uuid().safeParse(filterId).success ||
    !z.uuid().safeParse(cycleId).success
  ) {
    return { error: "Filtrul nu este disponibil." };
  }
  const changedOn = manualDate.safeParse(form.get("changedOn"));
  if (!changedOn.success) return { error: "Alege o dată validă." };

  let result;
  try {
    result = await recordFilterReplacement(
      await getDb(),
      { filterId, cycleId, changedOn: changedOn.data },
      user.id,
    );
  } catch {
    return { error: "Schimbul nu a putut fi salvat. Încearcă din nou." };
  }

  switch (result.status) {
    case "date":
      return { error: "Alege o dată după ultima instalare și cel târziu azi." };
    case "stale":
      return { error: "Filtrul a fost modificat. Reîncarcă pagina." };
    case "type":
      return { error: "Tipul de filtru nu mai este disponibil." };
    case "saved":
      revalidatePath("/", "layout");
      return { expiresOn: result.expiresOn };
  }
}
